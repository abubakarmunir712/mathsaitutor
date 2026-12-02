import { Body, Controller, HttpCode, Post, Res } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import type { Response } from 'express';
import { config, isProd } from '../config.js';
import { AUTH_COOKIE, Public } from '../common/auth.js';
import { validate } from '../common/validate.js';
import { AuthService, loginSchema, registerSchema } from './auth.service.js';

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
    setCookie(res, await this.auth.register(validate(registerSchema, body)));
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
