import { Injectable, Logger } from '@nestjs/common';
import { PrismaService } from '../../config/prisma.module';
import { versaoDaApi } from '../../shared/versao';

export type HealthStatus = 'ok' | 'degraded' | 'down';

export interface CheckResult {
  status: HealthStatus;
  latencyMs?: number;
  detail?: string;
  /** Memória residente do processo, em MB (#831). É o número da meta `api-memoria`. */
  rssMb?: number;
}

export interface HealthReport {
  status: HealthStatus;
  app: string;
  version: string;
  environment: string;
  uptimeSeconds: number;
  timestamp: string;
  checks: {
    database: CheckResult;
    memory: CheckResult;
  };
}

/** Uma consulta ao banco que demora mais que isto já é resposta: o serviço não está pronto. */
const DATABASE_TIMEOUT_MS = 2000;

/** Teto de heap em MB. Acima disto a API responde, mas está degradada e alguém precisa olhar. */
const DEFAULT_HEAP_LIMIT_MB = 512;

/**
 * Teto de heap configurado, com o padrão só quando não há valor utilizável.
 *
 * Antes era `Number(x) || DEFAULT`, que trata `0`, vazio e valor inválido como
 * "não configurado" — some a diferença entre "ninguém configurou" e "configuraram
 * errado", que é justamente o que se precisa saber quando o health degrada.
 */
function tetoDeHeap(): number {
  const bruto = process.env.HEALTH_HEAP_LIMIT_MB;
  if (bruto === undefined || bruto.trim() === '') return DEFAULT_HEAP_LIMIT_MB;

  const valor = Number(bruto);

  return Number.isFinite(valor) && valor > 0 ? valor : DEFAULT_HEAP_LIMIT_MB;
}

function toMegabytes(bytes: number): number {
  return Math.round((bytes / 1024 / 1024) * 10) / 10;
}

/**
 * Painel de saúde da API (#193).
 *
 * Duas perguntas diferentes, e é por isso que são dois endpoints:
 * - `live`: o processo está de pé? Se isto falhar, o problema é o processo, não a dependência.
 * - `ready`: a API consegue atender? Dependência fora significa 503, e o balanceador tira a
 *   instância do rodízio em vez de mandar requisição para uma instância que só sabe falhar.
 *
 * O check do banco tem teto de tempo: banco pendurado não pode pendurar o health check junto,
 * senão o monitoramento fica cego exatamente quando mais precisa enxergar.
 */
@Injectable()
export class HealthService {
  private readonly logger = new Logger(HealthService.name);

  constructor(private readonly prisma: PrismaService) {}

  async check(): Promise<HealthReport> {
    const database = await this.checkDatabase();
    const memory = this.checkMemory();

    return {
      ...this.base(),
      checks: { database, memory },
      status: this.worstOf([database.status, memory.status]),
    };
  }

  /** Prontidão: só o que impede a API de atender. Memória alta não tira a instância do rodízio. */
  async ready(): Promise<{ status: HealthStatus; timestamp: string; checks: { database: CheckResult } }> {
    const database = await this.checkDatabase();
    return { status: database.status, timestamp: new Date().toISOString(), checks: { database } };
  }

  async checkDatabase(): Promise<CheckResult> {
    const startedAt = Date.now();
    let timer: NodeJS.Timeout | undefined;

    try {
      await Promise.race([
        this.prisma.$queryRaw`SELECT 1`,
        new Promise((_resolve, reject) => {
          timer = setTimeout(
            () => reject(new Error(`banco não respondeu em ${DATABASE_TIMEOUT_MS}ms`)),
            DATABASE_TIMEOUT_MS,
          );
        }),
      ]);

      return { status: 'ok', latencyMs: Date.now() - startedAt };
    } catch (error) {
      const detail = error instanceof Error ? error.message : String(error);
      this.logger.warn(`Check do banco falhou: ${detail}`);
      return { status: 'down', latencyMs: Date.now() - startedAt, detail };
    } finally {
      if (timer) clearTimeout(timer);
    }
  }

  checkMemory(): CheckResult {
    const limitMb = tetoDeHeap();
    const usedMb = toMegabytes(process.memoryUsage().heapUsed);

    const rssMb = toMegabytes(process.memoryUsage().rss);

    if (usedMb >= limitMb) {
      return {
        status: 'degraded',
        detail: `heap em ${usedMb} MB, teto de ${limitMb} MB`,
        rssMb,
      };
    }

    return { status: 'ok', detail: `heap em ${usedMb} MB de ${limitMb} MB`, rssMb };
  }

  private base() {
    return {
      app: 'Inserth API',
      version: versaoDaApi(),
      environment: process.env.NODE_ENV || 'development',
      uptimeSeconds: Math.floor(process.uptime()),
      timestamp: new Date().toISOString(),
    };
  }

  private worstOf(statuses: HealthStatus[]): HealthStatus {
    if (statuses.includes('down')) return 'down';
    if (statuses.includes('degraded')) return 'degraded';
    return 'ok';
  }
}
