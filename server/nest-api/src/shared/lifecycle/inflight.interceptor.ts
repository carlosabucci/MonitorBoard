import { CallHandler, ExecutionContext, Injectable, NestInterceptor, ServiceUnavailableException } from '@nestjs/common';
import { Observable } from 'rxjs';
import { finalize } from 'rxjs/operators';
import { ShutdownService } from './shutdown.service';

/**
 * Conta as requisições em voo para o desligamento limpo (#841).
 *
 * `finalize` roda tanto no sucesso quanto no erro, então o contador não vaza
 * quando o handler estoura. É interceptor e não middleware porque o `finalize`
 * do RxJS é o único ponto que garante execução depois da resposta terminar.
 */
@Injectable()
export class InflightInterceptor implements NestInterceptor {
  constructor(private readonly shutdown: ShutdownService) {}

  intercept(contexto: ExecutionContext, proximo: CallHandler): Observable<unknown> {
    // Durante a drenagem o processo está de saída: aceitar trabalho novo aqui
    // seria responder e morrer no meio. A prontidão já diz 503 ao balanceador;
    // isto fecha a porta para quem chegar antes dele perceber.
    const caminho = contexto.switchToHttp().getRequest<{ path?: string }>()?.path ?? '';
    if (this.shutdown.desligandoAgora && !caminho.includes('/health')) {
      throw new ServiceUnavailableException('Desligando');
    }
    this.shutdown.entrar();
    return proximo.handle().pipe(finalize(() => this.shutdown.sair()));
  }
}
