import { Controller, Get, HttpCode, Param, ParseUUIDPipe, Post } from '@nestjs/common';
import { CurrentUser, type AuthUser } from '../common/auth.js';
import { LearningService } from './learning.service.js';

@Controller()
export class LearningController {
  constructor(private readonly learning: LearningService) {}

  @Get('learning/path')
  path(@CurrentUser() user: AuthUser) {
    return this.learning.path(user.id);
  }

  @Get('lessons/:id')
  lesson(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string) {
    return this.learning.lesson(user.id, id);
  }

  @Post('lessons/:id/complete')
  @HttpCode(200)
  complete(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string) {
    return this.learning.complete(user.id, id);
  }
}
