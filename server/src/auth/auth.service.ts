import { createHash, randomBytes } from 'node:crypto';
import { HttpStatus, Injectable, Logger } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import bcrypt from 'bcryptjs';
import { PricingStore } from '../pricing/pricing.js';
import { suspended } from '../common/auth.js';
import { z } from 'zod';
import { config } from '../config.js';
import { AppError } from '../common/errors.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { CreditsService } from '../credits/credits.service.js';
import { describeAllowed, emailAllowed, type SignupPolicy } from './signup-policy.js';
import { MailService } from '../mail/mail.service.js';

/** Every class from JSS1 to SS3 can sign up. */
export const CLASS_LEVELS = ['JSS1', 'JSS2', 'JSS3', 'SS1', 'SS2', 'SS3'] as const;

export const registerSchema = z.object({
  name: z.string().trim().min(2, 'Please enter your name').max(80),
  email: z
    .string()
    .trim()
    .toLowerCase()
    .max(120)
    .regex(/^[^@\s]+@[^@\s]+\.[^@\s]+$/, 'Enter a valid email address'),
  password: z.string().min(6, 'Password must be at least 6 characters').max(100),
  classLevel: z.enum(CLASS_LEVELS, { message: 'Choose your class' }),
});

export const emailSchema = z.object({ email: z.string().trim().toLowerCase().min(1, 'Enter your email').max(120) });
export const tokenSchema = z.object({ token: z.string().min(20).max(200) });
export const resetSchema = z.object({
  token: z.string().min(20).max(200),
  password: z.string().min(6, 'Password must be at least 6 characters').max(100),
});

const TOKEN_TTL = { verify: 24 * 60 * 60 * 1000, reset: 60 * 60 * 1000 } as const;
const RESEND_COOLDOWN = 60 * 1000;
const hashToken = (t: string) => createHash('sha256').update(t).digest('hex');
/** Accounts made before sign-up required an email may have a plain username; they can't get mail. */
const isEmail = (v: string) => v.includes('@');

export const loginSchema = z.object({
  email: z.string().trim().toLowerCase().min(1, 'Enter your email or username'),
  password: z.string().min(1, 'Enter your password'),
});

@Injectable()
export class AuthService {
  private readonly pricing: PricingStore;
  private readonly log = new Logger('Auth');

  constructor(
    private readonly prisma: PrismaService,
    private readonly jwt: JwtService,
    private readonly credits: CreditsService,
    private readonly mail: MailService,
  ) {
    this.pricing = new PricingStore(prisma);
  }

  async signupPolicy(): Promise<SignupPolicy> {
    const row = await this.prisma.signupPolicy.findUnique({ where: { id: 1 } });
    return row?.mode === 'only' ? { mode: 'only', allowed: row.allowed } : { mode: 'all', allowed: [] };
  }

  async register(input: z.infer<typeof registerSchema>) {
    const policy = await this.signupPolicy();
    if (!emailAllowed(input.email, policy)) {
      throw new AppError(HttpStatus.FORBIDDEN, 'email_not_allowed', `Sign-up is open to these emails only: ${describeAllowed(policy.allowed)}. Please use one of them.`);
    }
    const exists = await this.prisma.user.findUnique({ where: { email: input.email } });
    if (exists) throw new AppError(HttpStatus.CONFLICT, 'email_taken', 'That email or username is already registered. Try logging in.');
    const passwordHash = await bcrypt.hash(input.password, 10);
    const user = await this.prisma.$transaction(async (tx) => {
      const u = await tx.user.create({
        data: {
          name: input.name,
          email: input.email,
          passwordHash,
          emailVerifiedAt: null,
          profile: { create: { classLevel: input.classLevel } },
        },
      });
      const bonus = (await this.pricing.settings()).signupCredits;
      if (bonus > 0) await this.credits.grant(u.id, 'signup_bonus', bonus, { note: 'Welcome bonus' }, tx);
      return u;
    });
    await this.sendLink(user, 'verify');
    return { verified: false as const };
  }

  async login(input: z.infer<typeof loginSchema>) {
    const user = await this.prisma.user.findUnique({ where: { email: input.email } });
    if (!user || !(await bcrypt.compare(input.password, user.passwordHash))) {
      throw new AppError(HttpStatus.UNAUTHORIZED, 'invalid_credentials', 'Wrong email/username or password.');
    }
    if (user.suspendedAt) throw suspended();
    if (!user.emailVerifiedAt) {
      throw new AppError(HttpStatus.FORBIDDEN, 'email_not_verified', 'Please confirm your email first. We sent you a link when you signed up.');
    }
    return this.sign(user.id, user.role);
  }

  /** Opening the emailed link confirms the address and signs the student in. */
  async verifyEmail(token: string) {
    const row = await this.useToken(token, 'verify');
    const user = await this.prisma.user.update({ where: { id: row.userId }, data: { emailVerifiedAt: new Date() } });
    if (user.suspendedAt) throw suspended();
    return this.sign(user.id, user.role);
  }

  /** Always succeeds from the caller's point of view, so it can't be used to find out who has an account. */
  async resendVerification(email: string) {
    const user = await this.prisma.user.findUnique({ where: { email } });
    if (user && isEmail(user.email) && !user.emailVerifiedAt) await this.sendLink(user, 'verify');
  }

  async forgotPassword(email: string) {
    const user = await this.prisma.user.findUnique({ where: { email } });
    if (user && isEmail(user.email) && !user.suspendedAt) await this.sendLink(user, 'reset');
  }

  async resetPassword(input: z.infer<typeof resetSchema>) {
    const row = await this.useToken(input.token, 'reset');
    const passwordHash = await bcrypt.hash(input.password, 10);
    // Reaching the reset link proves they own the address, so it also confirms it.
    await this.prisma.user.update({ where: { id: row.userId }, data: { passwordHash, emailVerifiedAt: new Date() } });
    await this.prisma.authToken.deleteMany({ where: { userId: row.userId, kind: 'reset' } });
  }

  /** Single-use: the token is marked used in the same statement that checks it, so it can't be replayed. */
  private async useToken(token: string, kind: 'verify' | 'reset') {
    const tokenHash = hashToken(token);
    const claimed = await this.prisma.authToken.updateMany({
      where: { tokenHash, kind, usedAt: null, expiresAt: { gt: new Date() } },
      data: { usedAt: new Date() },
    });
    const row = claimed.count === 1 ? await this.prisma.authToken.findUnique({ where: { tokenHash } }) : null;
    if (!row) throw new AppError(HttpStatus.BAD_REQUEST, 'invalid_token', 'This link has expired or was already used. Please request a new one.');
    return row;
  }

  private async sendLink(user: { id: string; name: string; email: string }, kind: 'verify' | 'reset') {
    const recent = await this.prisma.authToken.findFirst({
      where: { userId: user.id, kind, createdAt: { gt: new Date(Date.now() - RESEND_COOLDOWN) } },
    });
    if (recent) return;
    const token = randomBytes(32).toString('base64url');
    await this.prisma.$transaction([
      this.prisma.authToken.deleteMany({ where: { userId: user.id, kind } }),
      this.prisma.authToken.create({ data: { userId: user.id, kind, tokenHash: hashToken(token), expiresAt: new Date(Date.now() + TOKEN_TTL[kind]) } }),
    ]);
    const url = `${config.CLIENT_URL}/${kind === 'verify' ? 'verify-email' : 'reset-password'}?token=${token}`;
    try {
      await (kind === 'verify' ? this.mail.verifyEmail(user.email, user.name, url) : this.mail.resetPassword(user.email, user.name, url));
    } catch (e) {
      // The account exists; they can ask for another link. Don't tell the caller whether it worked.
      this.log.error(`Could not send ${kind} email to ${user.email}: ${(e as Error).message}`);
    }
  }

  private sign(id: string, role: string) {
    return this.jwt.signAsync({ sub: id, role });
  }
}
