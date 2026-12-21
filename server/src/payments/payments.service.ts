import { HttpStatus, Injectable, Logger } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { z } from 'zod';
import { config, isProd } from '../config.js';
import { AppError, notFound } from '../common/errors.js';
import { CreditsService } from '../credits/credits.service.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { PaystackClient, type PaystackTransaction } from './paystack.js';

/**
 * Where Paystack sends the student back to. Normally CLIENT_URL; outside production the address the
 * student is browsing from is used when it is localhost or a Cloudflare dev tunnel, so demos over a
 * tunnel return to the tunnel and not to the developer's own localhost.
 */
export function returnBaseUrl(origin?: string): string {
  if (origin && !isProd) {
    try {
      const u = new URL(origin);
      const host = u.hostname;
      if (host === 'localhost' || host === '127.0.0.1' || host.endsWith('.trycloudflare.com')) return u.origin;
    } catch {
      // fall through to the configured URL
    }
  }
  return config.CLIENT_URL;
}

export const initializeSchema = z.object({ packageCode: z.string().min(1).max(40) });

@Injectable()
export class PaymentsService {
  private readonly logger = new Logger('Payments');
  private readonly paystack = new PaystackClient(config.PAYSTACK_SECRET_KEY);

  constructor(
    private readonly prisma: PrismaService,
    private readonly credits: CreditsService,
  ) {}

  async initialize(userId: string, packageCode: string, origin?: string) {
    if (!this.paystack.configured) {
      throw new AppError(HttpStatus.SERVICE_UNAVAILABLE, 'payments_unavailable', 'Buying credits is not available yet. Please check back soon.');
    }
    const pkg = await this.prisma.creditPackage.findFirst({ where: { code: packageCode, active: true } });
    if (!pkg) throw notFound('Credit package');
    const user = await this.prisma.user.findUniqueOrThrow({ where: { id: userId } });
    const reference = `mab_${randomUUID().replace(/-/g, '')}`;
    await this.prisma.payment.create({
      data: { userId, packageId: pkg.id, reference, credits: pkg.credits, amountKobo: pkg.priceKobo },
    });
    const returnBase = returnBaseUrl(origin);
    this.logger.log(`Starting payment ${reference}; student returns to ${returnBase}`);
    try {
      const tx = await this.paystack.initialize({
        // Paystack needs an email; students who signed up with a username get a non-routable placeholder.
        email: user.email.includes('@') ? user.email : `${user.id}@students.mathsaibridge.invalid`,
        amountKobo: pkg.priceKobo,
        reference,
        callbackUrl: `${returnBase}/credits/callback`,
        metadata: { userId, packageCode: pkg.code, credits: pkg.credits },
      });
      return { authorizationUrl: tx.authorization_url, reference };
    } catch (e) {
      this.logger.error(e instanceof Error ? e.message : String(e));
      await this.prisma.payment.update({ where: { reference }, data: { status: 'failed' } });
      throw new AppError(HttpStatus.BAD_GATEWAY, 'payment_init_failed', "Couldn't start the payment. Please try again.");
    }
  }

  /** Called when Paystack redirects the student back. Always re-checks with Paystack server-side. */
  async verify(userId: string, reference: string) {
    const payment = await this.prisma.payment.findFirst({ where: { reference, userId } });
    if (!payment) throw notFound('Payment');
    if (payment.status === 'pending' && this.paystack.configured) {
      try {
        await this.applyTransaction(await this.paystack.verify(reference));
      } catch (e) {
        this.logger.warn(`Verify failed for ${reference}: ${e instanceof Error ? e.message : e}`);
      }
    }
    const fresh = await this.prisma.payment.findUniqueOrThrow({ where: { reference } });
    return { reference, status: fresh.status, credits: fresh.credits, balance: await this.credits.balance(userId) };
  }

  /** Admin tool: ask Paystack about a payment still marked pending (e.g. the student never came back to the app). */
  async recheck(reference: string) {
    if (!this.paystack.configured) throw new AppError(HttpStatus.SERVICE_UNAVAILABLE, 'payments_unavailable', 'Paystack is not configured.');
    const payment = await this.prisma.payment.findUnique({ where: { reference } });
    if (!payment) throw notFound('Payment');
    if (payment.status === 'pending') {
      try {
        await this.applyTransaction(await this.paystack.verify(reference));
      } catch (e) {
        this.logger.warn(`Recheck failed for ${reference}: ${e instanceof Error ? e.message : e}`);
        throw new AppError(HttpStatus.BAD_GATEWAY, 'paystack_unreachable', "Couldn't reach Paystack to check this payment. Try again in a moment.");
      }
    }
    const fresh = await this.prisma.payment.findUniqueOrThrow({ where: { reference } });
    return { reference, status: fresh.status };
  }

  /** Webhook entry point (signature already checked by the controller). */
  async handleEvent(event: { event?: string; data?: PaystackTransaction }) {
    if (event.event !== 'charge.success' || !event.data?.reference) return;
    await this.applyTransaction(event.data);
  }

  /**
   * Idempotent: the pending→success update succeeds only once per reference, and the
   * credit grant is keyed on the same reference (unique), so retries and duplicate
   * webhooks can never credit twice.
   */
  async applyTransaction(tx: PaystackTransaction) {
    const payment = await this.prisma.payment.findUnique({ where: { reference: tx.reference } });
    if (!payment) {
      this.logger.warn(`Unknown payment reference ${tx.reference}`);
      return;
    }
    if (tx.status !== 'success') {
      if (['failed', 'abandoned', 'reversed'].includes(tx.status)) {
        await this.prisma.payment.updateMany({ where: { reference: tx.reference, status: 'pending' }, data: { status: 'failed' } });
      }
      return;
    }
    if (tx.amount !== payment.amountKobo || tx.currency !== 'NGN') {
      this.logger.error(`Amount/currency mismatch on ${tx.reference}: got ${tx.amount} ${tx.currency}, expected ${payment.amountKobo} NGN`);
      return;
    }
    await this.prisma.$transaction(async (db) => {
      const flipped = await db.payment.updateMany({ where: { reference: tx.reference, status: 'pending' }, data: { status: 'success', paidAt: new Date() } });
      if (flipped.count === 0) return;
      await this.credits.grant(payment.userId, 'purchase', payment.credits, { reference: `paystack:${tx.reference}`, note: `Bought ${payment.credits} credits` }, db);
    });
  }
}
