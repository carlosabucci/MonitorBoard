import { Module } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { ConfigModule } from '@nestjs/config';
import { ThrottlerGuard, ThrottlerModule } from '@nestjs/throttler';
import { ScheduleModule } from '@nestjs/schedule';
import { AppController } from './app.controller';
import { AppService } from './app.service';
import { envValidation } from './config/env';
import { PrismaModule } from './config/prisma.module';
import { AuthModule } from './modules/auth/auth.module';
import { InviteModule } from './modules/invite/invite.module';
import { UsersModule } from './modules/users/users.module';
import { RolesModule } from './modules/roles/roles.module';
import { TeamModule } from './modules/team/team.module';
import { ProjectsModule } from './modules/projects/projects.module';
import { ImportsModule } from './modules/imports/imports.module';
import { TasksModule } from './modules/tasks/tasks.module';
import { MessagesModule } from './modules/messages/messages.module';
import { NotificationsModule } from './modules/notifications/notifications.module';
import { OkrModule } from './modules/okr/okr.module';
import { ReportsModule } from './modules/reports/reports.module';
import { AnnouncementsModule } from './modules/announcements/announcements.module';
import { ActivityModule } from './modules/activity/activity.module';
import { StatsModule } from './modules/stats/stats.module';
import { HrModule } from './modules/hr/hr.module';
import { FinanceModule } from './modules/finance/finance.module';
import { AuditModule } from './modules/audit/audit.module';
import { CalendarEventsModule } from './modules/calendar/calendar_events.module';
import { EventsModule } from './modules/events/events.module';
import { FeedbackModule } from './modules/feedback/feedback.module';
import { UpdatesModule } from './modules/updates/updates.module';
import { HealthModule } from './modules/health/health.module';
import { ObservabilityModule } from './modules/observability/observability.module';
import { ShutdownModule } from './shared/lifecycle/shutdown.module';
import { TtlThrottlerStorage } from './shared/throttler/ttl-throttler.storage';


@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      validate: envValidation,
      envFilePath: ['.env'],
    }),
    // Sem `name`: o throttler fica com o nome padrão (`default`), que é a chave
    // que os `@Throttle({ default: ... })` dos controllers usam. Com outro nome,
    // os limites por rota não casavam com nada e o login caía no limite global
    // de 100/min em vez dos 5/15min dele.
    ThrottlerModule.forRoot({
      // Storage próprio, com janela por chave e varredura periódica: o storage
      // de fábrica agenda um `setTimeout` por request e guarda toda chave para
      // sempre (auditoria S5). Os limites abaixo não mudam.
      storage: new TtlThrottlerStorage(),
      throttlers: [
        {
          ttl: parseInt(process.env.THROTTLE_TTL || '60000'),
          limit: parseInt(process.env.THROTTLE_LIMIT || '100'),
        },
      ],
    }),
    ScheduleModule.forRoot(),
    PrismaModule,
    AuthModule,
    InviteModule,
    UsersModule,
    RolesModule,
    TeamModule,
    ProjectsModule,
    TasksModule,
    ImportsModule,
    MessagesModule,
    NotificationsModule,
    OkrModule,
    ReportsModule,
    AnnouncementsModule,
    ActivityModule,
    StatsModule,
    HrModule,
    FinanceModule,
    AuditModule,
    CalendarEventsModule,
    EventsModule,
    FeedbackModule,
    UpdatesModule,
    HealthModule,
    ObservabilityModule,
    ShutdownModule,
  ],
  controllers: [AppController],
  providers: [
    AppService,
    // `ThrottlerModule.forRoot` sozinho não limita nada: sem o guard registrado,
    // os `@Throttle` dos controllers eram só decoração e não havia limite algum,
    // login incluído. O guard global é o que transforma a configuração em
    // limite de verdade.
    { provide: APP_GUARD, useClass: ThrottlerGuard },
  ],
})
export class AppModule {}