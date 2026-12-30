import { Controller, Get, Res, UseGuards } from '@nestjs/common';
import { ApiTags, ApiOperation, ApiOkResponse, ApiProduces } from '@nestjs/swagger';
import { Response } from 'express';
import { MetricsRegistry } from './metrics.registry';
import { ObservabilityTokenGuard } from './observability-token.guard';

@ApiTags('Observability')
@Controller('metrics')
@UseGuards(ObservabilityTokenGuard)
export class MetricsController {
  constructor(private readonly registry: MetricsRegistry) {}

  /**
   * GET /metrics — texto do Prometheus. Responde cru, fora do envelope `{ success, data }`:
   * o coletor não lê JSON. Fechado atrás de `OBSERVABILITY_TOKEN`: sem a variável, 404.
   */
  @Get()
  @ApiOperation({ summary: 'Métricas da API no formato do Prometheus', description: 'Texto do Prometheus, fora do envelope JSON.' })
  @ApiProduces('text/plain')
  @ApiOkResponse({ description: 'Métricas em texto', content: { 'text/plain': { schema: { type: 'string' } } } })
  metrics(@Res() res: Response) {
    res.type('text/plain; version=0.0.4; charset=utf-8').send(this.registry.render());
  }
}
