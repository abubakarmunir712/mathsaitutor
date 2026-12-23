import { randomBytes } from 'node:crypto';
import { Body, Controller, Get, HttpCode, Post, Query, Req, Res } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import type { Request, Response } from 'express';
import { config, isProd } from '../config.js';
import { AUTH_COOKIE, Public } from '../common/auth.js';
import { validate } from '../common/validate.js';
import { googleAuthUrl, googleEnabled, googleProfile } from './google.js';
import { AppError } from '../common/errors.js';
import { AuthService, classSchema, emailSchema, loginSchema, registerSchema, resetSchema, tokenSchema } from './auth.service.js';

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

const STATE_COOKIE = 'mab_g_state';
const PENDING_COOKIE = 'mab_g_pending';
const tempCookie = { httpOnly: true, sameSite: 'lax' as const, secure: isProd && config.CLIENT_URL.startsWith('https'), path: '/', maxAge: 15 * 60 * 1000 };

@Public()
@Throttle({ default: { limit: 10, ttl: 60_000 } })
@Controller('auth')
export class AuthController {
  constructor(private readonly auth: AuthService) {}

  @Post('register')
  async register(@Body() body: unknown) {
    await this.auth.register(validate(registerSchema, body));
    // A link was emailed; they must open it before they can sign in.
    return { ok: true, verified: false };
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

  /** The login page asks this to decide whether to show "Continue with Google". */
  @Get('providers')
  providers() {
    return { google: googleEnabled() };
  }

  @Get('google')
  google(@Res() res: Response) {
    if (!googleEnabled()) return res.redirect(`${config.CLIENT_URL}/login?google=off`);
    const state = randomBytes(24).toString('base64url');
    res.cookie(STATE_COOKIE, state, tempCookie);
    return res.redirect(googleAuthUrl(state));
  }

  /** Google sends the student back here. Every outcome ends in a redirect to a page of the app. */
  @Get('google/callback')
  async googleCallback(@Query() q: { code?: string; state?: string; error?: string }, @Req() req: Request, @Res() res: Response) {
    const back = (code: string) => res.redirect(`${config.CLIENT_URL}/login?google=${code}`);
    const expected = req.cookies?.[STATE_COOKIE] as string | undefined;
    res.clearCookie(STATE_COOKIE, { path: '/' });
    if (!googleEnabled()) return back('off');
    if (q.error || !q.code) return back('cancelled');
    if (!expected || q.state !== expected) return back('failed');
    try {
      const r = await this.auth.googleSignIn(await googleProfile(q.code));
      if (r.kind === 'signed_in') {
        setCookie(res, r.token);
        return res.redirect(`${config.CLIENT_URL}/home`);
      }
      res.cookie(PENDING_COOKIE, r.pending, tempCookie);
      return res.redirect(`${config.CLIENT_URL}/register/google`);
    } catch (e) {
      return back(e instanceof AppError ? ((e.getResponse() as { code: string }).code) : 'failed');
    }
  }

  /** Name and email Google gave us, so the "choose your class" page can say who it is for. */
  @Get('google/pending')
  async googlePending(@Req() req: Request) {
    const { name, email } = await this.auth.googlePending(req.cookies?.[PENDING_COOKIE] as string | undefined);
    return { name, email };
  }

  @Post('google/complete')
  @HttpCode(200)
  async googleComplete(@Body() body: unknown, @Req() req: Request, @Res({ passthrough: true }) res: Response) {
    const token = await this.auth.googleComplete(req.cookies?.[PENDING_COOKIE] as string | undefined, validate(classSchema, body).classLevel);
    res.clearCookie(PENDING_COOKIE, { path: '/' });
    setCookie(res, token);
    return { ok: true };
  }
}
