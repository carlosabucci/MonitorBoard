import { Module } from '@nestjs/common';
import { CalendarEventsController } from './calendar_events.controller';
import { CalendarEventsService } from './calendar_events.service';
import { PrismaModule } from '../../config/prisma.module';
import { AuthModule } from '../auth/auth.module';

@Module({
  imports: [PrismaModule, AuthModule],
  controllers: [CalendarEventsController],
  providers: [CalendarEventsService],
  exports: [CalendarEventsService],
})
export class CalendarEventsModule {}