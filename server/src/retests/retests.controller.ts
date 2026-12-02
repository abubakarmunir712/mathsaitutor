import { Body, Controller, Get, HttpCode, Param, ParseUUIDPipe, Post } from '@nestjs/common';
import { CurrentUser, type AuthUser } from '../common/auth.js';
import { validate } from '../common/validate.js';
import { RetestsService, startSchema, submitSchema } from './retests.service.js';

@Controller('retests')
export class RetestsController {
  constructor(private readonly retests: RetestsService) {}

  @Post('start')
  @HttpCode(200)
  start(@CurrentUser() user: AuthUser, @Body() body: unknown) {
    return this.retests.start(user.id, validate(startSchema, body).topicSlug);
  }

  @Get(':id')
  get(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string) {
    return this.retests.get(user.id, id);
  }

  @Post(':id/submit')
  @HttpCode(200)
  submit(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string, @Body() body: unknown) {
    return this.retests.submit(user.id, id, validate(submitSchema, body));
  }

  @Get(':id/result')
  result(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string) {
    return this.retests.result(user.id, id);
  }
}
