import { Controller, Get, HttpStatus, Req, Res } from '@nestjs/common';
import {
  ApiTags,
  ApiOperation,
  ApiOkResponse,
  ApiServiceUnavailableResponse,
} from '@nestjs/swagger';
import { ProntidaoRespostaDto, SinalDeVidaRespostaDto } from './dto/health-response.dto';
import { Request, Response } from 'express';
import { hasObservabilityToken } from '../observability/observability-token.guard';
import { ShutdownService } from '../../shared/lifecycle/shutdown.service';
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
  constructor(
    private readonly healthService: HealthService,
    private readonly shutdown: ShutdownService,
  ) {}

  /**
   * GET /health — painel de saúde.
   *
   * Detalhe (latência do banco, heap, versão, ambiente) só com `OBSERVABILITY_TOKEN`: é informação
   * de dentro de casa. Sem o token, ou sem `OBSERVABILITY_TOKEN` configurado, a resposta é o estado
   * e o uptime, que é o que um monitor de fora precisa saber. O código HTTP continua sendo o mesmo
   * nos dois casos — 503 com dependência fora —, então o monitoramento não depende do token.
   */
  @Get()
  @ApiOperation({
    summary: 'Painel de saúde: estado público; detalhe com OBSERVABILITY_TOKEN',
    description:
      '200 = ok ou degraded (a API atende). 503 = down (dependência fora). O corpo tem duas formas: ' +
      'sem token, só status, uptimeSeconds e timestamp; com X-Metrics-Token ou Authorization: Bearer ' +
      'do OBSERVABILITY_TOKEN, também checks (banco com latência e memória), versão e ambiente.',
  })
  @ApiOkResponse({
    description: 'ok ou degraded, na visão pública ou no painel completo',
    schema: {
      oneOf: [
        {
          type: 'object',
          required: ['status', 'uptimeSeconds', 'timestamp'],
          properties: {
            status: { type: 'string', enum: ['ok', 'degraded'] },
            uptimeSeconds: { type: 'number', example: 3600 },
            timestamp: { type: 'string', example: '2026-12-29T21:00:00.000Z' },
          },
        },
        {
          type: 'object',
          required: ['status', 'checks'],
          properties: {
            status: { type: 'string', enum: ['ok', 'degraded'] },
            app: { type: 'string', example: 'Inserth API' },
            version: { type: 'string', example: '1.0.0' },
            environment: { type: 'string', example: 'production' },
            uptimeSeconds: { type: 'number' },
            timestamp: { type: 'string' },
            checks: {
              type: 'object',
              properties: {
                database: {
                  type: 'object',
                  properties: {
                    status: { type: 'string', enum: ['ok', 'down'] },
                    latencyMs: { type: 'number' },
                    detail: { type: 'string' },
                  },
                },
                memory: {
                  type: 'object',
                  properties: {
                    status: { type: 'string', enum: ['ok', 'degraded'] },
                    detail: { type: 'string' },
                  },
                },
              },
            },
          },
        },
      ],
    },
  })
  @ApiServiceUnavailableResponse({ description: 'down: o banco não responde (mesmo corpo, código 503)' })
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
  @ApiOkResponse({ type: SinalDeVidaRespostaDto })
  live() {
    return { status: 'ok', timestamp: new Date().toISOString() };
  }

  /**
   * GET /health/ready — prontidão: 503 quando o banco não responde.
   *
   * Também responde 503 a partir do primeiro `SIGTERM` (#841): é assim que o
   * balanceador para de mandar tráfego antes de o processo fechar. Sem isso, o
   * desligamento limpo drenaria as requisições antigas e receberia novas ao
   * mesmo tempo.
   */
  @Get('ready')
  @ApiOperation({ summary: 'Prontidão: a API consegue atender (banco responde, não está desligando)' })
  @ApiOkResponse({ type: ProntidaoRespostaDto })
  @ApiServiceUnavailableResponse({ type: ProntidaoRespostaDto, description: 'banco fora ou desligando' })
  async ready(@Res({ passthrough: true }) res: Response) {
    if (this.shutdown.desligandoAgora) {
      res.status(HttpStatus.SERVICE_UNAVAILABLE);
      return { status: 'down' as const, detail: 'desligando', timestamp: new Date().toISOString() };
    }

    const report = await this.healthService.ready();
    res.status(report.status === 'down' ? HttpStatus.SERVICE_UNAVAILABLE : HttpStatus.OK);
    return report;
  }
}
