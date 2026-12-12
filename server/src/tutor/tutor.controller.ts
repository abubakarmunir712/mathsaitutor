import { Body, Controller, Get, HttpCode, Param, ParseUUIDPipe, Post, UploadedFile, UseInterceptors } from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { Throttle } from '@nestjs/throttler';
import { config } from '../config.js';
import { CurrentUser, type AuthUser } from '../common/auth.js';
import { photoUpload } from '../common/image.js';
import { validate } from '../common/validate.js';
import { askSchema, TutorService } from './tutor.service.js';

@Controller('tutor')
export class TutorController {
  constructor(private readonly tutor: TutorService) {}

  @Post('ask')
  @HttpCode(200)
  @Throttle({ default: { limit: config.AI_RATE_LIMIT_PER_MIN, ttl: 60_000 } })
  // JSON for typed questions, multipart when a photo is attached.
  @UseInterceptors(FileInterceptor('image', photoUpload))
  ask(@CurrentUser() user: AuthUser, @UploadedFile() file: Express.Multer.File | undefined, @Body() body: unknown) {
    return this.tutor.ask(user.id, validate(askSchema, body), file);
  }

  @Get('conversations')
  conversations(@CurrentUser() user: AuthUser) {
    return this.tutor.conversations(user.id);
  }

  @Get('conversations/:id')
  conversation(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string) {
    return this.tutor.conversation(user.id, id);
  }
}
