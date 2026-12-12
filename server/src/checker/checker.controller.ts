import { Body, Controller, Get, HttpCode, Param, ParseUUIDPipe, Post, UploadedFile, UseInterceptors } from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { Throttle } from '@nestjs/throttler';
import { config } from '../config.js';
import { CurrentUser, type AuthUser } from '../common/auth.js';
import { photoUpload } from '../common/image.js';
import { validate } from '../common/validate.js';
import { CheckerService, submitFieldsSchema } from './checker.service.js';

@Controller('checker')
export class CheckerController {
  constructor(private readonly checker: CheckerService) {}

  @Post('submit')
  @HttpCode(200)
  @Throttle({ default: { limit: config.AI_RATE_LIMIT_PER_MIN, ttl: 60_000 } })
  @UseInterceptors(
    FileInterceptor('image', photoUpload),
  )
  submit(@CurrentUser() user: AuthUser, @UploadedFile() file: Express.Multer.File | undefined, @Body() body: unknown) {
    return this.checker.submit(user.id, file, validate(submitFieldsSchema, body));
  }

  @Get()
  list(@CurrentUser() user: AuthUser) {
    return this.checker.list(user.id);
  }

  @Get(':id')
  get(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string) {
    return this.checker.get(user.id, id);
  }
}
