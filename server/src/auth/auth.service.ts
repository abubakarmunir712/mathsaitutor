import { HttpStatus, Injectable } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import bcrypt from 'bcryptjs';
import { PricingStore } from '../pricing/pricing.js';
import { suspended } from '../common/auth.js';
import { z } from 'zod';
import { config } from '../config.js';
import { AppError } from '../common/errors.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { CreditsService } from '../credits/credits.service.js';

/** Classes open for sign-up. Others exist in the data model but are "coming soon". */
export const ENABLED_CLASSES = ['SS2'] as const;

export const registerSchema = z.object({
  name: z.string().trim().min(2, 'Please enter your name').max(80),
  email: z
    .string()
    .trim()
    .toLowerCase()
    .min(3, 'Enter an email or username')
    .max(120)
    .regex(/^[a-z0-9._@+-]+$/, 'Use only letters, numbers and . _ @ + -'),
  password: z.string().min(6, 'Password must be at least 6 characters').max(100),
  classLevel: z.enum(ENABLED_CLASSES, { message: 'Only SS2 is available right now' }),
});

export const loginSchema = z.object({
  email: z.string().trim().toLowerCase().min(1, 'Enter your email or username'),
  password: z.string().min(1, 'Enter your password'),
});

@Injectable()
export class AuthService {
  private readonly pricing: PricingStore;

  constructor(
    private readonly prisma: PrismaService,
    private readonly jwt: JwtService,
    private readonly credits: CreditsService,
  ) {
    this.pricing = new PricingStore(prisma);
  }

  async register(input: z.infer<typeof registerSchema>) {
    const exists = await this.prisma.user.findUnique({ where: { email: input.email } });
    if (exists) throw new AppError(HttpStatus.CONFLICT, 'email_taken', 'That email or username is already registered. Try logging in.');
    const passwordHash = await bcrypt.hash(input.password, 10);
    const user = await this.prisma.$transaction(async (tx) => {
      const u = await tx.user.create({
        data: { name: input.name, email: input.email, passwordHash, profile: { create: { classLevel: input.classLevel } } },
      });
      const bonus = (await this.pricing.settings()).signupCredits;
      if (bonus > 0) await this.credits.grant(u.id, 'signup_bonus', bonus, { note: 'Welcome bonus' }, tx);
      return u;
    });
    return this.sign(user.id, user.role);
  }

  async login(input: z.infer<typeof loginSchema>) {
    const user = await this.prisma.user.findUnique({ where: { email: input.email } });
    if (!user || !(await bcrypt.compare(input.password, user.passwordHash))) {
      throw new AppError(HttpStatus.UNAUTHORIZED, 'invalid_credentials', 'Wrong email/username or password.');
    }
    if (user.suspendedAt) throw suspended();
    return this.sign(user.id, user.role);
  }

  private sign(id: string, role: string) {
    return this.jwt.signAsync({ sub: id, role });
  }
}
