import { Global, Module } from '@nestjs/common';
import { APP_INTERCEPTOR } from '@nestjs/core';
import { InflightInterceptor } from './inflight.interceptor';
import { ShutdownService } from './shutdown.service';

/**
 * O ciclo de vida do processo, num módulo só (#841): o serviço que sabe se está
 * desligando e o interceptor que conta requisição em voo.
 */
@Global()
@Module({
  providers: [ShutdownService, { provide: APP_INTERCEPTOR, useClass: InflightInterceptor }],
  exports: [ShutdownService],
})
export class ShutdownModule {}
