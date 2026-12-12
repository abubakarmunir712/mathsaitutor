import { Body, Controller, Get, HttpCode, Param, ParseUUIDPipe, Post, Put } from '@nestjs/common';
import { CurrentUser, type AuthUser } from '../common/auth.js';
import { validate } from '../common/validate.js';
import { draftSchema, examParam, ExamsService, submitSchema } from './exams.service.js';

@Controller('exams')
export class ExamsController {
  constructor(private readonly exams: ExamsService) {}

  @Get('mocks/:id')
  mock(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string) {
    return this.exams.get(user.id, id);
  }

  @Put('mocks/:id/answers')
  saveDraft(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string, @Body() body: unknown) {
    return this.exams.saveDraft(user.id, id, validate(draftSchema, body));
  }

  @Post('mocks/:id/submit')
  @HttpCode(200)
  submit(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string, @Body() body: unknown) {
    return this.exams.submit(user.id, id, validate(submitSchema, body));
  }

  @Get('mocks/:id/result')
  result(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string) {
    return this.exams.result(user.id, id);
  }

  @Get(':exam')
  overview(@CurrentUser() user: AuthUser, @Param('exam') exam: string) {
    return this.exams.overview(user.id, validate(examParam, exam));
  }

  @Post(':exam/mocks')
  @HttpCode(200)
  start(@CurrentUser() user: AuthUser, @Param('exam') exam: string) {
    return this.exams.start(user.id, validate(examParam, exam));
  }
}
