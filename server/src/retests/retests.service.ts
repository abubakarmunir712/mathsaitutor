import { HttpStatus, Injectable, Logger } from '@nestjs/common';
import { z } from 'zod';
import { AiService } from '../ai/ai.service.js';
import { config } from '../config.js';
import { AppError, notFound } from '../common/errors.js';
import { isCorrect } from '../common/marking.js';
import { LearningService } from '../learning/learning.service.js';
import { MasteryService } from '../mastery/mastery.service.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { generateQuestions } from '../questions/generate.js';
import { publicQuestion, shuffle } from '../questions/questions.js';
import { baseLevel } from '../practice/difficulty.js';

/** Share of warm-up / standard / challenge questions in a retest, by the student's current level. */
const RETEST_MIX: Record<number, [number, number, number]> = {
  1: [0.5, 0.34, 0.16],
  2: [0.17, 0.5, 0.33],
  3: [0.17, 0.33, 0.5],
};

export const startSchema = z.object({ topicSlug: z.string().min(1).max(80) });
export const submitSchema = z.object({ answers: z.record(z.string(), z.string().max(200)) });

@Injectable()
export class RetestsService {
  private readonly logger = new Logger('Retests');

  constructor(
    private readonly prisma: PrismaService,
    private readonly mastery: MasteryService,
    private readonly ai: AiService,
    private readonly learning: LearningService,
  ) {}

  async start(userId: string, topicSlug: string) {
    const topic = await this.prisma.topic.findUnique({ where: { slug: topicSlug } });
    if (!topic) throw notFound('Topic');
    const open = await this.prisma.retestAttempt.findFirst({ where: { userId, topicId: topic.id, status: 'in_progress' }, orderBy: { createdAt: 'desc' } });
    if (open) return { id: open.id, resumed: true };

    const n = config.RETEST_QUESTIONS;
    const seenIds = new Set(
      (await this.prisma.attemptAnswer.findMany({ where: { userId, topicId: topic.id }, select: { questionId: true } })).map((a) => a.questionId),
    );
    let unseen = (await this.prisma.question.findMany({ where: { topicId: topic.id }, select: { id: true, difficulty: true } })).filter((q) => !seenIds.has(q.id));

    // Only new questions: top up the bank with Gemini when the unseen pool runs low.
    if (unseen.length < n) {
      const added = await this.topUp(topic);
      unseen = [...unseen, ...added];
    }
    if (unseen.length < n) {
      // AI top-up failed: fall back to the questions seen longest ago so the student isn't blocked.
      const old = await this.prisma.attemptAnswer.findMany({
        where: { userId, topicId: topic.id },
        orderBy: { createdAt: 'asc' },
        select: { questionId: true, question: { select: { difficulty: true } } },
        distinct: ['questionId'],
      });
      unseen = [...unseen, ...old.map((a) => ({ id: a.questionId, difficulty: a.question.difficulty }))];
    }
    if (!unseen.length) throw new AppError(HttpStatus.SERVICE_UNAVAILABLE, 'no_questions', 'No questions are available for this topic yet. Please try again later.');

    // Difficulty mix follows the student's level: weaker students get more warm-up questions,
    // stronger ones more challenge questions. Easiest first.
    const scoreBefore = await this.mastery.scoreFor(userId, topic.id);
    const quota = RETEST_MIX[baseLevel(scoreBefore)].map((share) => Math.round(share * n));
    const byLevel = [1, 2, 3].map((d) => shuffle(unseen.filter((q) => q.difficulty === d)));
    const picked: typeof unseen = byLevel.flatMap((qs, i) => qs.splice(0, quota[i]));
    // Top up from whatever is left (closest to the student's level first) if a level ran short.
    const rest = byLevel.flat().sort((a, b) => Math.abs(a.difficulty - baseLevel(scoreBefore)) - Math.abs(b.difficulty - baseLevel(scoreBefore)));
    picked.push(...rest.slice(0, Math.max(0, n - picked.length)));
    picked.sort((a, b) => a.difficulty - b.difficulty);
    const attempt = await this.prisma.retestAttempt.create({
      data: { userId, topicId: topic.id, questionIds: picked.slice(0, n).map((q) => q.id), scoreBefore },
    });
    return { id: attempt.id, resumed: false };
  }

  /** Generate a small validated batch, cache it in the bank (source=ai) for everyone. */
  private async topUp(topic: { id: string; slug: string; title: string; classLevel: string; description: string; subtopics: string[] }) {
    try {
      const existing = await this.prisma.question.findMany({ where: { topicId: topic.id }, select: { prompt: true } });
      const qs = await generateQuestions(this.ai, topic, { count: 8, avoidPrompts: existing.map((q) => q.prompt), feature: 'retest_topup' });
      const created = await this.prisma.question.createManyAndReturn({
        data: qs.map((q) => ({
          topicId: topic.id,
          difficulty: q.difficulty,
          type: q.type,
          prompt: q.prompt,
          options: q.type === 'mcq' ? q.options : undefined,
          correctAnswer: q.correctAnswer,
          explanation: q.explanation,
          source: 'ai' as const,
        })),
        select: { id: true, difficulty: true },
      });
      this.logger.log(`Topped up ${topic.slug} with ${created.length} AI questions`);
      return created;
    } catch (e) {
      this.logger.warn(`Top-up failed for ${topic.slug}: ${e instanceof Error ? e.message : e}`);
      return [];
    }
  }

  private async attempt(userId: string, id: string) {
    const attempt = await this.prisma.retestAttempt.findFirst({ where: { id, userId }, include: { topic: { select: { id: true, slug: true, title: true } } } });
    if (!attempt) throw notFound('Retest');
    return attempt;
  }

  async get(userId: string, id: string) {
    const attempt = await this.attempt(userId, id);
    const questions = await this.prisma.question.findMany({ where: { id: { in: attempt.questionIds } } });
    const byId = new Map(questions.map((q) => [q.id, q]));
    return {
      id: attempt.id,
      status: attempt.status,
      topic: attempt.topic,
      questions: attempt.questionIds.filter((q) => byId.has(q)).map((q) => publicQuestion(byId.get(q)!)),
    };
  }

  async submit(userId: string, id: string, input: z.infer<typeof submitSchema>) {
    const attempt = await this.attempt(userId, id);
    if (attempt.status === 'submitted') return this.result(userId, id);
    const questions = await this.prisma.question.findMany({ where: { id: { in: attempt.questionIds } } });
    const marked = questions.map((q) => {
      const answer = (input.answers[q.id] ?? '').trim();
      return { userId, questionId: q.id, topicId: q.topicId, context: 'retest' as const, retestAttemptId: id, answer, isCorrect: isCorrect(q.type, answer, q.correctAnswer) };
    });
    const correct = marked.filter((m) => m.isCorrect).length;
    const percent = questions.length ? correct / questions.length : 0;
    await this.prisma.$transaction(async (tx) => {
      // Guard against double-submit races: only the first submit flips the status.
      const flipped = await tx.retestAttempt.updateMany({ where: { id, status: 'in_progress' }, data: { status: 'submitted', submittedAt: new Date(), percent, passed: percent >= config.RETEST_PASS_MARK } });
      if (flipped.count === 0) return;
      await tx.attemptAnswer.createMany({ data: marked });
    });
    await this.mastery.recompute(userId, [attempt.topicId]);
    await this.prisma.retestAttempt.update({ where: { id }, data: { scoreAfter: await this.mastery.scoreFor(userId, attempt.topicId) } });
    return this.result(userId, id);
  }

  async result(userId: string, id: string) {
    const attempt = await this.attempt(userId, id);
    if (attempt.status !== 'submitted') throw new AppError(HttpStatus.CONFLICT, 'not_submitted', 'Finish the retest to see your result.');
    const [questions, answers, mastery, path] = await Promise.all([
      this.prisma.question.findMany({ where: { id: { in: attempt.questionIds } } }),
      this.prisma.attemptAnswer.findMany({ where: { retestAttemptId: id } }),
      this.prisma.topicMastery.findUnique({ where: { userId_topicId: { userId, topicId: attempt.topicId } } }),
      this.learning.path(userId),
    ]);
    const byId = new Map(questions.map((q) => [q.id, q]));
    const next = path.items.find((i) => i.slug !== attempt.topic.slug) ?? null;
    return {
      id,
      topic: attempt.topic,
      correct: answers.filter((a) => a.isCorrect).length,
      total: attempt.questionIds.length,
      percent: attempt.percent ?? 0,
      passed: attempt.passed ?? false,
      passMark: config.RETEST_PASS_MARK,
      scoreBefore: attempt.scoreBefore,
      scoreAfter: attempt.scoreAfter,
      status: mastery?.status ?? 'untested',
      next: next ? { slug: next.slug, title: next.topic.title, reason: next.reason, lesson: next.lesson, nextAction: next.nextAction } : null,
      review: attempt.questionIds
        .filter((q) => byId.has(q))
        .map((qid) => {
          const q = byId.get(qid)!;
          const a = answers.find((x) => x.questionId === qid);
          return { ...publicQuestion(q), yourAnswer: a?.answer ?? '', isCorrect: a?.isCorrect ?? false, correctAnswer: q.correctAnswer, explanation: q.explanation };
        }),
    };
  }
}
