import { Body, Controller, HttpCode, Post, Res } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import type { Response } from 'express';
import { config, isProd } from '../config.js';
import { AUTH_COOKIE, Public } from '../common/auth.js';
import { validate } from '../common/validate.js';
import { AuthService, emailSchema, loginSchema, registerSchema, resetSchema, tokenSchema } from './auth.service.js';

const SEVEN_DAYS = 7 * 24 * 60 * 60 * 1000;

function setCookie(res: Response, token: string) {
  res.cookie(AUTH_COOKIE, token, {
    httpOnly: true,
    sameSite: 'lax',
    secure: isProd && config.CLIENT_URL.startsWith('https'),
    maxAge: SEVEN_DAYS,
    path: '/',
  });
}

@Public()
@Throttle({ default: { limit: 10, ttl: 60_000 } })
@Controller('auth')
export class AuthController {
  constructor(private readonly auth: AuthService) {}

  @Post('register')
  async register(@Body() body: unknown, @Res({ passthrough: true }) res: Response) {
    const r = await this.auth.register(validate(registerSchema, body));
    if (r.verified) setCookie(res, r.token);
    // verified: false means a link was emailed and they must open it before signing in
    return { ok: true, verified: r.verified };
  }

  @Post('verify-email')
  @HttpCode(200)
  async verify(@Body() body: unknown, @Res({ passthrough: true }) res: Response) {
    setCookie(res, await this.auth.verifyEmail(validate(tokenSchema, body).token));
    return { ok: true };
  }

  @Post('resend-verification')
  @HttpCode(200)
  async resend(@Body() body: unknown) {
    await this.auth.resendVerification(validate(emailSchema, body).email);
    return { ok: true };
  }

  @Post('forgot-password')
  @HttpCode(200)
  async forgot(@Body() body: unknown) {
    await this.auth.forgotPassword(validate(emailSchema, body).email);
    return { ok: true };
  }

  @Post('reset-password')
  @HttpCode(200)
  async reset(@Body() body: unknown) {
    await this.auth.resetPassword(validate(resetSchema, body));
    return { ok: true };
  }

  @Post('login')
  @HttpCode(200)
  async login(@Body() body: unknown, @Res({ passthrough: true }) res: Response) {
    setCookie(res, await this.auth.login(validate(loginSchema, body)));
    return { ok: true };
  }

  @Post('logout')
  @HttpCode(200)
  logout(@Res({ passthrough: true }) res: Response) {
    res.clearCookie(AUTH_COOKIE, { path: '/' });
    return { ok: true };
  }
}
