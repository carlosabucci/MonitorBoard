import { ExecutionContext, HttpException, HttpStatus, NotFoundException } from '@nestjs/common';
import { of, throwError } from 'rxjs';
import { MetricsInterceptor, routeTemplate, statusOf } from './metrics.interceptor';
import { MetricsRegistry } from './metrics.registry';

function contexto(request: any, response: any): ExecutionContext {
  return {
    switchToHttp: () => ({ getRequest: () => request, getResponse: () => response }),
  } as unknown as ExecutionContext;
}

function executar(registry: MetricsRegistry, request: any, response: any, next: any) {
  const interceptor = new MetricsInterceptor(registry);
  interceptor.intercept(contexto(request, response), next).subscribe({
    error: () => undefined,
  });
}

describe('MetricsInterceptor — status e rota', () => {
  let registry: MetricsRegistry;

  beforeEach(() => {
    registry = new MetricsRegistry();
  });

  it('conta a resposta de sucesso com o status real', () => {
    const request = { method: 'GET', route: { path: '/health' }, baseUrl: '' };
    const response = { statusCode: 200 };

    executar(registry, request, response, { handle: () => of({}) });

    expect(registry.counterValue('http_requests_total', { method: 'GET', route: '/health', status: '200' })).toBe(1);
  });

  it('conta 4xx e 5xx pelo status da exceção, não pelo 200 do response', () => {
    const request = { method: 'GET', route: { path: '/tasks/:id' }, baseUrl: '' };
    const response = { statusCode: 200 };

    executar(registry, request, response, {
      handle: () => throwError(() => new NotFoundException('não achei')),
    });

    expect(
      registry.counterValue('http_requests_total', { method: 'GET', route: '/tasks/:id', status: '404' }),
    ).toBe(1);
    expect(
      registry.counterValue('http_requests_total', { method: 'GET', route: '/tasks/:id', status: '200' }),
    ).toBe(0);
  });

  it('erro sem status vira 500', () => {
    expect(statusOf(new Error('boom'))).toBe(500);
    expect(statusOf(new HttpException('x', HttpStatus.BAD_GATEWAY))).toBe(502);
    expect(statusOf({ status: 429 })).toBe(429);
  });

  it('rota sem template não inventa série por caminho', () => {
    expect(routeTemplate({ route: undefined, path: '/api/v1/qualquer/123' })).toBe('unmatched');
  });

  it('usa o template com o prefixo da rota', () => {
    expect(routeTemplate({ route: { path: '/tasks/:id' }, baseUrl: '' })).toBe('/tasks/:id');
  });
});
