import { Injectable, OnApplicationShutdown } from '@nestjs/common';
import { ThrottlerStorage } from '@nestjs/throttler';

/** O que o guard lê de volta: batidas na janela e segundos até ela vencer. */
export interface ContagemDaJanela {
  totalHits: number;
  timeToExpire: number;
}

/** Uma janela de contagem: quantas batidas e quando ela vence. */
interface Janela {
  totalHits: number;
  expiresAt: number;
}

/**
 * Storage do rate limit em memória, com janela por chave e varredura periódica.
 *
 * O storage que vem no `@nestjs/throttler` agenda um `setTimeout` por request e
 * nunca remove a chave: medido na auditoria (S5), 100.000 incrementos na mesma
 * chave deixavam 100.000 timers vivos e +36,6 MB de RSS; 20.000 chaves
 * distintas custavam 9,0 ms de bloqueio do event loop num único `filter` sobre
 * os timers, e a conta é O(n²) por janela.
 *
 * Aqui o incremento não agenda nada: cada chave guarda o instante em que a
 * janela vence, e uma varredura de tempo em tempo joga fora as vencidas. O
 * intervalo é `unref`, então não segura o processo vivo.
 *
 * **Os limites não mudam**: quem define 100/min e 5/15min continua sendo o
 * `@Throttle` de cada rota e o `THROTTLE_TTL`/`THROTTLE_LIMIT` do ambiente.
 */
@Injectable()
export class TtlThrottlerStorage implements ThrottlerStorage, OnApplicationShutdown {
  private readonly janelas = new Map<string, Janela>();
  private readonly varredura: ReturnType<typeof setInterval>;

  constructor(private readonly intervaloDaVarreduraMs = 60_000) {
    this.varredura = setInterval(() => this.limpar(), this.intervaloDaVarreduraMs);
    // `unref` porque a varredura é higiene de memória, não trabalho do processo:
    // não pode impedir o Node de encerrar num teste ou num `SIGTERM`.
    this.varredura.unref?.();
  }

  /** Quantas chaves estão vivas — o teste usa, e o log de boot pode usar. */
  get tamanho(): number {
    return this.janelas.size;
  }

  async increment(chave: string, ttl: number): Promise<ContagemDaJanela> {
    const agora = Date.now();
    const atual = this.janelas.get(chave);

    // Janela vencida (ou primeira batida): começa a contar de novo.
    if (!atual || atual.expiresAt <= agora) {
      this.janelas.set(chave, { totalHits: 1, expiresAt: agora + ttl });
      return { totalHits: 1, timeToExpire: Math.ceil(ttl / 1000) };
    }

    atual.totalHits += 1;
    return {
      totalHits: atual.totalHits,
      timeToExpire: Math.max(0, Math.ceil((atual.expiresAt - agora) / 1000)),
    };
  }

  /** Joga fora as janelas vencidas. Público para o teste não esperar o timer. */
  limpar(agora = Date.now()): void {
    for (const [chave, janela] of this.janelas) {
      if (janela.expiresAt <= agora) this.janelas.delete(chave);
    }
  }

  onApplicationShutdown(): void {
    clearInterval(this.varredura);
  }
}
