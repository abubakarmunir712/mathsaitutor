import { Module } from '@nestjs/common';
import { LearningModule } from '../learning/learning.module.js';
import { RetestsController } from './retests.controller.js';
import { RetestsService } from './retests.service.js';

@Module({ imports: [LearningModule], controllers: [RetestsController], providers: [RetestsService] })
export class RetestsModule {}
