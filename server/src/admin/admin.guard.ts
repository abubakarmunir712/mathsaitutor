import { CanActivate, ExecutionContext, HttpStatus, Injectable } from '@nestjs/common';
import type { Request } from 'express';
import type { AuthUser } from '../common/auth.js';
import { AppError } from '../common/errors.js';
import { PrismaService } from '../prisma/prisma.service.js';

/** Admin-only routes. The role is read from the database, not the token, so demoting an admin takes effect at once. */
@Injectable()
export class AdminGuard implements CanActivate {
  constructor(private readonly prisma: PrismaService) {}

  async canActivate(ctx: ExecutionContext) {
    const user = ctx.switchToHttp().getRequest<Request & { user?: AuthUser }>().user;
    const row = user ? await this.prisma.user.findUnique({ where: { id: user.id }, select: { role: true } }) : null;
    if (row?.role !== 'admin') throw new AppError(HttpStatus.FORBIDDEN, 'forbidden', 'This area is for administrators only.');
    return true;
  }
}
