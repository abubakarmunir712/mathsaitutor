import { Injectable } from '@nestjs/common';
import { z } from 'zod';
import { badRequest, notFound } from '../common/errors.js';
import { isCorrect } from '../common/marking.js';
import { MasteryService } from '../mastery/mastery.service.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { publicQuestion, shuffle } from '../questions/questions.js';
import { EXAMS } from '../common/exams.js';
import { LEVEL_NAMES, nextLevel } from './difficulty.js';

const exam = z.enum(EXAMS).optional();
export const nextSchema = z
  .object({ topic: z.string().max(80).optional(), exam })
  .refine((v) => v.topic || v.exam, 'Choose a topic or an exam');
export const answerSchema = z.object({ questionId: z.uuid(), answer: z.string().trim().max(200), exam });

/** Recent practice answers used for the level (last two) and the streak. */
const RECENT = 10;

@Injectable()
export class PracticeService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly mastery: MasteryService,
  ) {}

  /** The next question for a topic, or (exam mode without a topic) for the student's weakest exam topic. */
  async next(userId: string, input: z.infer<typeof nextSchema>) {
    const topic = input.topic ? await this.prisma.topic.findUnique({ where: { slug: input.topic } }) : await this.weakestExamTopic(userId, input.exam!);
    if (!topic) throw notFound('Topic');
    const [score, recent, seen] = await Promise.all([
      this.mastery.scoreFor(userId, topic.id),
      this.recent(userId, topic.id),
      this.prisma.attemptAnswer.findMany({ where: { userId, topicId: topic.id }, select: { questionId: true, createdAt: true }, orderBy: { createdAt: 'desc' } }),
    ]);
    const { level, change } = nextLevel(score, recent);

    // Exam practice prefers questions written in that exam's style, falling back to the class bank.
    let pool = await this.prisma.question.findMany({ where: { topicId: topic.id, ...(input.exam ? { exams: { has: input.exam } } : {}) } });
    if (input.exam && pool.length < 5) pool = await this.prisma.question.findMany({ where: { topicId: topic.id } });
    if (!pool.length) throw badRequest('No practice questions for this topic yet.', 'no_questions');

    const lastSeen = new Map<string, number>();
    for (const a of seen) if (!lastSeen.has(a.questionId)) lastSeen.set(a.questionId, a.createdAt.getTime());
    // Unseen first, then closest to the target level, then the one seen longest ago.
    const ranked = shuffle(pool).sort(
      (a, b) =>
        Number(lastSeen.has(a.id)) - Number(lastSeen.has(b.id)) ||
        Math.abs(a.difficulty - level) - Math.abs(b.difficulty - level) ||
        (lastSeen.get(a.id) ?? 0) - (lastSeen.get(b.id) ?? 0),
    );
    const q = ranked[0];

    return {
      topic: { slug: topic.slug, title: topic.title },
      question: publicQuestion(q),
      level,
      levelName: LEVEL_NAMES[level],
      change,
      streak: streak(recent),
      mastery: score,
    };
  }

  async answer(userId: string, input: z.infer<typeof answerSchema>) {
    const q = await this.prisma.question.findUnique({ where: { id: input.questionId }, include: { topic: { select: { slug: true, title: true } } } });
    if (!q) throw notFound('Question');
    const correct = isCorrect(q.type, input.answer, q.correctAnswer);
    await this.prisma.attemptAnswer.create({ data: { userId, questionId: q.id, topicId: q.topicId, context: 'practice', answer: input.answer, isCorrect: correct } });
    await this.mastery.recompute(userId, [q.topicId]);
    const [score, recent] = await Promise.all([this.mastery.scoreFor(userId, q.topicId), this.recent(userId, q.topicId)]);
    const next = nextLevel(score, recent);
    return {
      isCorrect: correct,
      correctAnswer: q.correctAnswer,
      explanation: q.explanation,
      level: next.level,
      levelName: LEVEL_NAMES[next.level],
      change: next.change,
      streak: streak(recent),
      mastery: score,
    };
  }

  private async recent(userId: string, topicId: string) {
    const rows = await this.prisma.attemptAnswer.findMany({
      where: { userId, topicId, context: 'practice' },
      orderBy: { createdAt: 'desc' },
      take: RECENT,
      select: { isCorrect: true, question: { select: { difficulty: true } } },
    });
    return rows.reverse().map((r) => ({ correct: r.isCorrect, difficulty: r.question.difficulty }));
  }

  /** Personalised exam practice: one of the three weakest topics on the syllabus (untested counts as half-known). */
  private async weakestExamTopic(userId: string, examName: string) {
    const topics = await this.prisma.topic.findMany({
      where: { exams: { has: examName } },
      include: { mastery: { where: { userId }, select: { score: true, attempts: true } } },
    });
    const need = (t: (typeof topics)[number]) => (t.mastery[0]?.attempts ? 1 - t.mastery[0].score : 0.5);
    const weakest = shuffle(topics).sort((a, b) => need(b) - need(a)).slice(0, 3);
    return weakest[Math.floor(Math.random() * weakest.length)] ?? null;
  }
}

function streak(recent: { correct: boolean }[]) {
  let n = 0;
  for (let i = recent.length - 1; i >= 0 && recent[i].correct; i--) n++;
  return n;
}
