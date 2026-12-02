import { Controller, Get } from '@nestjs/common';
import { CurrentUser, type AuthUser } from '../common/auth.js';
import { CreditsService } from './credits.service.js';

@Controller('credits')
export class CreditsController {
  constructor(private readonly credits: CreditsService) {}

  @Get('balance')
  async balance(@CurrentUser() user: AuthUser) {
    return { balance: await this.credits.balance(user.id) };
  }

  @Get('history')
  history(@CurrentUser() user: AuthUser) {
    return this.credits.history(user.id);
  }

  @Get('packages')
  packages() {
    return this.credits.packages();
  }
}
