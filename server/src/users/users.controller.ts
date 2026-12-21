import { Body, Controller, Get, HttpCode, Put } from '@nestjs/common';
import { z } from 'zod';
import { CLASS_LEVELS } from '../auth/auth.service.js';
import { CurrentUser, type AuthUser } from '../common/auth.js';
import { notFound } from '../common/errors.js';
import { validate } from '../common/validate.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { movesUpDue, nextClass } from './classes.js';

const classSchema = z.object({ classLevel: z.enum(CLASS_LEVELS, { message: 'Choose your class' }) });

@Controller('me')
export class UsersController {
  constructor(private readonly prisma: PrismaService) {}

  @Get()
  async me(@CurrentUser() auth: AuthUser) {
    const user = await this.prisma.user.findUnique({
      where: { id: auth.id },
      select: { id: true, name: true, email: true, role: true, creditBalance: true, profile: { select: { classLevel: true, classUpdatedAt: true } } },
    });
    if (!user) throw notFound('User');
    const { profile, ...rest } = user;
    const classLevel = profile?.classLevel ?? null;
    return {
      ...rest,
      classLevel,
      nextClass: classLevel ? nextClass(classLevel) : null,
      // A new school year has started since they picked their class: offer to move up.
      moveUpDue: profile ? movesUpDue(profile.classLevel, profile.classUpdatedAt) : false,
    };
  }

  /** Change class (moving up, or fixing a wrong choice). An unfinished placement test is dropped: it was for the old class. */
  @Put('class')
  @HttpCode(200)
  async setClass(@CurrentUser() auth: AuthUser, @Body() body: unknown) {
    const { classLevel } = validate(classSchema, body);
    await this.prisma.$transaction([
      this.prisma.studentProfile.upsert({
        where: { userId: auth.id },
        create: { userId: auth.id, classLevel },
        update: { classLevel, classUpdatedAt: new Date() },
      }),
      this.prisma.diagnosticAttempt.deleteMany({ where: { userId: auth.id, status: 'in_progress' } }),
    ]);
    return { classLevel };
  }
}
