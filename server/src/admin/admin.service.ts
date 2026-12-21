import { Injectable } from '@nestjs/common';
import bcrypt from 'bcryptjs';
import { z } from 'zod';
import { config } from '../config.js';
import { badRequest, notFound } from '../common/errors.js';
import { CreditsService } from '../credits/credits.service.js';
import { PricingStore, creditsForCost, tokenCostUsd, type PricingSettings } from '../pricing/pricing.js';
import { PrismaService } from '../prisma/prisma.service.js';
import type { Prisma } from '../generated/prisma/client.js';

export const listSchema = z.object({
  q: z.string().trim().max(80).optional(),
  page: z.coerce.number().int().min(1).default(1),
  status: z.enum(['pending', 'success', 'failed']).optional(),
});
export const adjustSchema = z.object({ amount: z.number().int().refine((n) => n !== 0, 'Enter a non-zero amount').refine((n) => Math.abs(n) <= 100_000), note: z.string().trim().min(2).max(120) });
export const passwordSchema = z.object({ password: z.string().min(6).max(100) });
export const settingsSchema = z.object({
  mode: z.enum(['fixed', 'metered']),
  usdToNgn: z.number().positive().max(100_000),
  nairaPerCredit: z.number().positive().max(100_000),
  markup: z.number().min(0.1).max(100),
  minCredits: z.number().int().min(1).max(1000),
});
export const modelPriceSchema = z.object({
  label: z.string().trim().min(1).max(60),
  inputUsdPerM: z.number().min(0).max(10_000),
  outputUsdPerM: z.number().min(0).max(10_000),
  note: z.string().trim().max(200).nullish(),
});

const PAGE = 20;
const DAY = 86_400_000;
/** One-off content generation (lessons, question banks) is a build cost, not student usage. */
const BUILD_FEATURES = ['seed_lesson', 'seed_questions'];
const STUDENT_USAGE = { feature: { notIn: BUILD_FEATURES } };

@Injectable()
export class AdminService {
  private readonly pricing: PricingStore;

  constructor(
    private readonly prisma: PrismaService,
    private readonly credits: CreditsService,
  ) {
    this.pricing = new PricingStore(prisma);
  }

  async overview() {
    const since = new Date(Date.now() - 30 * DAY);
    const settings = await this.pricing.settings();
    const ngn = (usd: number) => usd * settings.usdToNgn;
    const paid = { status: 'success' as const };
    const [students, newStudents, activeRows, revAll, rev30, pending, sold, spent, ai30, aiAll, build, byFeature, daily] = await Promise.all([
      this.prisma.user.count({ where: { role: 'student' } }),
      this.prisma.user.count({ where: { role: 'student', createdAt: { gte: since } } }),
      this.prisma.aiUsageLog.groupBy({ by: ['userId'], where: { ...STUDENT_USAGE, createdAt: { gte: since }, userId: { not: null } } }),
      this.prisma.payment.aggregate({ where: paid, _sum: { amountKobo: true }, _count: true }),
      this.prisma.payment.aggregate({ where: { ...paid, paidAt: { gte: since } }, _sum: { amountKobo: true } }),
      this.prisma.payment.count({ where: { status: 'pending' } }),
      this.prisma.creditTransaction.aggregate({ where: { type: 'purchase' }, _sum: { amount: true } }),
      this.prisma.creditTransaction.aggregate({ where: { type: { in: ['spend_tutor', 'spend_checker'] } }, _sum: { amount: true } }),
      this.prisma.aiUsageLog.aggregate({ where: { ...STUDENT_USAGE, createdAt: { gte: since } }, _sum: { inputTokens: true, outputTokens: true, costUsd: true }, _count: true }),
      this.prisma.aiUsageLog.aggregate({ where: STUDENT_USAGE, _sum: { costUsd: true } }),
      this.prisma.aiUsageLog.aggregate({ where: { feature: { in: BUILD_FEATURES } }, _sum: { costUsd: true } }),
      this.prisma.aiUsageLog.groupBy({
        by: ['feature'],
        where: { ...STUDENT_USAGE, createdAt: { gte: since } },
        _sum: { inputTokens: true, outputTokens: true, costUsd: true },
        _count: true,
      }),
      this.prisma.$queryRaw<{ day: Date; calls: bigint; cost: number }[]>`
        SELECT date_trunc('day', "createdAt") AS day, count(*) AS calls, coalesce(sum("costUsd"), 0) AS cost
        FROM "AiUsageLog" WHERE "createdAt" >= ${since} AND feature NOT IN ('seed_lesson', 'seed_questions') GROUP BY 1 ORDER BY 1`,
    ]);
    const revenue30Ngn = (rev30._sum.amountKobo ?? 0) / 100;
    const cost30Usd = ai30._sum.costUsd ?? 0;
    return {
      students: { total: students, new30d: newStudents, active30d: activeRows.length },
      revenue: { totalNgn: (revAll._sum.amountKobo ?? 0) / 100, last30dNgn: revenue30Ngn, payments: revAll._count, pending },
      credits: { sold: sold._sum.amount ?? 0, spent: Math.abs(spent._sum.amount ?? 0) },
      ai: {
        last30d: {
          calls: ai30._count,
          inputTokens: ai30._sum.inputTokens ?? 0,
          outputTokens: ai30._sum.outputTokens ?? 0,
          costUsd: cost30Usd,
          costNgn: ngn(cost30Usd),
        },
        allTimeCostUsd: aiAll._sum.costUsd ?? 0,
        contentBuildCostUsd: build._sum.costUsd ?? 0,
        marginNgn30d: revenue30Ngn - ngn(cost30Usd),
        usdToNgn: settings.usdToNgn,
        byFeature: byFeature
          .map((f) => ({
            feature: f.feature,
            calls: f._count,
            inputTokens: f._sum.inputTokens ?? 0,
            outputTokens: f._sum.outputTokens ?? 0,
            costUsd: f._sum.costUsd ?? 0,
          }))
          .sort((a, b) => b.costUsd - a.costUsd),
        daily: daily.map((d) => ({ day: d.day.toISOString().slice(0, 10), calls: Number(d.calls), costUsd: Number(d.cost) })),
      },
    };
  }

  async students(input: z.infer<typeof listSchema>) {
    const where: Prisma.UserWhereInput = {
      role: 'student',
      ...(input.q ? { OR: [{ name: { contains: input.q, mode: 'insensitive' } }, { email: { contains: input.q, mode: 'insensitive' } }] } : {}),
    };
    const [total, users, settings] = await Promise.all([
      this.prisma.user.count({ where }),
      this.prisma.user.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip: (input.page - 1) * PAGE,
        take: PAGE,
        select: { id: true, name: true, email: true, creditBalance: true, createdAt: true, profile: { select: { classLevel: true } } },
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
          joined: u.createdAt,
          lastActive: us?._max.createdAt ?? null,
          aiCalls: us?._count ?? 0,
          tokens: (us?._sum.inputTokens ?? 0) + (us?._sum.outputTokens ?? 0),
          costUsd,
          costNgn: costUsd * settings.usdToNgn,
          paidNgn: (paidBy.get(u.id) ?? 0) / 100,
        };
      }),
    };
  }

  async student(id: string) {
    const user = await this.prisma.user.findFirst({
      where: { id, role: 'student' },
      select: { id: true, name: true, email: true, creditBalance: true, createdAt: true, profile: { select: { classLevel: true } } },
    });
    if (!user) throw notFound('Student');
    const [settings, payments, ledger, byFeature, recent, lessons, tests, retests, mocks, chats, checks, mastery] = await Promise.all([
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
    ]);
    const totalCostUsd = byFeature.reduce((n, f) => n + (f._sum.costUsd ?? 0), 0);
    const paidKobo = payments.filter((p) => p.status === 'success').reduce((n, p) => n + p.amountKobo, 0);
    return {
      profile: { id: user.id, name: user.name, email: user.email, classLevel: user.profile?.classLevel ?? null, credits: user.creditBalance, joined: user.createdAt },
      money: { paidNgn: paidKobo / 100, aiCostUsd: totalCostUsd, aiCostNgn: totalCostUsd * settings.usdToNgn, usdToNgn: settings.usdToNgn },
      activity: { lessonsCompleted: lessons, diagnostics: tests, retests, mocks, tutorChats: chats, checks },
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
    };
  }

  async adjustCredits(studentId: string, input: z.infer<typeof adjustSchema>) {
    await this.student(studentId);
    const note = `Admin: ${input.note}`;
    const balance =
      input.amount > 0
        ? await this.credits.grant(studentId, 'admin_adjust', input.amount, { note })
        : await this.credits.spend(studentId, 'admin_adjust', -input.amount, note);
    return { balance };
  }

  async resetPassword(studentId: string, input: z.infer<typeof passwordSchema>) {
    await this.student(studentId);
    await this.prisma.user.update({ where: { id: studentId }, data: { passwordHash: await bcrypt.hash(input.password, 10) } });
    return { ok: true };
  }

  async payments(input: z.infer<typeof listSchema>) {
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

  async saveSettings(input: PricingSettings) {
    await this.prisma.pricingSettings.upsert({ where: { id: 1 }, create: { id: 1, ...input }, update: input });
    PricingStore.invalidate();
    return this.pricingOverview();
  }

  async saveModelPrice(model: string, input: z.infer<typeof modelPriceSchema>) {
    if (!/^[a-z0-9][a-z0-9._-]{1,80}$/i.test(model)) throw badRequest('Model id looks wrong.', 'bad_model');
    const data = { label: input.label, inputUsdPerM: input.inputUsdPerM, outputUsdPerM: input.outputUsdPerM, note: input.note ?? null };
    await this.prisma.modelPrice.upsert({ where: { model }, create: { model, ...data }, update: data });
    PricingStore.invalidate();
    return this.pricingOverview();
  }

  async deleteModelPrice(model: string) {
    if (model === config.GEMINI_MODEL) throw badRequest('This is the model in use. Change GEMINI_MODEL before removing its price.', 'model_in_use');
    await this.prisma.modelPrice.deleteMany({ where: { model } });
    PricingStore.invalidate();
    return this.pricingOverview();
  }
}
