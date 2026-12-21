import { Module } from '@nestjs/common';
import { APP_FILTER, APP_GUARD } from '@nestjs/core';
import { ThrottlerModule } from '@nestjs/throttler';
import { config } from './config.js';
import { AuthGuard } from './common/auth.js';
import { HttpExceptionFilter } from './common/http-exception.filter.js';
import { UserThrottlerGuard } from './common/throttler.js';
import { PrismaModule } from './prisma/prisma.module.js';
import { AuthModule } from './auth/auth.module.js';
import { UsersModule } from './users/users.module.js';
import { CreditsModule } from './credits/credits.module.js';
import { AiModule } from './ai/ai.module.js';
import { MasteryModule } from './mastery/mastery.module.js';
import { TopicsModule } from './topics/topics.module.js';
import { DiagnosticsModule } from './diagnostics/diagnostics.module.js';
import { LearningModule } from './learning/learning.module.js';
import { RetestsModule } from './retests/retests.module.js';
import { TutorModule } from './tutor/tutor.module.js';
import { CheckerModule } from './checker/checker.module.js';
import { ProgressModule } from './progress/progress.module.js';
import { PaymentsModule } from './payments/payments.module.js';
import { PracticeModule } from './practice/practice.module.js';
import { ExamsModule } from './exams/exams.module.js';
import { AdminModule } from './admin/admin.module.js';
import { HealthController } from './health/health.controller.js';

@Module({
  imports: [
    ThrottlerModule.forRoot([{ name: 'default', ttl: 60_000, limit: config.RATE_LIMIT_PER_MIN }]),
    PrismaModule,
    CreditsModule,
    AuthModule,
    UsersModule,
    AiModule,
    MasteryModule,
    TopicsModule,
    DiagnosticsModule,
    LearningModule,
    RetestsModule,
    TutorModule,
    CheckerModule,
    ProgressModule,
    PaymentsModule,
    PracticeModule,
    ExamsModule,
    AdminModule,
  ],
  controllers: [HealthController],
  providers: [
    // Order matters: authenticate first so the throttler can key on the user id.
    { provide: APP_GUARD, useClass: AuthGuard },
    { provide: APP_GUARD, useClass: UserThrottlerGuard },
    { provide: APP_FILTER, useClass: HttpExceptionFilter },
  ],
})
export class AppModule {}
