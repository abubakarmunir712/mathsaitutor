import { HttpStatus, Injectable } from '@nestjs/common';
import { z } from 'zod';
import { config } from '../config.js';
import { AppError, notFound } from '../common/errors.js';
import { isCorrect } from '../common/marking.js';
import { MasteryService } from '../mastery/mastery.service.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { nextClass } from '../users/classes.js';
import { publicQuestion, shuffle, type TopicResult } from '../questions/questions.js';

export const answerSchema = z.object({
  questionId: z.uuid(),
  answer: z.string().trim().max(200),
});

const MOVE_UP_FROM = 0.8;

export function statusForAccuracy(accuracy: number): TopicResult['status'] {
  if (accuracy < config.WEAK_BELOW) return 'weak';
  if (accuracy < config.STRONG_FROM) return 'developing';
  return 'strong';
}

@Injectable()
export class DiagnosticsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly mastery: MasteryService,
  ) {}

  /** Resume the unfinished test if there is one; otherwise build a fresh question mix. */
  async start(userId: string) {
    const open = await this.prisma.diagnosticAttempt.findFirst({ where: { userId, status: 'in_progress' }, orderBy: { startedAt: 'desc' } });
    if (open) return { id: open.id, resumed: true };

    // The test covers the student's own class. SS2 keeps its hand-picked mix, which includes basics.
    const profile = await this.prisma.studentProfile.findUnique({ where: { userId }, select: { classLevel: true } });
    const classLevel = profile?.classLevel ?? 'SS2';
    const topics = await this.prisma.topic.findMany({
      where: { OR: [{ classLevel }, ...(classLevel === 'SS2' ? [{ diagnostic: true }] : [])] },
      orderBy: { orderIndex: 'asc' },
      select: { id: true, questions: { where: { difficulty: { lte: 2 } }, select: { id: true } } },
    });
    const seen = new Set(
      (await this.prisma.attemptAnswer.findMany({ where: { userId, context: 'diagnostic' }, select: { questionId: true } })).map((a) => a.questionId),
    );
    // Per topic: unseen questions first (so a retake gets a new mix), then seen ones.
    const pools = topics
      .filter((t) => t.questions.length > 0)
      .map((t) => {
        const ids = shuffle(t.questions.map((q) => q.id));
        return [...ids.filter((id) => !seen.has(id)), ...ids.filter((id) => seen.has(id))];
      });
    if (!pools.length) throw new AppError(HttpStatus.SERVICE_UNAVAILABLE, 'no_questions', 'The question bank is not ready yet. Please try again later.');

    // Round-robin across topics (in curriculum order) until we have enough questions.
    const picked: string[][] = pools.map(() => []);
    let count = 0;
    for (let round = 0; count < config.DIAGNOSTIC_QUESTIONS; round++) {
      let added = false;
      for (let i = 0; i < pools.length && count < config.DIAGNOSTIC_QUESTIONS; i++) {
        if (pools[i][round]) {
          picked[i].push(pools[i][round]);
          count++;
          added = true;
        }
      }
      if (!added) break;
    }
    const attempt = await this.prisma.diagnosticAttempt.create({ data: { userId, questionIds: picked.flat() } });
    return { id: attempt.id, resumed: false };
  }

  private async attempt(userId: string, id: string) {
    const attempt = await this.prisma.diagnosticAttempt.findFirst({ where: { id, userId } });
    if (!attempt) throw notFound('Test');
    return attempt;
  }

  async get(userId: string, id: string) {
    const attempt = await this.attempt(userId, id);
    const [questions, answers] = await Promise.all([
      this.prisma.question.findMany({ where: { id: { in: attempt.questionIds } }, include: { topic: { select: { slug: true, title: true } } } }),
      this.prisma.attemptAnswer.findMany({ where: { diagnosticAttemptId: id }, select: { questionId: true, answer: true } }),
    ]);
    const byId = new Map(questions.map((q) => [q.id, q]));
    return {
      id: attempt.id,
      status: attempt.status,
      startedAt: attempt.startedAt,
      questions: attempt.questionIds.filter((qid) => byId.has(qid)).map((qid) => publicQuestion(byId.get(qid)!)),
      answers: Object.fromEntries(answers.map((a) => [a.questionId, a.answer])),
    };
  }

  /** Save one answer (marked immediately, but the result is only revealed after submit). */
  async answer(userId: string, id: string, input: z.infer<typeof answerSchema>) {
    const attempt = await this.attempt(userId, id);
    if (attempt.status !== 'in_progress') throw new AppError(HttpStatus.CONFLICT, 'already_submitted', 'This test has already been submitted.');
    if (!attempt.questionIds.includes(input.questionId)) throw notFound('Question');
    const q = await this.prisma.question.findUniqueOrThrow({ where: { id: input.questionId } });
    const data = { answer: input.answer, isCorrect: isCorrect(q.type, input.answer, q.correctAnswer), createdAt: new Date() };
    await this.prisma.attemptAnswer.upsert({
      where: { diagnosticAttemptId_questionId: { diagnosticAttemptId: id, questionId: q.id } },
      create: { userId, questionId: q.id, topicId: q.topicId, context: 'diagnostic', diagnosticAttemptId: id, ...data },
      update: data,
    });
    return { ok: true };
  }

  async submit(userId: string, id: string) {
    const attempt = await this.attempt(userId, id);
    if (attempt.status === 'submitted') return this.result(userId, id);
    const questions = await this.prisma.question.findMany({ where: { id: { in: attempt.questionIds } }, include: { topic: true } });
    const answered = new Set(
      (await this.prisma.attemptAnswer.findMany({ where: { diagnosticAttemptId: id }, select: { questionId: true } })).map((a) => a.questionId),
    );
    // Skipped questions count as wrong.
    const skipped = questions.filter((q) => !answered.has(q.id));
    if (skipped.length) {
      await this.prisma.attemptAnswer.createMany({
        data: skipped.map((q) => ({ userId, questionId: q.id, topicId: q.topicId, context: 'diagnostic' as const, diagnosticAttemptId: id, answer: '', isCorrect: false })),
      });
    }
    const answers = await this.prisma.attemptAnswer.findMany({ where: { diagnosticAttemptId: id } });
    const results = new Map<string, TopicResult>();
    for (const q of questions) {
      const r = results.get(q.topicId) ?? { topicId: q.topicId, slug: q.topic.slug, title: q.topic.title, correct: 0, total: 0, accuracy: 0, status: 'weak' as const };
      r.total++;
      if (answers.find((a) => a.questionId === q.id)?.isCorrect) r.correct++;
      results.set(q.topicId, r);
    }
    const topicResults = [...results.values()].map((r) => ({ ...r, accuracy: r.correct / r.total, status: statusForAccuracy(r.correct / r.total) }));
    await this.prisma.diagnosticAttempt.update({ where: { id }, data: { status: 'submitted', submittedAt: new Date(), results: topicResults } });
    await this.mastery.recompute(userId, [...results.keys()]);
    return this.result(userId, id);
  }

  async result(userId: string, id: string) {
    const attempt = await this.attempt(userId, id);
    if (attempt.status !== 'submitted') throw new AppError(HttpStatus.CONFLICT, 'not_submitted', 'Finish the test to see your results.');
    const topicResults = (attempt.results ?? []) as unknown as TopicResult[];
    const [questions, answers] = await Promise.all([
      this.prisma.question.findMany({ where: { id: { in: attempt.questionIds } }, include: { topic: { select: { slug: true, title: true } } } }),
      this.prisma.attemptAnswer.findMany({ where: { diagnosticAttemptId: id } }),
    ]);
    const byId = new Map(questions.map((q) => [q.id, q]));
    const correct = answers.filter((a) => a.isCorrect).length;
    const total = attempt.questionIds.length;
    const profile = await this.prisma.studentProfile.findUnique({ where: { userId }, select: { classLevel: true } });
    const next = profile ? nextClass(profile.classLevel) : null;
    return {
      id,
      classLevel: profile?.classLevel ?? null,
      // A strong score on their own class is the cue to offer the next one.
      moveUp: next && total > 0 && correct / total >= MOVE_UP_FROM ? next : null,
      submittedAt: attempt.submittedAt,
      correct,
      total,
      topics: topicResults.sort((a, b) => a.accuracy - b.accuracy),
      review: attempt.questionIds
        .filter((qid) => byId.has(qid))
        .map((qid) => {
          const q = byId.get(qid)!;
          const a = answers.find((x) => x.questionId === qid);
          return { ...publicQuestion(q), yourAnswer: a?.answer ?? '', isCorrect: a?.isCorrect ?? false, correctAnswer: q.correctAnswer, explanation: q.explanation };
        }),
    };
  }

  async latest(userId: string) {
    const [open, last, count] = await Promise.all([
      this.prisma.diagnosticAttempt.findFirst({ where: { userId, status: 'in_progress' }, select: { id: true, questionIds: true, _count: { select: { answers: true } } } }),
      this.prisma.diagnosticAttempt.findFirst({ where: { userId, status: 'submitted' }, orderBy: { submittedAt: 'desc' }, select: { id: true, submittedAt: true } }),
      this.prisma.diagnosticAttempt.count({ where: { userId, status: 'submitted' } }),
    ]);
    return {
      inProgress: open ? { id: open.id, answered: open._count.answers, total: open.questionIds.length } : null,
      lastSubmitted: last,
      submittedCount: count,
    };
  }
}
