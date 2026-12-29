import { AlertsService, lerLimites } from './alerts.service';
import { MetricsRegistry } from './metrics.registry';

function montar() {
  const registry = new MetricsRegistry();
  const service = new AlertsService(registry);
  return { registry, service };
}

function requisicoes(registry: MetricsRegistry, total: number, erros: number) {
  for (let i = 0; i < total - erros; i += 1) {
    registry.increment('http_requests_total', { method: 'GET', route: '/x', status: '200' });
  }
  for (let i = 0; i < erros; i += 1) {
    registry.increment('http_requests_total', { method: 'GET', route: '/x', status: '500' });
  }
}

describe('AlertsService — alertas sobre as métricas', () => {
  const ambienteOriginal = process.env;

  beforeEach(() => {
    process.env = { ...ambienteOriginal };
    delete process.env.ALERT_WEBHOOK_URL;
    delete process.env.ALERT_ERROR_PCT;
    delete process.env.ALERT_P95_SECONDS;
  });

  afterEach(() => {
    process.env = ambienteOriginal;
    jest.restoreAllMocks();
  });

  it('a primeira leitura só marca a posição e não alerta', async () => {
    const { registry, service } = montar();
    requisicoes(registry, 100, 50);

    expect(await service.avaliar(1_000)).toEqual([]);
  });

  it('alerta quando a taxa de 5xx da janela passa do limite', async () => {
    const { registry, service } = montar();
    requisicoes(registry, 100, 0);
    await service.avaliar(1_000);

    requisicoes(registry, 20, 5); // 25% de erro na janela

    const alertas = await service.avaliar(2_000);

    expect(alertas).toHaveLength(1);
    expect(alertas[0].regra).toBe('taxa_de_erro');
    expect(alertas[0].valores.erroPct).toBe(25);
  });

  it('não alerta quando a taxa está dentro do limite', async () => {
    const { registry, service } = montar();
    requisicoes(registry, 100, 0);
    await service.avaliar(1_000);

    requisicoes(registry, 100, 1); // 1%

    expect(await service.avaliar(2_000)).toEqual([]);
  });

  it('respeita o cooldown: o mesmo alerta não repete na janela seguinte', async () => {
    const { registry, service } = montar();
    requisicoes(registry, 10, 0);
    await service.avaliar(1_000);

    requisicoes(registry, 10, 5);
    const primeiro = await service.avaliar(2_000);
    expect(primeiro).toHaveLength(1);

    requisicoes(registry, 10, 5);
    const segundo = await service.avaliar(3_000);
    expect(segundo).toEqual([]);

    requisicoes(registry, 10, 5);
    const depoisDoCooldown = await service.avaliar(2_000 + 15 * 60_000 + 1);
    expect(depoisDoCooldown).toHaveLength(1);
  });

  it('alerta de latência quando o p95 passa do limite', async () => {
    const { registry, service } = montar();
    requisicoes(registry, 10, 0);
    registry.observe('http_request_duration_seconds', 3, { method: 'GET', route: '/lento' });
    await service.avaliar(1_000);

    requisicoes(registry, 1, 0);
    const alertas = await service.avaliar(2_000);

    expect(alertas.map((a) => a.regra)).toContain('latencia');
  });

  it('entrega no webhook quando ALERT_WEBHOOK_URL está configurada', async () => {
    process.env.ALERT_WEBHOOK_URL = 'https://exemplo.invalid/hook';
    const fetchFalso = jest.fn().mockResolvedValue({ ok: true });
    (global as any).fetch = fetchFalso;

    const { registry, service } = montar();
    requisicoes(registry, 10, 0);
    await service.avaliar(1_000);

    requisicoes(registry, 10, 5);
    await service.avaliar(2_000);

    expect(fetchFalso).toHaveBeenCalledTimes(1);
    const [url, opcoes] = fetchFalso.mock.calls[0];
    expect(url).toBe('https://exemplo.invalid/hook');
    expect(JSON.parse(opcoes.body).regra).toBe('taxa_de_erro');
  });

  it('sem webhook não chama rede nenhuma e não quebra', async () => {
    const fetchFalso = jest.fn();
    (global as any).fetch = fetchFalso;

    const { registry, service } = montar();
    requisicoes(registry, 10, 0);
    await service.avaliar(1_000);

    requisicoes(registry, 10, 5);
    const alertas = await service.avaliar(2_000);

    expect(alertas).toHaveLength(1);
    expect(fetchFalso).not.toHaveBeenCalled();
  });

  it('lê os limites do ambiente', () => {
    process.env.ALERT_ERROR_PCT = '12';
    process.env.ALERT_P95_SECONDS = '0.5';

    expect(lerLimites()).toMatchObject({ erroPct: 12, p95Segundos: 0.5 });
  });
});
