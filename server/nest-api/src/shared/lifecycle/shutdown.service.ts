import { Injectable, Logger, OnApplicationShutdown } from '@nestjs/common';

/**
 * Desligamento limpo (#841).
 *
 * O problema que isto resolve: sem `enableShutdownHooks`, um `SIGTERM` mata o
 * processo na hora, no meio da requisição que estava sendo atendida, e o pool do
 * Prisma fecha sem esperar. Em container com `restart: unless-stopped`, isso é
 * requisição cortada a cada deploy.
 *
 * A ordem do desligamento é o que importa:
 * 1. o sinal chega e `desligando` vira verdadeiro;
 * 2. `/health/ready` passa a responder 503 na hora, então o balanceador para de
 *    mandar tráfego para esta instância;
 * 3. as requisições que já estavam em voo terminam;
 * 4. só então o Nest fecha os providers (o Prisma se desconecta no
 *    `onModuleDestroy` que ele já tem).
 *
 * O passo 3 tem teto: processo que não morre é pior do que requisição cortada —
 * sem teto, um handler travado segura o deploy inteiro.
 */
function lerTeto(bruto: string | undefined): number {
  const valor = Number(bruto ?? 10_000);
  return Number.isFinite(valor) && valor > 0 ? valor : 10_000;
}

@Injectable()
export class ShutdownService implements OnApplicationShutdown {
  private readonly logger = new Logger('Shutdown');

  private desligando = false;
  private emVoo = 0;
  private liberar: (() => void) | null = null;

  /**
   * Teto de espera pela drenagem, em ms. É campo e não parâmetro de construtor
   * de propósito: parâmetro tipado como `number` faz o Nest tentar resolver
   * `Number` como provider e o módulo não sobe. O teste sobrescreve direto.
   */
  // `Number("abc")` é NaN, e um teto NaN faz o `setTimeout` disparar na hora:
  // a drenagem virava zero e o processo morria com requisição em voo. Valor
  // inválido cai no padrão em vez de encurtar o desligamento.
  tetoMs = lerTeto(process.env.SHUTDOWN_TIMEOUT_MS);

  /** Verdadeiro a partir do primeiro sinal: é o que o `/health/ready` consulta. */
  get desligandoAgora(): boolean {
    return this.desligando;
  }

  /** Quantas requisições estão em voo agora. Só para teste e para o log. */
  get requisicoesEmVoo(): number {
    return this.emVoo;
  }

  /** Uma requisição começou. Chamado pelo interceptor, na entrada. */
  entrar(): void {
    this.emVoo += 1;
  }

  /** Uma requisição terminou (com sucesso ou erro). Chamado no `finalize`. */
  sair(): void {
    this.emVoo = Math.max(0, this.emVoo - 1);
    if (this.desligando && this.emVoo === 0) this.acordar();
  }

  /**
   * Começa o desligamento. Devolve a promessa de drenagem: quem chama espera as
   * requisições em voo terminarem (ou o teto estourar).
   */
  iniciarDesligamento(): Promise<void> {
    if (!this.desligando) {
      this.desligando = true;
      this.logger.log(`desligando: ${this.emVoo} requisição(ões) em voo`);
    }
    return this.esperarDrenagem();
  }

  /** Espera o contador chegar a zero, com teto. Resolve nos dois casos. */
  esperarDrenagem(): Promise<void> {
    if (this.emVoo === 0) return Promise.resolve();

    return new Promise<void>((resolver) => {
      const relogio = setTimeout(() => {
        this.liberar = null;
        this.logger.warn(
          `drenagem estourou ${this.tetoMs} ms com ${this.emVoo} requisição(ões) em voo; seguindo para o fechamento`,
        );
        resolver();
      }, this.tetoMs);

      this.liberar = () => {
        clearTimeout(relogio);
        this.liberar = null;
        this.logger.log('drenagem concluída: nenhuma requisição em voo');
        resolver();
      };
    });
  }

  /** O Nest chama isto no `SIGTERM` (com `enableShutdownHooks`) e espera. */
  async onApplicationShutdown(sinal?: string): Promise<void> {
    if (sinal) this.logger.log(`sinal recebido: ${sinal}`);
    await this.iniciarDesligamento();
  }

  private acordar(): void {
    this.liberar?.();
  }
}
