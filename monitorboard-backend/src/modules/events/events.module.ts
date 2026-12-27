import { Global, Module } from '@nestjs/common';
import { JwtModule } from '@nestjs/jwt';
import { EventsBusService } from './events.service';
import { EventsController } from './events.controller';

/**
 * @Global() — EventsBusService is injectable everywhere without
 * needing to explicitly import EventsModule in each feature module.
 */
@Global()
@Module({
  imports:     [JwtModule],
  controllers: [EventsController],
  providers:   [EventsBusService],
  exports:     [EventsBusService],
})
export class EventsModule {}
