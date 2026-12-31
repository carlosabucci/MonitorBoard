import { Global, Module } from '@nestjs/common';
import { EventsBusService } from './events.service';
import { EventsController } from './events.controller';

/**
 * @Global() — EventsBusService é injetável em qualquer serviço sem importar
 * este módulo em cada feature: é o caminho de escrita que publica a mudança
 * (ADR 0016).
 */
@Global()
@Module({
  controllers: [EventsController],
  providers:   [EventsBusService],
  exports:     [EventsBusService],
})
export class EventsModule {}
