import { Controller, Get } from '@nestjs/common';
import { CurrentUser, type AuthUser } from '../common/auth.js';
import { notFound } from '../common/errors.js';
import { PrismaService } from '../prisma/prisma.service.js';

@Controller('me')
export class UsersController {
  constructor(private readonly prisma: PrismaService) {}

  @Get()
  async me(@CurrentUser() auth: AuthUser) {
    const user = await this.prisma.user.findUnique({
      where: { id: auth.id },
      select: { id: true, name: true, email: true, role: true, creditBalance: true, profile: { select: { classLevel: true } } },
    });
    if (!user) throw notFound('User');
    const { profile, ...rest } = user;
    return { ...rest, classLevel: profile?.classLevel ?? null };
  }
}
