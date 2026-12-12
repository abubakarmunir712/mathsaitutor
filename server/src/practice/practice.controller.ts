import { Body, Controller, Get, HttpCode, Post, Query } from '@nestjs/common';
import { CurrentUser, type AuthUser } from '../common/auth.js';
import { validate } from '../common/validate.js';
import { answerSchema, nextSchema, PracticeService } from './practice.service.js';

@Controller('practice')
export class PracticeController {
  constructor(private readonly practice: PracticeService) {}

  @Get('next')
  next(@CurrentUser() user: AuthUser, @Query() query: unknown) {
    return this.practice.next(user.id, validate(nextSchema, query));
  }

  @Post('answer')
  @HttpCode(200)
  answer(@CurrentUser() user: AuthUser, @Body() body: unknown) {
    return this.practice.answer(user.id, validate(answerSchema, body));
  }
}
