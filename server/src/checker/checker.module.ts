import { Module } from '@nestjs/common';
import { CheckerController } from './checker.controller.js';
import { CheckerService } from './checker.service.js';

@Module({ controllers: [CheckerController], providers: [CheckerService] })
export class CheckerModule {}
