import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { ThrottlerModule } from '@nestjs/throttler';
import { EventEmitterModule } from '@nestjs/event-emitter';
import { ScheduleModule } from '@nestjs/schedule';
import { PrismaModule } from './prisma/prisma.module';
import { AuthModule } from './auth/auth.module';
import { UsersModule } from './users/users.module';
import { CompaniesModule } from './companies/companies.module';
import { TeamsModule } from './teams/teams.module';
import { ProjectsModule } from './projects/projects.module';
import { TasksModule } from './tasks/tasks.module';
import { CommentsModule } from './comments/comments.module';
import { NotificationsModule } from './notifications/notifications.module';
import { CalendarModule } from './calendar/calendar.module';
import { AttachmentsModule } from './attachments/attachments.module';
// V3
import { ReportsModule } from './reports/reports.module';
import { TaskImportsModule } from './task-imports/task-imports.module';
import { MetricsModule } from './metrics/metrics.module';
import { MlModule } from './ml/ml.module';
import { AiModule } from './ai/ai.module';
import { InsightsModule } from './insights/insights.module';
import { SprintsModule } from './sprints/sprints.module';
import { RedisModule } from './redis/redis.module';
import { QueueModule } from './queue/queue.module';
import { MailModule } from './mail/mail.module';
import { TimeTrackingModule } from './time-tracking/time-tracking.module';
import { WorkloadModule } from './workload/workload.module';
import { CustomFieldsModule } from './custom-fields/custom-fields.module';
import { ApprovalsModule } from './approvals/approvals.module';
import { UploadModule } from './upload/upload.module';
import { SearchModule } from './search/search.module';
import { TaskTemplatesModule } from './task-templates/task-templates.module';
import { InvitesModule } from './invites/invites.module';
import { TelemetryModule } from './telemetry/telemetry.module';

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true }),
    ThrottlerModule.forRoot([{ ttl: 60000, limit: 100 }]),
    EventEmitterModule.forRoot({ wildcard: false, delimiter: '.', maxListeners: 20 }),
    ScheduleModule.forRoot(),
    PrismaModule,
    AuthModule,
    UsersModule,
    CompaniesModule,
    TeamsModule,
    ProjectsModule,
    TasksModule,
    CommentsModule,
    NotificationsModule,
    CalendarModule,
    AttachmentsModule,
    ReportsModule,
    TaskImportsModule,
    MetricsModule,
    MlModule,
    AiModule,
    InsightsModule,
    SprintsModule,
    RedisModule,
    QueueModule,
    MailModule,
    TimeTrackingModule,
    WorkloadModule,
    CustomFieldsModule,
    ApprovalsModule,
    UploadModule,
    SearchModule,
    TaskTemplatesModule,
    InvitesModule,
    TelemetryModule,
  ],
})
export class AppModule {}
