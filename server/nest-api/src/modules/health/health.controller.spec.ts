import type { Request, Response } from 'express';
import type { ShutdownService } from '../../shared/lifecycle/shutdown.service';
import type { HealthService } from './health.service';
import { HealthController } from './health.controller';

const relatorio = {
  status: 'degraded',
  app: 'Inserth API',
  version: '1.0.0',
  environment: 'test',
  uptimeSeconds: 42,
  timestamp: '2026-12-29T21:00:00.000Z',
  checks: {
    database: { status: 'ok', latencyMs: 3 },
    memory: { status: 'degraded', detail: 'heap em 600 MB de 512 MB' },
  },
};

function montar() {
  const healthService = {
    check: jest.fn().mockResolvedValue(relatorio),
    ready: jest.fn().mockResolvedValue({
      status: 'ok',
      timestamp: relatorio.timestamp,
      checks: { database: { status: 'ok' } },
    }),
  };
  const shutdown = { desligandoAgora: false };
  const res = { status: jest.fn() } as unknown as Response;
  const controller = new HealthController(healthService as unknown as HealthService, shutdown as unknown as ShutdownService);
  return { healthService, res, controller, shutdown };
}

function request(headers: Record<string, string> = {}): Request {
  return { headers } as unknown as Request;
}

describe('HealthController — detalhe só com token', () => {
  afterEach(() => {
    delete process.env.OBSERVABILITY_TOKEN;
  });

  it('sem OBSERVABILITY_TOKEN configurado, /health devolve só estado e uptime', async () => {
    const { controller, res } = montar();
    delete process.env.OBSERVABILITY_TOKEN;

    const corpo: any = await controller.check(request(), res);

    expect(corpo.status).toBe('degraded');
    expect(corpo.uptimeSeconds).toBe(42);
    expect(corpo.checks).toBeUndefined();
    expect(corpo.environment).toBeUndefined();
  });

  it('com o token certo, /health devolve o painel completo', async () => {
    const { controller, res } = montar();
    process.env.OBSERVABILITY_TOKEN = 'um-token-bem-comprido';

    const corpo: any = await controller.check(
      request({ 'x-metrics-token': 'um-token-bem-comprido' }),
      res,
    );

    expect(corpo.checks.memory.detail).toContain('600 MB');
    expect(corpo.environment).toBe('test');
  });

  it('token errado cai na visão pública, sem detalhe', async () => {
    const { controller, res } = montar();
    process.env.OBSERVABILITY_TOKEN = 'um-token-bem-comprido';

    const corpo: any = await controller.check(request({ 'x-metrics-token': 'errado' }), res);

    expect(corpo.checks).toBeUndefined();
  });

  it('o código HTTP é o mesmo nas duas visões: 503 quando está down', async () => {
    const { controller, res, healthService } = montar();
    healthService.check.mockResolvedValue({ ...relatorio, status: 'down' });
    delete process.env.OBSERVABILITY_TOKEN;

    await controller.check(request(), res);

    expect(res.status).toHaveBeenCalledWith(503);
  });

  it('o painel completo mostra 200 quando só está degradado', async () => {
    const { controller, res } = montar();
    process.env.OBSERVABILITY_TOKEN = 'um-token-bem-comprido';

    await controller.check(request({ authorization: 'Bearer um-token-bem-comprido' }), res);

    expect(res.status).toHaveBeenCalledWith(200);
  });
});

describe('HealthController — desligamento limpo (#841)', () => {
  it('/health/ready responde 503 a partir do primeiro SIGTERM', async () => {
    const { controller, res, shutdown, healthService } = montar();
    shutdown.desligandoAgora = true;

    const corpo = await controller.ready(res);

    expect(res.status).toHaveBeenCalledWith(503);
    expect(corpo).toMatchObject({ status: 'down', detail: 'desligando' });
    // Banco não é consultado quando já está desligando: não há por que esperar
    // uma dependência para responder que a instância está saindo.
    expect(healthService.ready).not.toHaveBeenCalled();
  });

  it('/health/ready segue consultando o banco fora do desligamento', async () => {
    const { controller, res, healthService } = montar();

    const corpo = await controller.ready(res);

    expect(res.status).toHaveBeenCalledWith(200);
    expect(corpo).toMatchObject({ status: 'ok' });
    expect(healthService.ready).toHaveBeenCalled();
  });
});
