import { Controller, Get } from '@nestjs/common';
import { CurrentUser, type AuthUser } from '../common/auth.js';
import { ProgressService } from './progress.service.js';

@Controller('progress')
export class ProgressController {
  constructor(private readonly progress: ProgressService) {}

  @Get('summary')
  summary(@CurrentUser() user: AuthUser) {
    return this.progress.summary(user.id);
  }

  @Get('history')
  history(@CurrentUser() user: AuthUser) {
    return this.progress.history(user.id);
  }
}
