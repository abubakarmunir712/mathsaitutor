import { CanActivate, createParamDecorator, ExecutionContext, HttpStatus, Injectable, SetMetadata } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { JwtService } from '@nestjs/jwt';
import type { Request } from 'express';
import { AppError } from './errors.js';
import { PrismaService } from '../prisma/prisma.service.js';

export const AUTH_COOKIE = 'mab_token';
const IS_PUBLIC = 'isPublic';

export interface AuthUser {
  id: string;
  role: 'student' | 'admin';
}

export const suspended = () =>
  new AppError(HttpStatus.FORBIDDEN, 'account_suspended', 'This account has been suspended. Please contact your teacher or the Maths AI Bridge admin.');

/** Suspension is checked on every request; a short cache keeps that off the database hot path. */
const SUSPENSION_TTL_MS = 15_000;
const suspensionCache = new Map<string, { at: number; suspended: boolean }>();
export const forgetSuspension = (userId: string) => suspensionCache.delete(userId);

export const Public = () => SetMetadata(IS_PUBLIC, true);

export const CurrentUser = createParamDecorator((_: unknown, ctx: ExecutionContext): AuthUser => {
  return ctx.switchToHttp().getRequest<Request & { user: AuthUser }>().user;
});

@Injectable()
export class AuthGuard implements CanActivate {
  constructor(
    private readonly jwt: JwtService,
    private readonly reflector: Reflector,
    private readonly prisma: PrismaService,
  ) {}

  private async isSuspended(userId: string) {
    const hit = suspensionCache.get(userId);
    if (hit && Date.now() - hit.at < SUSPENSION_TTL_MS) return hit.suspended;
    const row = await this.prisma.user.findUnique({ where: { id: userId }, select: { suspendedAt: true } });
    const value = !!row?.suspendedAt;
    suspensionCache.set(userId, { at: Date.now(), suspended: value });
    return value;
  }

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
    if (isPublic) return true;
    if (req.user && (await this.isSuspended(req.user.id))) throw suspended();
    if (req.user) return true;
    throw new AppError(HttpStatus.UNAUTHORIZED, 'unauthorized', 'Please log in to continue.');
  }
}
