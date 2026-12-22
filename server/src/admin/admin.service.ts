import { HttpStatus, Injectable } from '@nestjs/common';
import bcrypt from 'bcryptjs';
import { z } from 'zod';
import { signupPolicySchema } from '../auth/signup-policy.js';
import { config } from '../config.js';
import { forgetSuspension } from '../common/auth.js';
import { AppError, badRequest, notFound } from '../common/errors.js';
import { CreditsService } from '../credits/credits.service.js';
import { PaymentsService } from '../payments/payments.service.js';
import { PricingStore, creditsForCost, tokenCostUsd, type PricingSettings } from '../pricing/pricing.js';
import { PrismaService } from '../prisma/prisma.service.js';
import type { Prisma } from '../generated/prisma/client.js';

export const listSchema = z.object({
  q: z.string().trim().max(80).optional(),
  page: z.coerce.number().int().min(1).default(1),
  status: z.enum(['pending', 'success', 'failed']).optional(),
  filter: z.enum(['all', 'suspended', 'nocredits', 'paying']).default('all'),
  sort: z.enum(['newest', 'credits', 'name']).default('newest'),
});
export const rangeSchema = z.object({ days: z.coerce.number().int().refine((n) => [7, 30, 90].includes(n)).default(30) });
export const adjustSchema = z.object({ amount: z.number().int().refine((n) => n !== 0, 'Enter a non-zero amount').refine((n) => Math.abs(n) <= 100_000), note: z.string().trim().min(2).max(120) });
export const passwordSchema = z.object({ password: z.string().min(6).max(100) });
export const suspendSchema = z.object({ suspended: z.boolean(), reason: z.string().trim().max(120).default('') });
export const bulkSchema = z.object({
  audience: z.enum(['all', 'zero', 'low', 'paying', 'active', 'new']),
  maxBalance: z.number().int().min(0).max(1000).default(5),
  amount: z.number().int().min(1).max(1000),
  note: z.string().trim().min(2).max(120),
  dryRun: z.boolean().default(false),
});
export const settingsSchema = z.object({
  mode: z.enum(['fixed', 'metered']),
  usdToNgn: z.number().positive().max(100_000),
  nairaPerCredit: z.number().positive().max(100_000),
  markup: z.number().min(0.1).max(100),
  minCredits: z.number().int().min(1).max(1000),
  signupCredits: z.number().int().min(0).max(1000),
});
export const modelPriceSchema = z.object({
  label: z.string().trim().min(1).max(60),
  inputUsdPerM: z.number().min(0).max(10_000),
  outputUsdPerM: z.number().min(0).max(10_000),
  note: z.string().trim().max(200).nullish(),
});
export const packageSchema = z.object({
  name: z.string().trim().min(2).max(40),
  credits: z.number().int().min(1).max(100_000),
  priceNgn: z.number().min(50).max(10_000_000),
  active: z.boolean().default(true),
  sortOrder: z.number().int().min(0).max(1000).default(0),
});
export const newPackageSchema = packageSchema.extend({ code: z.string().trim().toLowerCase().regex(/^[a-z0-9-]{2,30}$/, 'Use letters, numbers and dashes') });
export const promoteSchema = z.object({ email: z.string().trim().toLowerCase().min(3).max(120) });

const PAGE = 20;
const DAY = 86_400_000;
/** One-off content generation (lessons, question banks) is a build cost, not student usage. */
const BUILD_FEATURES = ['seed_lesson', 'seed_questions'];
const STUDENT_USAGE = { feature: { notIn: BUILD_FEATURES } };

/** The last `n` UTC calendar days, oldest first, as YYYY-MM-DD. */
function lastDays(n: number) {
  const today = new Date();
  today.setUTCHours(0, 0, 0, 0);
  return Array.from({ length: n }, (_, i) => new Date(today.getTime() - (n - 1 - i) * DAY).toISOString().slice(0, 10));
}
const startOf = (day: string) => new Date(`${day}T00:00:00.000Z`);
const pct = (now: number, before: number) => (before > 0 ? ((now - before) / before) * 100 : null);

@Injectable()
export class AdminService {
  private readonly pricing: PricingStore;

  constructor(
    private readonly prisma: PrismaService,
    private readonly credits: CreditsService,
    private readonly payments: PaymentsService,
  ) {
    this.pricing = new PricingStore(prisma);
  }

  /** Every change an admin makes is written here, so there is always a record of who did what. */
  private async audit(adminId: string, action: string, detail = '', targetUserId?: string) {
    await this.prisma.adminAction.create({ data: { adminId, action, detail, targetUserId } });
  }

  // ---------------------------------------------------------------- dashboard

  async overview(days: number) {
    const dayList = lastDays(days);
    const since = startOf(dayList[0]);
    const prevSince = new Date(since.getTime() - days * DAY);
    const settings = await this.pricing.settings();
    const rate = settings.usdToNgn;
    const paid = { status: 'success' as const };
    const inRange = { gte: since };
    const inPrev = { gte: prevSince, lt: since };

    const [revNow, revPrev, usageNow, usagePrev, signNow, signPrev, activeNow, activePrev] = await Promise.all([
      this.prisma.payment.aggregate({ where: { ...paid, paidAt: inRange }, _sum: { amountKobo: true }, _count: true }),
      this.prisma.payment.aggregate({ where: { ...paid, paidAt: inPrev }, _sum: { amountKobo: true } }),
      this.prisma.aiUsageLog.aggregate({ where: { ...STUDENT_USAGE, createdAt: inRange }, _sum: { inputTokens: true, outputTokens: true, costUsd: true }, _count: true }),
      this.prisma.aiUsageLog.aggregate({ where: { ...STUDENT_USAGE, createdAt: inPrev }, _sum: { costUsd: true }, _count: true }),
      this.prisma.user.count({ where: { role: 'student', createdAt: inRange } }),
      this.prisma.user.count({ where: { role: 'student', createdAt: inPrev } }),
      this.prisma.aiUsageLog.groupBy({ by: ['userId'], where: { ...STUDENT_USAGE, createdAt: inRange, userId: { not: null } } }),
      this.prisma.aiUsageLog.groupBy({ by: ['userId'], where: { ...STUDENT_USAGE, createdAt: inPrev, userId: { not: null } } }),
    ]);

    const [revDaily, aiDaily, signDaily, byFeature, top, payStatus, totals, creditFlow] = await Promise.all([
      this.prisma.$queryRaw<{ d: string; v: number }[]>`
        SELECT to_char("paidAt", 'YYYY-MM-DD') AS d, sum("amountKobo")::float8 AS v FROM "Payment"
        WHERE status = 'success' AND "paidAt" >= ${since} GROUP BY 1`,
      this.prisma.$queryRaw<{ d: string; cost: number; n: number }[]>`
        SELECT to_char("createdAt", 'YYYY-MM-DD') AS d, sum("costUsd")::float8 AS cost, count(*)::int AS n FROM "AiUsageLog"
        WHERE "createdAt" >= ${since} AND feature NOT IN ('seed_lesson', 'seed_questions') GROUP BY 1`,
      this.prisma.$queryRaw<{ d: string; n: number }[]>`
        SELECT to_char("createdAt", 'YYYY-MM-DD') AS d, count(*)::int AS n FROM "User"
        WHERE role = 'student' AND "createdAt" >= ${since} GROUP BY 1`,
      this.prisma.aiUsageLog.groupBy({ by: ['feature'], where: { ...STUDENT_USAGE, createdAt: inRange }, _sum: { inputTokens: true, outputTokens: true, costUsd: true }, _count: true }),
      this.prisma.aiUsageLog.groupBy({
        by: ['userId'],
        where: { ...STUDENT_USAGE, createdAt: inRange, userId: { not: null } },
        _sum: { costUsd: true, inputTokens: true, outputTokens: true },
        _count: true,
        orderBy: { _sum: { costUsd: 'desc' } },
        take: 8,
      }),
      this.prisma.payment.groupBy({ by: ['status'], where: { createdAt: inRange }, _count: true }),
      Promise.all([
        this.prisma.user.count({ where: { role: 'student' } }),
        this.prisma.user.count({ where: { role: 'student', suspendedAt: { not: null } } }),
        this.prisma.user.aggregate({ where: { role: 'student' }, _sum: { creditBalance: true } }),
        this.prisma.payment.count({ where: { status: 'pending' } }),
        this.prisma.aiUsageLog.aggregate({ where: { feature: { in: BUILD_FEATURES } }, _sum: { costUsd: true } }),
      ]),
      this.prisma.creditTransaction.groupBy({ by: ['type'], where: { createdAt: inRange }, _sum: { amount: true } }),
    ]);

    const topUsers = await this.prisma.user.findMany({ where: { id: { in: top.map((t) => t.userId!) } }, select: { id: true, name: true, email: true } });
    const topPaid = await this.prisma.payment.groupBy({ by: ['userId'], where: { ...paid, userId: { in: top.map((t) => t.userId!) } }, _sum: { amountKobo: true } });
    const nameOf = new Map(topUsers.map((u) => [u.id, u]));
    const paidOf = new Map(topPaid.map((p) => [p.userId, (p._sum.amountKobo ?? 0) / 100]));

    const revBy = new Map(revDaily.map((r) => [r.d, r.v / 100]));
    const aiBy = new Map(aiDaily.map((r) => [r.d, r]));
    const signBy = new Map(signDaily.map((r) => [r.d, r.n]));
    const series = dayList.map((day) => ({
      day,
      revenueNgn: revBy.get(day) ?? 0,
      aiCostNgn: (aiBy.get(day)?.cost ?? 0) * rate,
      requests: aiBy.get(day)?.n ?? 0,
      signups: signBy.get(day) ?? 0,
    }));

    const revenueNgn = (revNow._sum.amountKobo ?? 0) / 100;
    const revenuePrev = (revPrev._sum.amountKobo ?? 0) / 100;
    const aiCostNgn = (usageNow._sum.costUsd ?? 0) * rate;
    const aiCostPrev = (usagePrev._sum.costUsd ?? 0) * rate;
    const flow = Object.fromEntries(creditFlow.map((c) => [c.type, c._sum.amount ?? 0]));
    const [studentsTotal, suspendedTotal, creditsHeld, pendingTotal, build] = totals;

    return {
      days,
      usdToNgn: rate,
      stats: {
        revenue: { value: revenueNgn, prev: revenuePrev, change: pct(revenueNgn, revenuePrev), payments: revNow._count },
        aiCost: { value: aiCostNgn, prev: aiCostPrev, change: pct(aiCostNgn, aiCostPrev) },
        margin: { value: revenueNgn - aiCostNgn, prev: revenuePrev - aiCostPrev },
        newStudents: { value: signNow, prev: signPrev, change: pct(signNow, signPrev) },
        activeStudents: { value: activeNow.length, prev: activePrev.length, change: pct(activeNow.length, activePrev.length) },
        requests: { value: usageNow._count, prev: usagePrev._count, change: pct(usageNow._count, usagePrev._count) },
      },
      totals: {
        students: studentsTotal,
        suspended: suspendedTotal,
        creditsHeld: creditsHeld._sum.creditBalance ?? 0,
        pendingPayments: pendingTotal,
        contentBuildCostUsd: build._sum.costUsd ?? 0,
        tokens: (usageNow._sum.inputTokens ?? 0) + (usageNow._sum.outputTokens ?? 0),
      },
      credits: {
        sold: flow.purchase ?? 0,
        spent: Math.abs((flow.spend_tutor ?? 0) + (flow.spend_checker ?? 0)),
        bonus: flow.signup_bonus ?? 0,
        adjusted: flow.admin_adjust ?? 0,
      },
      paymentStatus: Object.fromEntries(['success', 'pending', 'failed'].map((s) => [s, payStatus.find((p) => p.status === s)?._count ?? 0])),
      series,
      byFeature: byFeature
        .map((f) => ({ feature: f.feature, calls: f._count, inputTokens: f._sum.inputTokens ?? 0, outputTokens: f._sum.outputTokens ?? 0, costNgn: (f._sum.costUsd ?? 0) * rate }))
        .sort((a, b) => b.costNgn - a.costNgn),
      topStudents: top.map((t) => ({
        id: t.userId!,
        name: nameOf.get(t.userId!)?.name ?? 'Unknown',
        email: nameOf.get(t.userId!)?.email ?? '',
        requests: t._count,
        tokens: (t._sum.inputTokens ?? 0) + (t._sum.outputTokens ?? 0),
        costNgn: (t._sum.costUsd ?? 0) * rate,
        paidNgn: paidOf.get(t.userId!) ?? 0,
      })),
    };
  }

  // ----------------------------------------------------------------- students

  async students(input: z.infer<typeof listSchema>) {
    const where: Prisma.UserWhereInput = {
      role: 'student',
      ...(input.q ? { OR: [{ name: { contains: input.q, mode: 'insensitive' } }, { email: { contains: input.q, mode: 'insensitive' } }] } : {}),
      ...(input.filter === 'suspended' ? { suspendedAt: { not: null } } : {}),
      ...(input.filter === 'nocredits' ? { creditBalance: 0 } : {}),
      ...(input.filter === 'paying' ? { payments: { some: { status: 'success' as const } } } : {}),
    };
    const orderBy: Prisma.UserOrderByWithRelationInput = input.sort === 'credits' ? { creditBalance: 'desc' } : input.sort === 'name' ? { name: 'asc' } : { createdAt: 'desc' };
    const [total, users, settings] = await Promise.all([
      this.prisma.user.count({ where }),
      this.prisma.user.findMany({
        where,
        orderBy,
        skip: (input.page - 1) * PAGE,
        take: PAGE,
        select: { id: true, name: true, email: true, creditBalance: true, createdAt: true, suspendedAt: true, profile: { select: { classLevel: true } } },
      }),
      this.pricing.settings(),
    ]);
    const ids = users.map((u) => u.id);
    const [usage, paid] = await Promise.all([
      this.prisma.aiUsageLog.groupBy({ by: ['userId'], where: { userId: { in: ids } }, _sum: { inputTokens: true, outputTokens: true, costUsd: true }, _count: true, _max: { createdAt: true } }),
      this.prisma.payment.groupBy({ by: ['userId'], where: { userId: { in: ids }, status: 'success' }, _sum: { amountKobo: true } }),
    ]);
    const usageBy = new Map(usage.map((u) => [u.userId, u]));
    const paidBy = new Map(paid.map((p) => [p.userId, p._sum.amountKobo ?? 0]));
    return {
      page: input.page,
      pageSize: PAGE,
      total,
      items: users.map((u) => {
        const us = usageBy.get(u.id);
        const costUsd = us?._sum.costUsd ?? 0;
        return {
          id: u.id,
          name: u.name,
          email: u.email,
          classLevel: u.profile?.classLevel ?? null,
          credits: u.creditBalance,
          suspended: !!u.suspendedAt,
          joined: u.createdAt,
          lastActive: us?._max.createdAt ?? null,
          aiCalls: us?._count ?? 0,
          tokens: (us?._sum.inputTokens ?? 0) + (us?._sum.outputTokens ?? 0),
          costNgn: costUsd * settings.usdToNgn,
          paidNgn: (paidBy.get(u.id) ?? 0) / 100,
        };
      }),
    };
  }

  async student(id: string) {
    const user = await this.prisma.user.findFirst({
      where: { id, role: 'student' },
      select: { id: true, name: true, email: true, creditBalance: true, createdAt: true, suspendedAt: true, profile: { select: { classLevel: true } } },
    });
    if (!user) throw notFound('Student');
    const dayList = lastDays(30);
    const since = startOf(dayList[0]);
    const [settings, payments, ledger, byFeature, recent, lessons, tests, retests, mocks, chats, checks, mastery, daily, trail] = await Promise.all([
      this.pricing.settings(),
      this.prisma.payment.findMany({ where: { userId: id }, orderBy: { createdAt: 'desc' }, take: 50, include: { package: { select: { name: true } } } }),
      this.prisma.creditTransaction.findMany({ where: { userId: id }, orderBy: { createdAt: 'desc' }, take: 100 }),
      this.prisma.aiUsageLog.groupBy({ by: ['feature'], where: { userId: id }, _sum: { inputTokens: true, outputTokens: true, costUsd: true }, _count: true }),
      this.prisma.aiUsageLog.findMany({ where: { userId: id }, orderBy: { createdAt: 'desc' }, take: 30 }),
      this.prisma.lessonProgress.count({ where: { userId: id } }),
      this.prisma.diagnosticAttempt.count({ where: { userId: id } }),
      this.prisma.retestAttempt.count({ where: { userId: id } }),
      this.prisma.mockExam.count({ where: { userId: id, status: 'submitted' } }),
      this.prisma.tutorConversation.count({ where: { userId: id } }),
      this.prisma.checkerSubmission.count({ where: { userId: id } }),
      this.prisma.topicMastery.findMany({ where: { userId: id }, include: { topic: { select: { title: true } } }, orderBy: { score: 'asc' } }),
      this.prisma.$queryRaw<{ d: string; cost: number; n: number }[]>`
        SELECT to_char("createdAt", 'YYYY-MM-DD') AS d, sum("costUsd")::float8 AS cost, count(*)::int AS n FROM "AiUsageLog"
        WHERE "userId" = ${id}::uuid AND "createdAt" >= ${since} GROUP BY 1`,
      this.prisma.adminAction.findMany({ where: { targetUserId: id }, orderBy: { createdAt: 'desc' }, take: 20, include: { admin: { select: { name: true } } } }),
    ]);
    const totalCostUsd = byFeature.reduce((n, f) => n + (f._sum.costUsd ?? 0), 0);
    const paidKobo = payments.filter((p) => p.status === 'success').reduce((n, p) => n + p.amountKobo, 0);
    const dailyBy = new Map(daily.map((d) => [d.d, d]));
    return {
      profile: { id: user.id, name: user.name, email: user.email, classLevel: user.profile?.classLevel ?? null, credits: user.creditBalance, joined: user.createdAt, suspendedAt: user.suspendedAt },
      money: { paidNgn: paidKobo / 100, aiCostUsd: totalCostUsd, aiCostNgn: totalCostUsd * settings.usdToNgn, usdToNgn: settings.usdToNgn },
      activity: { lessonsCompleted: lessons, diagnostics: tests, retests, mocks, tutorChats: chats, checks },
      dailyUsage: dayList.map((day) => ({ day, aiCostNgn: (dailyBy.get(day)?.cost ?? 0) * settings.usdToNgn, requests: dailyBy.get(day)?.n ?? 0 })),
      payments: payments.map((p) => ({ id: p.id, reference: p.reference, package: p.package.name, credits: p.credits, amountNgn: p.amountKobo / 100, status: p.status, paidAt: p.paidAt, createdAt: p.createdAt })),
      ledger: ledger.map((t) => ({ id: t.id, type: t.type, amount: t.amount, balanceAfter: t.balanceAfter, note: t.note, createdAt: t.createdAt })),
      usageByFeature: byFeature.map((f) => ({
        feature: f.feature,
        calls: f._count,
        inputTokens: f._sum.inputTokens ?? 0,
        outputTokens: f._sum.outputTokens ?? 0,
        costUsd: f._sum.costUsd ?? 0,
      })),
      recentUsage: recent.map((r) => ({ id: r.id, feature: r.feature, model: r.model, inputTokens: r.inputTokens, outputTokens: r.outputTokens, costUsd: r.costUsd, success: r.success, createdAt: r.createdAt })),
      mastery: mastery.map((m) => ({ topic: m.topic.title, status: m.status, score: m.score, attempts: m.attempts })),
      adminTrail: trail.map((a) => ({ id: a.id, action: a.action, detail: a.detail, admin: a.admin?.name ?? 'Removed admin', createdAt: a.createdAt })),
    };
  }

  async adjustCredits(adminId: string, studentId: string, input: z.infer<typeof adjustSchema>) {
    await this.student(studentId);
    const note = `Admin: ${input.note}`;
    const balance =
      input.amount > 0
        ? await this.credits.grant(studentId, 'admin_adjust', input.amount, { note })
        : await this.credits.spend(studentId, 'admin_adjust', -input.amount, note);
    await this.audit(adminId, input.amount > 0 ? 'credits_added' : 'credits_removed', `${input.amount > 0 ? '+' : ''}${input.amount} credits. ${input.note}`, studentId);
    return { balance };
  }

  async resetPassword(adminId: string, studentId: string, input: z.infer<typeof passwordSchema>) {
    await this.student(studentId);
    await this.prisma.user.update({ where: { id: studentId }, data: { passwordHash: await bcrypt.hash(input.password, 10) } });
    await this.audit(adminId, 'password_reset', '', studentId);
    return { ok: true };
  }

  async setSuspended(adminId: string, studentId: string, input: z.infer<typeof suspendSchema>) {
    await this.student(studentId);
    await this.prisma.user.update({ where: { id: studentId }, data: { suspendedAt: input.suspended ? new Date() : null } });
    forgetSuspension(studentId);
    await this.audit(adminId, input.suspended ? 'suspended' : 'reinstated', input.reason, studentId);
    return { suspended: input.suspended };
  }

  /** Give credits to a group at once (a promotion, a class, everyone who ran out). */
  async bulkCredits(adminId: string, input: z.infer<typeof bulkSchema>) {
    const day30 = new Date(Date.now() - 30 * DAY);
    const day7 = new Date(Date.now() - 7 * DAY);
    const where: Prisma.UserWhereInput = {
      role: 'student',
      suspendedAt: null,
      ...(input.audience === 'zero' ? { creditBalance: 0 } : {}),
      ...(input.audience === 'low' ? { creditBalance: { lte: input.maxBalance } } : {}),
      ...(input.audience === 'paying' ? { payments: { some: { status: 'success' as const } } } : {}),
      ...(input.audience === 'active' ? { aiUsageLogs: { some: { createdAt: { gte: day30 }, feature: { notIn: BUILD_FEATURES } } } } : {}),
      ...(input.audience === 'new' ? { createdAt: { gte: day7 } } : {}),
    };
    const recipients = await this.prisma.user.findMany({ where, select: { id: true }, take: 5001 });
    if (recipients.length > 5000) throw badRequest('That is more than 5,000 students. Narrow the group first.', 'too_many');
    if (input.dryRun) return { recipients: recipients.length, granted: false };
    for (const r of recipients) await this.credits.grant(r.id, 'admin_adjust', input.amount, { note: `Admin: ${input.note}` });
    await this.audit(adminId, 'bulk_credits', `+${input.amount} credits to ${recipients.length} students (${input.audience}). ${input.note}`);
    return { recipients: recipients.length, granted: true };
  }

  // ----------------------------------------------------------------- payments

  async payments_list(input: z.infer<typeof listSchema>) {
    const where: Prisma.PaymentWhereInput = {
      ...(input.status ? { status: input.status } : {}),
      ...(input.q
        ? { OR: [{ reference: { contains: input.q, mode: 'insensitive' } }, { user: { name: { contains: input.q, mode: 'insensitive' } } }, { user: { email: { contains: input.q, mode: 'insensitive' } } }] }
        : {}),
    };
    const [total, rows] = await Promise.all([
      this.prisma.payment.count({ where }),
      this.prisma.payment.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip: (input.page - 1) * PAGE,
        take: PAGE,
        include: { user: { select: { id: true, name: true, email: true } }, package: { select: { name: true } } },
      }),
    ]);
    return {
      page: input.page,
      pageSize: PAGE,
      total,
      items: rows.map((p) => ({
        id: p.id,
        reference: p.reference,
        student: p.user,
        package: p.package.name,
        credits: p.credits,
        amountNgn: p.amountKobo / 100,
        status: p.status,
        paidAt: p.paidAt,
        createdAt: p.createdAt,
      })),
    };
  }

  async recheckPayment(adminId: string, paymentId: string) {
    const payment = await this.prisma.payment.findUnique({ where: { id: paymentId } });
    if (!payment) throw notFound('Payment');
    const result = await this.payments.recheck(payment.reference);
    await this.audit(adminId, 'payment_rechecked', `${payment.reference} is now ${result.status}`, payment.userId);
    return result;
  }

  // ------------------------------------------------------------ credit bundles

  async packages() {
    const [rows, sales] = await Promise.all([
      this.prisma.creditPackage.findMany({ orderBy: { sortOrder: 'asc' } }),
      this.prisma.payment.groupBy({ by: ['packageId'], where: { status: 'success' }, _count: true, _sum: { amountKobo: true } }),
    ]);
    const soldBy = new Map(sales.map((s) => [s.packageId, s]));
    return rows.map((p) => ({
      id: p.id,
      code: p.code,
      name: p.name,
      credits: p.credits,
      priceNgn: p.priceKobo / 100,
      nairaPerCredit: p.priceKobo / 100 / p.credits,
      active: p.active,
      sortOrder: p.sortOrder,
      sold: soldBy.get(p.id)?._count ?? 0,
      revenueNgn: (soldBy.get(p.id)?._sum.amountKobo ?? 0) / 100,
    }));
  }

  async savePackage(adminId: string, id: string, input: z.infer<typeof packageSchema>) {
    const existing = await this.prisma.creditPackage.findUnique({ where: { id } });
    if (!existing) throw notFound('Credit bundle');
    await this.prisma.creditPackage.update({ where: { id }, data: { name: input.name, credits: input.credits, priceKobo: Math.round(input.priceNgn * 100), active: input.active, sortOrder: input.sortOrder } });
    await this.audit(adminId, 'bundle_changed', `${input.name}: ${input.credits} credits for ₦${input.priceNgn}${input.active ? '' : ' (hidden)'}`);
    return this.packages();
  }

  async createPackage(adminId: string, input: z.infer<typeof newPackageSchema>) {
    if (await this.prisma.creditPackage.findUnique({ where: { code: input.code } })) throw new AppError(HttpStatus.CONFLICT, 'code_taken', 'That bundle code is already used.');
    await this.prisma.creditPackage.create({
      data: { code: input.code, name: input.name, credits: input.credits, priceKobo: Math.round(input.priceNgn * 100), active: input.active, sortOrder: input.sortOrder },
    });
    await this.audit(adminId, 'bundle_created', `${input.name}: ${input.credits} credits for ₦${input.priceNgn}`);
    return this.packages();
  }

  // ------------------------------------------------------------------- pricing

  /** Prices, billing settings and what a typical request costs under them, from real recent usage. */
  async pricingOverview() {
    const [settings, models] = await Promise.all([this.pricing.settings(), this.prisma.modelPrice.findMany({ orderBy: { outputUsdPerM: 'asc' } })]);
    const { rates, known } = await this.pricing.ratesFor(config.GEMINI_MODEL);
    const since = new Date(Date.now() - 30 * DAY);
    const avg = await this.prisma.aiUsageLog.groupBy({
      by: ['feature'],
      where: { feature: { in: ['tutor', 'checker'] }, success: true, createdAt: { gte: since } },
      _avg: { inputTokens: true, outputTokens: true },
      _count: true,
    });
    return {
      activeModel: config.GEMINI_MODEL,
      activeModelHasPrice: known,
      settings,
      models: models.map((m) => ({ model: m.model, label: m.label, inputUsdPerM: m.inputUsdPerM, outputUsdPerM: m.outputUsdPerM, note: m.note, updatedAt: m.updatedAt })),
      fixedCredits: { tutor: config.CREDIT_COST_TUTOR, tutorPhoto: config.CREDIT_COST_TUTOR_PHOTO, checker: config.CREDIT_COST_CHECKER },
      typical: avg.map((a) => {
        const inputTokens = Math.round(a._avg.inputTokens ?? 0);
        const outputTokens = Math.round(a._avg.outputTokens ?? 0);
        const costUsd = tokenCostUsd(rates, inputTokens, outputTokens);
        return { feature: a.feature, calls: a._count, inputTokens, outputTokens, costUsd, costNgn: costUsd * settings.usdToNgn, credits: creditsForCost(costUsd, settings) };
      }),
    };
  }

  async signupPolicy() {
    const row = await this.prisma.signupPolicy.findUnique({ where: { id: 1 } });
    return { mode: row?.mode === 'only' ? 'only' : 'all', allowed: row?.allowed ?? [] };
  }

  async saveSignupPolicy(adminId: string, input: z.infer<typeof signupPolicySchema>) {
    await this.prisma.signupPolicy.upsert({ where: { id: 1 }, create: { id: 1, ...input }, update: input });
    await this.audit(adminId, 'signup_policy_changed', input.mode === 'all' ? 'Anyone can sign up' : `Only: ${input.allowed.join(', ')}`);
    return this.signupPolicy();
  }

  async saveSettings(adminId: string, input: PricingSettings) {
    await this.prisma.pricingSettings.upsert({ where: { id: 1 }, create: { id: 1, ...input }, update: input });
    PricingStore.invalidate();
    await this.audit(adminId, 'billing_changed', `${input.mode}, ₦${input.usdToNgn}/$, ₦${input.nairaPerCredit}/credit, ×${input.markup}, min ${input.minCredits}, signup ${input.signupCredits}`);
    return this.pricingOverview();
  }

  async saveModelPrice(adminId: string, model: string, input: z.infer<typeof modelPriceSchema>) {
    if (!/^[a-z0-9][a-z0-9._-]{1,80}$/i.test(model)) throw badRequest('Model id looks wrong.', 'bad_model');
    const data = { label: input.label, inputUsdPerM: input.inputUsdPerM, outputUsdPerM: input.outputUsdPerM, note: input.note ?? null };
    await this.prisma.modelPrice.upsert({ where: { model }, create: { model, ...data }, update: data });
    PricingStore.invalidate();
    await this.audit(adminId, 'model_price_changed', `${model}: $${input.inputUsdPerM} in / $${input.outputUsdPerM} out per 1M tokens`);
    return this.pricingOverview();
  }

  async deleteModelPrice(adminId: string, model: string) {
    if (model === config.GEMINI_MODEL) throw badRequest('This is the model in use. Change GEMINI_MODEL before removing its price.', 'model_in_use');
    await this.prisma.modelPrice.deleteMany({ where: { model } });
    PricingStore.invalidate();
    await this.audit(adminId, 'model_price_removed', model);
    return this.pricingOverview();
  }

  // -------------------------------------------------------- activity and admins

  async activity(page: number) {
    const [total, rows] = await Promise.all([
      this.prisma.adminAction.count(),
      this.prisma.adminAction.findMany({ orderBy: { createdAt: 'desc' }, skip: (page - 1) * PAGE, take: PAGE, include: { admin: { select: { name: true } } } }),
    ]);
    const targets = await this.prisma.user.findMany({ where: { id: { in: rows.map((r) => r.targetUserId).filter((x): x is string => !!x) } }, select: { id: true, name: true } });
    const nameOf = new Map(targets.map((t) => [t.id, t.name]));
    return {
      page,
      pageSize: PAGE,
      total,
      items: rows.map((r) => ({
        id: r.id,
        action: r.action,
        detail: r.detail,
        admin: r.admin?.name ?? 'Removed admin',
        target: r.targetUserId ? { id: r.targetUserId, name: nameOf.get(r.targetUserId) ?? 'Deleted student' } : null,
        createdAt: r.createdAt,
      })),
    };
  }

  admins() {
    return this.prisma.user.findMany({ where: { role: 'admin' }, orderBy: { createdAt: 'asc' }, select: { id: true, name: true, email: true, createdAt: true } });
  }

  async promote(adminId: string, input: z.infer<typeof promoteSchema>) {
    const user = await this.prisma.user.findUnique({ where: { email: input.email } });
    if (!user) throw notFound('Account with that email');
    if (user.role === 'admin') throw badRequest('That account is already an admin.', 'already_admin');
    await this.prisma.user.update({ where: { id: user.id }, data: { role: 'admin' } });
    await this.audit(adminId, 'admin_added', user.email, user.id);
    return this.admins();
  }

  async demote(adminId: string, id: string) {
    if (id === adminId) throw badRequest("You can't remove your own admin access.", 'self_demote');
    const user = await this.prisma.user.findFirst({ where: { id, role: 'admin' } });
    if (!user) throw notFound('Admin');
    await this.prisma.user.update({ where: { id }, data: { role: 'student' } });
    await this.audit(adminId, 'admin_removed', user.email, id);
    return this.admins();
  }
}
