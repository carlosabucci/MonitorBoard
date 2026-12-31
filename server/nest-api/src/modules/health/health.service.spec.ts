import type { PrismaService } from '../../config/prisma.module';
import { HealthService } from './health.service';

type Mocks = ReturnType<typeof montar>;

function montar() {
  const prisma = { $queryRaw: jest.fn() };
  const service = new HealthService(prisma as unknown as PrismaService);
  return { prisma, service };
}

function memoriaCom(heapUsedMb: number) {
  return jest.spyOn(process, 'memoryUsage').mockReturnValue({
    rss: heapUsedMb * 1024 * 1024,
    heapTotal: heapUsedMb * 1024 * 1024,
    heapUsed: heapUsedMb * 1024 * 1024,
    external: 0,
    arrayBuffers: 0,
  });
}

describe('HealthService — painel de saúde', () => {
  let m: Mocks;

  beforeEach(() => {
    m = montar();
    delete process.env.HEALTH_HEAP_LIMIT_MB;
  });

  afterEach(() => {
    jest.restoreAllMocks();
    delete process.env.HEALTH_HEAP_LIMIT_MB;
  });

  it('responde ok quando o banco responde e a memória está dentro do teto', async () => {
    m.prisma.$queryRaw.mockResolvedValue([{ '?column?': 1 }]);
    memoriaCom(50);

    const relatorio = await m.service.check();

    expect(relatorio.status).toBe('ok');
    expect(relatorio.checks.database.status).toBe('ok');
    expect(typeof relatorio.checks.database.latencyMs).toBe('number');
    expect(relatorio.checks.memory.status).toBe('ok');
    // A memória residente é a meta `api-memoria` de docs/requisitos.json (#831).
    expect(relatorio.checks.memory.rssMb).toBe(50);
    expect(relatorio.uptimeSeconds).toBeGreaterThanOrEqual(0);
  });

  it('responde down e explica quando o banco recusa a conexão', async () => {
    m.prisma.$queryRaw.mockRejectedValue(new Error('connection refused'));
    memoriaCom(50);

    const relatorio = await m.service.check();

    expect(relatorio.status).toBe('down');
    expect(relatorio.checks.database.detail).toContain('connection refused');
  });

  it('degrada, sem derrubar, quando o heap passa do teto configurado', async () => {
    m.prisma.$queryRaw.mockResolvedValue([{ '?column?': 1 }]);
    process.env.HEALTH_HEAP_LIMIT_MB = '100';
    memoriaCom(200);

    const relatorio = await m.service.check();

    expect(relatorio.status).toBe('degraded');
    expect(relatorio.checks.database.status).toBe('ok');
    expect(relatorio.checks.memory.detail).toContain('200 MB');
  });

  it('prontidão é down quando o banco está fora, mesmo com o processo de pé', async () => {
    m.prisma.$queryRaw.mockRejectedValue(new Error('timeout'));

    const pronto = await m.service.ready();

    expect(pronto.status).toBe('down');
    expect(pronto.checks.database.status).toBe('down');
  });

  it('prontidão é ok quando o banco responde', async () => {
    m.prisma.$queryRaw.mockResolvedValue([{ '?column?': 1 }]);

    const pronto = await m.service.ready();

    expect(pronto.status).toBe('ok');
  });
});
