import { Controller, Get, HttpStatus, Req, Res } from '@nestjs/common';
import { ApiTags, ApiOperation } from '@nestjs/swagger';
import { Request, Response } from 'express';
import { hasObservabilityToken } from '../observability/observability-token.guard';
import { HealthService } from './health.service';

/** O que qualquer um pode ver: estado e há quanto tempo a API está de pé. */
export interface PublicHealthView {
  status: string;
  uptimeSeconds: number;
  timestamp: string;
}

@ApiTags('Health')
@Controller('health')
export class HealthController {
  constructor(private readonly healthService: HealthService) {}

  /**
   * GET /health — painel de saúde.
   *
   * Detalhe (latência do banco, heap, versão, ambiente) só com `OBSERVABILITY_TOKEN`: é informação
   * de dentro de casa. Sem o token, ou sem `OBSERVABILITY_TOKEN` configurado, a resposta é o estado
   * e o uptime, que é o que um monitor de fora precisa saber. O código HTTP continua sendo o mesmo
   * nos dois casos — 503 com dependência fora —, então o monitoramento não depende do token.
   */
  @Get()
  @ApiOperation({ summary: 'Painel de saúde: estado público; detalhe com OBSERVABILITY_TOKEN' })
  async check(@Req() request: Request, @Res({ passthrough: true }) res: Response) {
    const report = await this.healthService.check();
    res.status(report.status === 'down' ? HttpStatus.SERVICE_UNAVAILABLE : HttpStatus.OK);

    if (hasObservabilityToken(request)) return report;

    const publico: PublicHealthView = {
      status: report.status,
      uptimeSeconds: report.uptimeSeconds,
      timestamp: report.timestamp,
    };

    return publico;
  }

  /** GET /health/live — liveness: responde enquanto o processo estiver de pé. */
  @Get('live')
  @ApiOperation({ summary: 'Liveness: o processo está de pé' })
  live() {
    return { status: 'ok', timestamp: new Date().toISOString() };
  }

  /** GET /health/ready — prontidão: 503 quando o banco não responde. */
  @Get('ready')
  @ApiOperation({ summary: 'Prontidão: a API consegue atender (banco responde)' })
  async ready(@Res({ passthrough: true }) res: Response) {
    const report = await this.healthService.ready();
    res.status(report.status === 'down' ? HttpStatus.SERVICE_UNAVAILABLE : HttpStatus.OK);
    return report;
  }
}
