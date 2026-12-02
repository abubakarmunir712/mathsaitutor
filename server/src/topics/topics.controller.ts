import { Controller, Get, Param } from '@nestjs/common';
import { CurrentUser, type AuthUser } from '../common/auth.js';
import { TopicsService } from './topics.service.js';

@Controller('topics')
export class TopicsController {
  constructor(private readonly topics: TopicsService) {}

  @Get()
  list(@CurrentUser() user: AuthUser) {
    return this.topics.list(user.id);
  }

  @Get(':slug')
  get(@CurrentUser() user: AuthUser, @Param('slug') slug: string) {
    return this.topics.get(user.id, slug);
  }
}
