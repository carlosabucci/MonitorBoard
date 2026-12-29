import { Controller, Get, Res } from '@nestjs/common';
import { ApiTags, ApiOperation } from '@nestjs/swagger';
import { Response } from 'express';
import { MetricsRegistry } from './metrics.registry';

@ApiTags('Observability')
@Controller('metrics')
export class MetricsController {
  constructor(private readonly registry: MetricsRegistry) {}

  /**
   * GET /metrics — texto do Prometheus. Responde cru, fora do envelope `{ success, data }`:
   * o coletor não lê JSON.
   */
  @Get()
  @ApiOperation({ summary: 'Métricas da API no formato do Prometheus' })
  metrics(@Res() res: Response) {
    res.type('text/plain; version=0.0.4; charset=utf-8').send(this.registry.render());
  }
}
