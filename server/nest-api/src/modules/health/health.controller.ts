import { Controller, Get, HttpStatus, Res } from '@nestjs/common';
import { ApiTags, ApiOperation } from '@nestjs/swagger';
import { Response } from 'express';
import { HealthService } from './health.service';

@ApiTags('Health')
@Controller('health')
export class HealthController {
  constructor(private readonly healthService: HealthService) {}

  /**
   * GET /health — painel: banco, memória, uptime e versão.
   * 503 quando uma dependência está fora, para o monitoramento acusar sem abrir o log.
   */
  @Get()
  @ApiOperation({ summary: 'Painel de saúde: banco, memória e uptime' })
  async check(@Res({ passthrough: true }) res: Response) {
    const report = await this.healthService.check();
    res.status(report.status === 'down' ? HttpStatus.SERVICE_UNAVAILABLE : HttpStatus.OK);
    return report;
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
