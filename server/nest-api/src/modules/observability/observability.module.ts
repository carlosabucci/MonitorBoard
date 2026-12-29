import { Module } from '@nestjs/common';
import { APP_INTERCEPTOR } from '@nestjs/core';
import { MetricsController } from './metrics.controller';
import { MetricsInterceptor } from './metrics.interceptor';
import { MetricsRegistry } from './metrics.registry';
import { AlertsService } from './alerts.service';

@Module({
  controllers: [MetricsController],
  providers: [
    MetricsRegistry,
    AlertsService,
    // Global: toda rota conta, inclusive as que respondem erro.
    { provide: APP_INTERCEPTOR, useClass: MetricsInterceptor },
  ],
  exports: [MetricsRegistry],
})
export class ObservabilityModule {}
