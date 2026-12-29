import { MetricsRegistry } from './metrics.registry';

describe('MetricsRegistry — métricas de API', () => {
  let registry: MetricsRegistry;

  beforeEach(() => {
    registry = new MetricsRegistry();
  });

  it('soma o contador por combinação de rótulos, sem misturar séries', () => {
    registry.increment('http_requests_total', { method: 'GET', route: '/health', status: '200' });
    registry.increment('http_requests_total', { method: 'GET', route: '/health', status: '200' });
    registry.increment('http_requests_total', { method: 'POST', route: '/tasks', status: '201' });

    expect(registry.counterValue('http_requests_total', { method: 'GET', route: '/health', status: '200' })).toBe(2);
    expect(registry.counterValue('http_requests_total', { method: 'POST', route: '/tasks', status: '201' })).toBe(1);
  });

  it('a ordem dos rótulos não cria série nova', () => {
    registry.increment('x', { a: '1', b: '2' });
    registry.increment('x', { b: '2', a: '1' });

    expect(registry.counterValue('x', { a: '1', b: '2' })).toBe(2);
  });

  it('conta a mesma requisição em todos os baldes acima do valor observado', () => {
    registry.observe('http_request_duration_seconds', 0.07, { method: 'GET', route: '/health' });

    const texto = registry.render();

    expect(texto).toContain('http_request_duration_seconds_bucket{method="GET",route="/health",le="0.01"} 0');
    expect(texto).toContain('http_request_duration_seconds_bucket{method="GET",route="/health",le="0.1"} 1');
    expect(texto).toContain('http_request_duration_seconds_bucket{method="GET",route="/health",le="+Inf"} 1');
    expect(texto).toContain('http_request_duration_seconds_count{method="GET",route="/health"} 1');
  });

  it('valor acima do maior balde só aparece em +Inf', () => {
    registry.observe('http_request_duration_seconds', 42, { method: 'GET', route: '/slow' });

    const texto = registry.render();

    expect(texto).toContain('http_request_duration_seconds_bucket{method="GET",route="/slow",le="10"} 0');
    expect(texto).toContain('http_request_duration_seconds_bucket{method="GET",route="/slow",le="+Inf"} 1');
  });

  it('escreve o formato do Prometheus com TYPE por métrica', () => {
    registry.increment('http_requests_total', { route: '/' });

    const texto = registry.render();

    expect(texto).toContain('# TYPE http_requests_total counter');
    expect(texto.trim().endsWith('http_requests_total{route="/"} 1')).toBe(true);
  });

  it('escapa aspas e barra invertida no valor do rótulo', () => {
    registry.increment('x', { route: '/a"b\\c' });

    expect(registry.render()).toContain('x{route="/a\\"b\\\\c"} 1');
  });

  it('reset limpa as séries', () => {
    registry.increment('x', { route: '/' });
    registry.reset();

    expect(registry.render()).toBe('\n');
  });
});
