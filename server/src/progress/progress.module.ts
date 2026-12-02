import { Module } from '@nestjs/common';
import { LearningModule } from '../learning/learning.module.js';
import { ProgressController } from './progress.controller.js';
import { ProgressService } from './progress.service.js';

@Module({ imports: [LearningModule], controllers: [ProgressController], providers: [ProgressService] })
export class ProgressModule {}
