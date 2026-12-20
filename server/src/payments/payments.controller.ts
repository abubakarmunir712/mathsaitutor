import { Body, Controller, Get, Headers, HttpCode, HttpStatus, Logger, Param, Post, Req } from '@nestjs/common';
import type { RawBodyRequest } from '@nestjs/common';
import { SkipThrottle } from '@nestjs/throttler';
import type { Request } from 'express';
import { config } from '../config.js';
import { CurrentUser, Public, type AuthUser } from '../common/auth.js';
import { AppError } from '../common/errors.js';
import { validate } from '../common/validate.js';
import { isValidSignature } from './paystack.js';
import { initializeSchema, PaymentsService } from './payments.service.js';

@Controller('payments')
export class PaymentsController {
  private readonly logger = new Logger('PaymentsWebhook');

  constructor(private readonly payments: PaymentsService) {}

  @Post('initialize')
  @HttpCode(200)
  initialize(@CurrentUser() user: AuthUser, @Body() body: unknown, @Headers('origin') origin?: string) {
    return this.payments.initialize(user.id, validate(initializeSchema, body).packageCode, origin);
  }

  @Get('verify/:reference')
  verify(@CurrentUser() user: AuthUser, @Param('reference') reference: string) {
    return this.payments.verify(user.id, reference);
  }

  @Public()
  @SkipThrottle()
  @Post('webhook')
  @HttpCode(200)
  async webhook(@Req() req: RawBodyRequest<Request>, @Headers('x-paystack-signature') signature?: string) {
    const secret = config.PAYSTACK_WEBHOOK_SECRET || config.PAYSTACK_SECRET_KEY;
    if (!req.rawBody || !isValidSignature(req.rawBody, signature, secret)) {
      this.logger.warn('Rejected webhook with invalid signature');
      throw new AppError(HttpStatus.UNAUTHORIZED, 'invalid_signature', 'Invalid signature');
    }
    await this.payments.handleEvent(JSON.parse(req.rawBody.toString('utf8')));
    return { ok: true };
  }
}
