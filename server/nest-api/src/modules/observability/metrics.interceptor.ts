import { CallHandler, ExecutionContext, Injectable, NestInterceptor } from '@nestjs/common';
import { Observable } from 'rxjs';
import { finalize } from 'rxjs/operators';
import { MetricsRegistry } from './metrics.registry';

/**
 * O rótulo `route` sai do template da rota (`/tasks/:id`), nunca do caminho da requisição:
 * caminho com id criaria uma série nova por registro e derrubaria o coletor.
 */
function routeTemplate(request: any): string {
  const path = request.route?.path;
  if (!path) return 'unmatched';
  return `${request.baseUrl ?? ''}${path}` || '/';
}

@Injectable()
export class MetricsInterceptor implements NestInterceptor {
  constructor(private readonly registry: MetricsRegistry) {}

  intercept(context: ExecutionContext, next: CallHandler): Observable<unknown> {
    const http = context.switchToHttp();
    const request = http.getRequest();
    const response = http.getResponse();
    const startedAt = process.hrtime.bigint();

    return next.handle().pipe(
      finalize(() => {
        const route = routeTemplate(request);
        const labels = { method: request.method, route };
        const seconds = Number(process.hrtime.bigint() - startedAt) / 1e9;

        this.registry.increment('http_requests_total', {
          ...labels,
          status: String(response.statusCode),
        });
        this.registry.observe('http_request_duration_seconds', seconds, labels);
      }),
    );
  }
}
