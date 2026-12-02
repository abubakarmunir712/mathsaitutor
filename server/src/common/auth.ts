import { CanActivate, createParamDecorator, ExecutionContext, HttpStatus, Injectable, SetMetadata } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { JwtService } from '@nestjs/jwt';
import type { Request } from 'express';
import { AppError } from './errors.js';

export const AUTH_COOKIE = 'mab_token';
const IS_PUBLIC = 'isPublic';

export interface AuthUser {
  id: string;
  role: 'student' | 'admin';
}

export const Public = () => SetMetadata(IS_PUBLIC, true);

export const CurrentUser = createParamDecorator((_: unknown, ctx: ExecutionContext): AuthUser => {
  return ctx.switchToHttp().getRequest<Request & { user: AuthUser }>().user;
});

@Injectable()
export class AuthGuard implements CanActivate {
  constructor(
    private readonly jwt: JwtService,
    private readonly reflector: Reflector,
  ) {}

  async canActivate(ctx: ExecutionContext) {
    const req = ctx.switchToHttp().getRequest<Request & { user?: AuthUser }>();
    const token = req.cookies?.[AUTH_COOKIE] as string | undefined;
    if (token) {
      try {
        const payload = await this.jwt.verifyAsync<{ sub: string; role: AuthUser['role'] }>(token);
        req.user = { id: payload.sub, role: payload.role };
      } catch {
        /* invalid/expired token — treated as anonymous */
      }
    }
    const isPublic = this.reflector.getAllAndOverride<boolean>(IS_PUBLIC, [ctx.getHandler(), ctx.getClass()]);
    if (isPublic || req.user) return true;
    throw new AppError(HttpStatus.UNAUTHORIZED, 'unauthorized', 'Please log in to continue.');
  }
}
