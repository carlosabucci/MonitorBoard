import { CallHandler, ExecutionContext, Injectable, NestInterceptor } from '@nestjs/common';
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

  intercept(_contexto: ExecutionContext, proximo: CallHandler): Observable<unknown> {
    this.shutdown.entrar();
    return proximo.handle().pipe(finalize(() => this.shutdown.sair()));
  }
}
