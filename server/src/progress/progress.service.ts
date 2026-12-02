import { Injectable } from '@nestjs/common';
import { LearningService } from '../learning/learning.service.js';
import { PrismaService } from '../prisma/prisma.service.js';

@Injectable()
export class ProgressService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly learning: LearningService,
  ) {}

  async summary(userId: string) {
    const [user, diagnostics, retests, lessons, mastery, checks, chats, openDiagnostic, path] = await Promise.all([
      this.prisma.user.findUniqueOrThrow({ where: { id: userId }, select: { creditBalance: true } }),
      this.prisma.diagnosticAttempt.count({ where: { userId, status: 'submitted' } }),
      this.prisma.retestAttempt.count({ where: { userId, status: 'submitted' } }),
      this.prisma.lessonProgress.count({ where: { userId } }),
      this.prisma.topicMastery.findMany({
        where: { userId, attempts: { gt: 0 } },
        include: { topic: { select: { slug: true, title: true, classLevel: true } } },
        orderBy: { score: 'asc' },
      }),
      this.prisma.checkerSubmission.findMany({
        where: { userId },
        orderBy: { createdAt: 'desc' },
        take: 5,
        select: { id: true, questionText: true, readable: true, firstIncorrectStepIndex: true, createdAt: true },
      }),
      this.prisma.tutorConversation.findMany({ where: { userId }, orderBy: { updatedAt: 'desc' }, take: 5, select: { id: true, title: true, updatedAt: true } }),
      this.prisma.diagnosticAttempt.findFirst({ where: { userId, status: 'in_progress' }, select: { id: true } }),
      this.learning.path(userId),
    ]);
    const topics = mastery.map((m) => ({
      slug: m.topic.slug,
      title: m.topic.title,
      classLevel: m.topic.classLevel,
      status: m.status,
      score: m.score,
      correct: m.correct,
      attempts: m.attempts,
    }));
    const next = path.items[0];
    return {
      credits: user.creditBalance,
      testsTaken: diagnostics + retests,
      diagnosticsTaken: diagnostics,
      retestsTaken: retests,
      lessonsCompleted: lessons,
      diagnosticInProgress: openDiagnostic?.id ?? null,
      strengths: topics.filter((t) => t.status === 'strong').reverse(),
      developing: topics.filter((t) => t.status === 'developing'),
      weaknesses: topics.filter((t) => t.status === 'weak'),
      nextStep: next
        ? { slug: next.slug, title: next.topic.title, kind: next.kind, reason: next.reason, status: next.status, lesson: next.lesson, nextAction: next.nextAction }
        : null,
      recent: {
        checks: checks.map((c) => ({
          id: c.id,
          title: c.questionText,
          outcome: !c.readable ? 'unreadable' : c.firstIncorrectStepIndex === null ? 'correct' : 'mistake',
          createdAt: c.createdAt,
        })),
        tutor: chats.map((c) => ({ id: c.id, title: c.title, createdAt: c.updatedAt })),
      },
    };
  }

  /** Scores over time: every diagnostic and retest, oldest first. */
  async history(userId: string) {
    const [diagnostics, retests] = await Promise.all([
      this.prisma.diagnosticAttempt.findMany({
        where: { userId, status: 'submitted' },
        select: { id: true, submittedAt: true, questionIds: true, answers: { where: { isCorrect: true }, select: { id: true } } },
      }),
      this.prisma.retestAttempt.findMany({
        where: { userId, status: 'submitted' },
        select: { id: true, submittedAt: true, percent: true, scoreBefore: true, scoreAfter: true, topic: { select: { slug: true, title: true } } },
      }),
    ]);
    const points = [
      ...diagnostics.map((d) => ({
        id: d.id,
        kind: 'diagnostic' as const,
        date: d.submittedAt!,
        percent: d.questionIds.length ? d.answers.length / d.questionIds.length : 0,
        topic: null,
        scoreBefore: null,
        scoreAfter: null,
      })),
      ...retests.map((r) => ({
        id: r.id,
        kind: 'retest' as const,
        date: r.submittedAt!,
        percent: r.percent ?? 0,
        topic: r.topic,
        scoreBefore: r.scoreBefore,
        scoreAfter: r.scoreAfter,
      })),
    ];
    return points.sort((a, b) => a.date.getTime() - b.date.getTime());
  }
}
