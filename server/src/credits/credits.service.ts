import { HttpStatus, Injectable } from '@nestjs/common';
import type { CreditTxType, Prisma } from '../generated/prisma/client.js';
import { AppError } from '../common/errors.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { creditsToCharge, PricingStore, type UsageTally } from '../pricing/pricing.js';

type Tx = Prisma.TransactionClient;

export const insufficientCredits = () =>
  new AppError(HttpStatus.PAYMENT_REQUIRED, 'insufficient_credits', "You don't have enough credits for this. Top up to continue.");

@Injectable()
export class CreditsService {
  private readonly pricing: PricingStore;

  constructor(private readonly prisma: PrismaService) {
    this.pricing = new PricingStore(prisma);
  }

  /** The least an AI request can cost, used to refuse before spending anything on Gemini. */
  async minimumCharge(fixed: number) {
    const s = await this.pricing.settings();
    return s.mode === 'fixed' ? fixed : s.minCredits;
  }

  /**
   * What to charge for an AI request that has already been answered: the fixed price, or the real
   * token cost plus markup. Never more than the student holds, so an expensive answer can't fail the charge.
   */
  async aiCharge(userId: string, fixed: number, tally: UsageTally) {
    const want = creditsToCharge(fixed, tally, await this.pricing.settings());
    return Math.max(1, Math.min(want, await this.balance(userId)));
  }

  async balance(userId: string) {
    const user = await this.prisma.user.findUniqueOrThrow({ where: { id: userId }, select: { creditBalance: true } });
    return user.creditBalance;
  }

  /** Fail fast before an AI call when the user can't afford it. */
  async assertCanAfford(userId: string, cost: number) {
    if ((await this.balance(userId)) < cost) throw insufficientCredits();
  }

  /**
   * Atomically deduct credits. The conditional update means two concurrent
   * spends can never take the balance below zero.
   */
  async spend(userId: string, type: CreditTxType, amount: number, note?: string, tx?: Tx) {
    const run = async (db: Tx) => {
      const updated = await db.user.updateMany({
        where: { id: userId, creditBalance: { gte: amount } },
        data: { creditBalance: { decrement: amount } },
      });
      if (updated.count === 0) throw insufficientCredits();
      const { creditBalance } = await db.user.findUniqueOrThrow({ where: { id: userId }, select: { creditBalance: true } });
      await db.creditTransaction.create({ data: { userId, type, amount: -amount, balanceAfter: creditBalance, note } });
      return creditBalance;
    };
    return tx ? run(tx) : this.prisma.$transaction(run);
  }

  /**
   * Add credits. When `reference` is given the grant is idempotent: the unique
   * index on CreditTransaction.reference rejects a second grant for it.
   * Returns null if the reference was already used.
   */
  async grant(userId: string, type: CreditTxType, amount: number, opts: { reference?: string; note?: string } = {}, tx?: Tx) {
    const run = async (db: Tx) => {
      if (opts.reference) {
        const existing = await db.creditTransaction.findUnique({ where: { reference: opts.reference } });
        if (existing) return null;
      }
      const { creditBalance } = await db.user.update({
        where: { id: userId },
        data: { creditBalance: { increment: amount } },
        select: { creditBalance: true },
      });
      await db.creditTransaction.create({
        data: { userId, type, amount, balanceAfter: creditBalance, reference: opts.reference, note: opts.note },
      });
      return creditBalance;
    };
    return tx ? run(tx) : this.prisma.$transaction(run);
  }

  history(userId: string) {
    return this.prisma.creditTransaction.findMany({
      where: { userId },
      orderBy: { createdAt: 'desc' },
      take: 50,
      select: { id: true, type: true, amount: true, balanceAfter: true, note: true, createdAt: true },
    });
  }

  packages() {
    return this.prisma.creditPackage.findMany({
      where: { active: true },
      orderBy: { sortOrder: 'asc' },
      select: { id: true, code: true, name: true, credits: true, priceKobo: true },
    });
  }
}
