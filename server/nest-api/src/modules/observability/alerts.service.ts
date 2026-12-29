import { Injectable, Logger } from '@nestjs/common';
import { Interval } from '@nestjs/schedule';
import { MetricsRegistry } from './metrics.registry';

export interface Alerta {
  regra: 'taxa_de_erro' | 'latencia';
  resumo: string;
  valores: Record<string, number>;
}

export interface LimitesDeAlerta {
  /** Fatia de 5xx sobre o total, em %, acima da qual avisa. */
  erroPct: number;
  /** p95 acima deste valor, em segundos, avisa. */
  p95Segundos: number;
  /** Silêncio mínimo entre dois avisos da mesma regra, em ms. */
  cooldownMs: number;
}

const PADRAO: LimitesDeAlerta = {
  erroPct: 5,
  p95Segundos: 2,
  cooldownMs: 15 * 60_000,
};

/**
 * Lê um número do ambiente sem engolir o zero.
 *
 * `Number(valor) || padrao` transforma `ALERT_ERROR_PCT=0` no padrão, e zero é justamente o limite
 * que alguém escolhe para "avisa em qualquer erro". Vazio ou ausente é que cai no padrão.
 */
export function numeroDoAmbiente(valor: string | undefined, padrao: number): number {
  if (valor === undefined || valor.trim() === '') return padrao;

  const numero = Number(valor);
  return Number.isFinite(numero) && numero >= 0 ? numero : padrao;
}

export function lerLimites(ambiente = process.env): LimitesDeAlerta {
  return {
    erroPct: numeroDoAmbiente(ambiente.ALERT_ERROR_PCT, PADRAO.erroPct),
    p95Segundos: numeroDoAmbiente(ambiente.ALERT_P95_SECONDS, PADRAO.p95Segundos),
    cooldownMs: PADRAO.cooldownMs,
  };
}

/**
 * Alertas sobre as métricas da #191 (#194).
 *
 * Duas regras, porque são as duas perguntas que fazem alguém levantar da cadeira: "está dando erro?"
 * e "está lento?". As duas olham a **diferença** entre duas leituras, não o acumulado — contador
 * acumulado desde o boot nunca volta a zero e nunca dispararia de novo.
 *
 * Entrega: `ALERT_WEBHOOK_URL` (POST JSON). Sem a variável, o alerta fica no log em nível de aviso:
 * não inventa canal e não falha em silêncio.
 *
 * Cooldown por regra: alerta que repete a cada minuto vira ruído e alguém desliga o alerta, o que é
 * pior que não ter alerta.
 */
@Injectable()
export class AlertsService {
  private readonly logger = new Logger(AlertsService.name);
  private ultimaLeitura: { total: number; erros: number } | null = null;
  private ultimoAviso = new Map<string, number>();

  constructor(private readonly registry: MetricsRegistry) {}

  /** Roda a cada minuto; em teste, chame `avaliar` direto. */
  @Interval(60_000)
  async verificar(): Promise<Alerta[]> {
    return this.avaliar();
  }

  async avaliar(agora = Date.now()): Promise<Alerta[]> {
    const limites = lerLimites();
    const total = this.registry.totalDoContador('http_requests_total');
    const erros = this.registry.totalDoContador('http_requests_total', (rotulos) =>
      String(rotulos.status ?? '').startsWith('5'),
    );

    const anterior = this.ultimaLeitura;
    this.ultimaLeitura = { total, erros };

    if (!anterior) return []; // a primeira leitura só marca a posição: sem delta não há taxa

    const totalNaJanela = total - anterior.total;
    const errosNaJanela = erros - anterior.erros;
    const alertas: Alerta[] = [];

    if (totalNaJanela > 0) {
      const pct = (errosNaJanela / totalNaJanela) * 100;
      if (pct > limites.erroPct) {
        alertas.push({
          regra: 'taxa_de_erro',
          resumo: `${pct.toFixed(1)}% das requisições da última janela falharam com 5xx`,
          valores: {
            erroPct: Number(pct.toFixed(2)),
            requisicoes: totalNaJanela,
            erros: errosNaJanela,
          },
        });
      }
    }

    // p95 por rota, não global: uma rota lenta some na média de todas as rápidas, e é a rota que
    // diz onde olhar.
    const porRota = this.registry
      .rotasDoHistograma('http_request_duration_seconds')
      .map((rota) => ({
        rota,
        p95: this.registry.quantil('http_request_duration_seconds', 0.95, (rotulos) => rotulos.route === rota),
      }))
      .filter((item): item is { rota: string; p95: number } => item.p95 !== null && item.p95 > limites.p95Segundos)
      .sort((a, b) => b.p95 - a.p95);

    if (porRota.length > 0) {
      const pior = porRota[0];
      alertas.push({
        regra: 'latencia',
        resumo: `p95 em ${pior.p95}s na rota ${pior.rota}, acima do limite de ${limites.p95Segundos}s`,
        valores: { p95Segundos: pior.p95, limiteSegundos: limites.p95Segundos, rotasAcima: porRota.length },
      });
    }

    const paraEnviar: Alerta[] = [];
    for (const alerta of alertas) {
      if (this.emCooldown(alerta.regra, agora, limites.cooldownMs)) continue;
      paraEnviar.push(alerta);
      await this.entregar(alerta, agora);
    }

    return paraEnviar;
  }

  /** Só consulta: quem marca o horário é a entrega, não a tentativa. */
  private emCooldown(regra: string, agora: number, cooldownMs: number): boolean {
    const ultimo = this.ultimoAviso.get(regra);
    if (ultimo === undefined) return false;
    return agora - ultimo < cooldownMs;
  }

  /**
   * Entrega e **só então** marca o cooldown. Marcar antes da entrega transforma uma falha de rede em
   * quinze minutos de silêncio, que é o pior momento para ficar sem aviso.
   */
  private async entregar(alerta: Alerta, agora: number): Promise<void> {
    const webhook = process.env.ALERT_WEBHOOK_URL;

    if (!webhook) {
      this.logger.warn(`[alerta:${alerta.regra}] ${alerta.resumo} (ALERT_WEBHOOK_URL não configurada)`);
      this.ultimoAviso.set(alerta.regra, agora);
      return;
    }

    try {
      const resposta = await fetch(webhook, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          text: `MonitorBoard: ${alerta.resumo}`,
          regra: alerta.regra,
          valores: alerta.valores,
          em: new Date(agora).toISOString(),
        }),
        // Sem teto, um webhook pendurado segura a avaliação inteira.
        signal: AbortSignal.timeout(5_000),
      });

      if (!resposta.ok) {
        this.logger.error(`Webhook recusou o alerta ${alerta.regra}: HTTP ${resposta.status}`);
        return; // sem marcar cooldown: a próxima avaliação tenta de novo
      }

      this.ultimoAviso.set(alerta.regra, agora);
    } catch (erro) {
      this.logger.error(`Falha ao entregar alerta ${alerta.regra}: ${(erro as Error).message}`);
    }
  }

  /** Só para teste: cada teste começa sem leitura anterior e sem cooldown. */
  reset(): void {
    this.ultimaLeitura = null;
    this.ultimoAviso.clear();
  }
}
