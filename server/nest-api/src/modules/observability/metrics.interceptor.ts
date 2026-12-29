import { CallHandler, ExecutionContext, Injectable, NestInterceptor } from '@nestjs/common';
import { Observable } from 'rxjs';
import { finalize, tap } from 'rxjs/operators';
import { MetricsRegistry } from './metrics.registry';

/**
 * O rótulo `route` sai do template da rota (`/tasks/:id`), nunca do caminho da requisição:
 * caminho com id criaria uma série nova por registro e derrubaria o coletor.
 */
export function routeTemplate(request: any): string {
  const path = request?.route?.path;
  if (!path) return 'unmatched';
  return `${request.baseUrl ?? ''}${path}` || '/';
}

/**
 * Status de uma resposta que terminou em erro. O `finalize` roda antes do filtro de exceções, então
 * `response.statusCode` ainda é 200 nesse momento — sem ler o erro, todo 4xx e 5xx entraria como
 * sucesso na métrica.
 */
export function statusOf(error: any): number {
  if (typeof error?.getStatus === 'function') return error.getStatus();
  if (typeof error?.status === 'number') return error.status;
  return 500;
}

@Injectable()
export class MetricsInterceptor implements NestInterceptor {
  constructor(private readonly registry: MetricsRegistry) {}

  intercept(context: ExecutionContext, next: CallHandler): Observable<unknown> {
    const http = context.switchToHttp();
    const request = http.getRequest();
    const response = http.getResponse();
    const startedAt = process.hrtime.bigint();
    let failureStatus: number | undefined;

    return next.handle().pipe(
      tap({
        error: (error) => {
          failureStatus = statusOf(error);
        },
      }),
      finalize(() => {
        const route = routeTemplate(request);
        const labels = { method: request.method, route };
        const seconds = Number(process.hrtime.bigint() - startedAt) / 1e9;

        this.registry.increment('http_requests_total', {
          ...labels,
          status: String(failureStatus ?? response.statusCode),
        });
        this.registry.observe('http_request_duration_seconds', seconds, labels);
      }),
    );
  }
}
