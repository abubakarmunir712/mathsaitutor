import { Body, Controller, Get, HttpCode, Param, ParseUUIDPipe, Post } from '@nestjs/common';
import { CurrentUser, type AuthUser } from '../common/auth.js';
import { validate } from '../common/validate.js';
import { answerSchema, DiagnosticsService } from './diagnostics.service.js';

@Controller('diagnostics')
export class DiagnosticsController {
  constructor(private readonly diagnostics: DiagnosticsService) {}

  @Post('start')
  @HttpCode(200)
  start(@CurrentUser() user: AuthUser) {
    return this.diagnostics.start(user.id);
  }

  @Get('latest')
  latest(@CurrentUser() user: AuthUser) {
    return this.diagnostics.latest(user.id);
  }

  @Get(':id')
  get(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string) {
    return this.diagnostics.get(user.id, id);
  }

  @Post(':id/answer')
  @HttpCode(200)
  answer(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string, @Body() body: unknown) {
    return this.diagnostics.answer(user.id, id, validate(answerSchema, body));
  }

  @Post(':id/submit')
  @HttpCode(200)
  submit(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string) {
    return this.diagnostics.submit(user.id, id);
  }

  @Get(':id/result')
  result(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string) {
    return this.diagnostics.result(user.id, id);
  }
}
