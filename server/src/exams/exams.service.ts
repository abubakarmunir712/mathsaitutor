import { HttpStatus, Injectable } from '@nestjs/common';
import { z } from 'zod';
import { AppError, notFound } from '../common/errors.js';
import { EXAM_INFO, EXAMS, type Exam } from '../common/exams.js';
import { isCorrect } from '../common/marking.js';
import { statusForAccuracy } from '../diagnostics/diagnostics.service.js';
import { MasteryService } from '../mastery/mastery.service.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { publicQuestion, shuffle, type TopicResult } from '../questions/questions.js';

export const examParam = z.enum(EXAMS, { error: 'Unknown exam' });
const answers = z.record(z.string(), z.string().max(200));
export const draftSchema = z.object({ answers });
export const submitSchema = z.object({ answers: answers.default({}) });

/** Order of sections on the paper (JAMB groups questions this way). */
const STRAND_ORDER = ['Number and numeration', 'Commercial arithmetic', 'Algebraic processes', 'Geometry and mensuration', 'Calculus', 'Statistics', 'Statistics and probability'];
/** Answers that arrive this long after time is up are still accepted (slow networks); later ones aren't. */
const GRACE_MS = 30_000;

type Results = { topics: TopicResult[]; strands: { strand: string; correct: number; total: number }[] };

@Injectable()
export class ExamsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly mastery: MasteryService,
  ) {}

  /** The exam hub: readiness by topic, focus topics, the running mock and past scores. */
  async overview(userId: string, exam: Exam) {
    const [topics, open, history] = await Promise.all([
      this.prisma.topic.findMany({
        where: { exams: { has: exam } },
        orderBy: { orderIndex: 'asc' },
        select: { slug: true, title: true, strand: true, classLevel: true, mastery: { where: { userId }, select: { score: true, status: true, attempts: true } } },
      }),
      this.openMock(userId, exam),
      this.prisma.mockExam.findMany({
        where: { userId, exam, status: 'submitted' },
        orderBy: { submittedAt: 'desc' },
        take: 10,
        select: { id: true, correct: true, questionIds: true, submittedAt: true },
      }),
    ]);
    const rows = topics.map((t) => ({
      slug: t.slug,
      title: t.title,
      strand: t.strand,
      classLevel: t.classLevel,
      score: t.mastery[0]?.attempts ? t.mastery[0].score : null,
      status: t.mastery[0]?.status ?? 'untested',
    }));
    const tested = rows.filter((r) => r.score !== null);
    const strands = sortStrands([...new Set(rows.map((r) => r.strand))]).map((strand) => ({ strand, topics: rows.filter((r) => r.strand === strand) }));
    // Focus on the weakest tested topics; if nothing is weak yet, the untested ones.
    const weak = tested.filter((r) => r.status !== 'strong').sort((a, b) => a.score! - b.score!);
    const focus = (weak.length ? weak : rows.filter((r) => r.score === null)).slice(0, 3);
    return {
      exam,
      ...EXAM_INFO[exam],
      readiness: tested.length ? Math.round((100 * tested.reduce((s, r) => s + r.score!, 0)) / tested.length) : null,
      coverage: { tested: tested.length, total: rows.length },
      strands,
      focus,
      openMockId: open?.id ?? null,
      history: history.map((h) => ({ id: h.id, correct: h.correct ?? 0, total: h.questionIds.length, submittedAt: h.submittedAt })),
    };
  }

  /** Start a timed mock, or resume the one still running. */
  async start(userId: string, exam: Exam) {
    const open = await this.openMock(userId, exam);
    if (open) return { id: open.id, resumed: true };
    const info = EXAM_INFO[exam];
    const topics = await this.prisma.topic.findMany({
      where: { exams: { has: exam } },
      select: { id: true, strand: true, orderIndex: true, questions: { where: { type: 'mcq' }, select: { id: true, exams: true } } },
    });
    const seen = new Set((await this.prisma.attemptAnswer.findMany({ where: { userId }, select: { questionId: true } })).map((a) => a.questionId));
    // Per topic: unseen exam-style questions, then unseen class questions, then anything seen before.
    const rank = (q: { id: string; exams: string[] }) => (seen.has(q.id) ? 2 : q.exams.includes(exam) ? 0 : 1);
    const pools = shuffle(topics)
      .map((t) => ({ topic: t, ids: shuffle(t.questions).sort((a, b) => rank(a) - rank(b)).map((q) => q.id) }))
      .filter((p) => p.ids.length);
    if (!pools.length) throw new AppError(HttpStatus.SERVICE_UNAVAILABLE, 'no_questions', 'Mock exams are not ready yet. Please try again later.');
    // Round-robin over topics so the whole syllabus is covered.
    const picked: { id: string; topic: (typeof topics)[number] }[] = [];
    for (let round = 0; picked.length < info.mockQuestions; round++) {
      const before = picked.length;
      for (const p of pools) if (p.ids[round] && picked.length < info.mockQuestions) picked.push({ id: p.ids[round], topic: p.topic });
      if (picked.length === before) break;
    }
    // Present them grouped by section, like the real paper.
    picked.sort((a, b) => strandIndex(a.topic.strand) - strandIndex(b.topic.strand) || a.topic.orderIndex - b.topic.orderIndex);
    const mock = await this.prisma.mockExam.create({
      data: { userId, exam, questionIds: picked.map((p) => p.id), endsAt: new Date(Date.now() + info.mockMinutes * 60_000) },
    });
    return { id: mock.id, resumed: false };
  }

  async get(userId: string, id: string) {
    let mock = await this.mock(userId, id);
    if (mock.status === 'in_progress' && expired(mock.endsAt)) mock = (await this.finish(mock, {})) ?? mock;
    const questions = await this.prisma.question.findMany({ where: { id: { in: mock.questionIds } } });
    const byId = new Map(questions.map((q) => [q.id, q]));
    return {
      id: mock.id,
      exam: mock.exam,
      name: EXAM_INFO[mock.exam as Exam]?.fullName ?? mock.exam,
      status: mock.status,
      endsAt: mock.endsAt,
      serverNow: new Date(),
      draft: mock.draft as Record<string, string>,
      questions: mock.questionIds.filter((q) => byId.has(q)).map((q) => publicQuestion(byId.get(q)!)),
    };
  }

  async saveDraft(userId: string, id: string, input: z.infer<typeof draftSchema>) {
    const mock = await this.mock(userId, id);
    if (mock.status !== 'in_progress' || expired(mock.endsAt)) throw new AppError(HttpStatus.CONFLICT, 'time_up', 'Time is up for this exam.');
    await this.prisma.mockExam.update({ where: { id }, data: { draft: clean(input.answers, mock.questionIds) } });
    return { saved: true };
  }

  async submit(userId: string, id: string, input: z.infer<typeof submitSchema>) {
    const mock = await this.mock(userId, id);
    if (mock.status === 'in_progress') {
      // After the deadline only the answers saved in time count.
      await this.finish(mock, expired(mock.endsAt) ? {} : input.answers);
    }
    return this.result(userId, id);
  }

  async result(userId: string, id: string) {
    let mock = await this.mock(userId, id);
    if (mock.status === 'in_progress' && expired(mock.endsAt)) mock = (await this.finish(mock, {})) ?? mock;
    if (mock.status !== 'submitted') throw new AppError(HttpStatus.CONFLICT, 'not_submitted', 'Finish the exam to see your result.');
    const [questions, given] = await Promise.all([
      this.prisma.question.findMany({ where: { id: { in: mock.questionIds } }, include: { topic: { select: { slug: true, title: true } } } }),
      this.prisma.attemptAnswer.findMany({ where: { mockExamId: id } }),
    ]);
    const byId = new Map(questions.map((q) => [q.id, q]));
    const results = mock.results as unknown as Results;
    const total = mock.questionIds.length;
    const correct = mock.correct ?? 0;
    return {
      id,
      exam: mock.exam,
      name: EXAM_INFO[mock.exam as Exam]?.fullName ?? mock.exam,
      correct,
      total,
      score: total ? Math.round((100 * correct) / total) : 0,
      timeTakenSec: Math.round(((mock.submittedAt ?? mock.endsAt).getTime() - mock.startedAt.getTime()) / 1000),
      topics: results.topics,
      strands: results.strands,
      review: mock.questionIds
        .filter((q) => byId.has(q))
        .map((qid) => {
          const q = byId.get(qid)!;
          const a = given.find((x) => x.questionId === qid);
          return { ...publicQuestion(q), yourAnswer: a?.answer ?? '', isCorrect: a?.isCorrect ?? false, correctAnswer: q.correctAnswer, explanation: q.explanation };
        }),
    };
  }

  /** Mark and close a mock; returns null if another request closed it first. */
  private async finish(mock: { id: string; userId: string; questionIds: string[]; draft: unknown }, submitted: Record<string, string>) {
    const answersById = { ...(mock.draft as Record<string, string>), ...clean(submitted, mock.questionIds) };
    const questions = await this.prisma.question.findMany({ where: { id: { in: mock.questionIds } }, include: { topic: { select: { slug: true, title: true, strand: true } } } });
    // Unanswered questions count as wrong, as in the real exam.
    const marked = questions.map((q) => {
      const answer = (answersById[q.id] ?? '').trim();
      return { q, answer, isCorrect: answer !== '' && isCorrect(q.type, answer, q.correctAnswer) };
    });
    const topicMap = new Map<string, TopicResult>();
    const strandMap = new Map<string, { strand: string; correct: number; total: number }>();
    for (const m of marked) {
      const t = topicMap.get(m.q.topicId) ?? { topicId: m.q.topicId, slug: m.q.topic.slug, title: m.q.topic.title, correct: 0, total: 0, accuracy: 0, status: 'weak' as const };
      t.total++;
      if (m.isCorrect) t.correct++;
      topicMap.set(m.q.topicId, t);
      const s = strandMap.get(m.q.topic.strand) ?? { strand: m.q.topic.strand, correct: 0, total: 0 };
      s.total++;
      if (m.isCorrect) s.correct++;
      strandMap.set(m.q.topic.strand, s);
    }
    const topics = [...topicMap.values()].map((t) => ({ ...t, accuracy: t.correct / t.total, status: statusForAccuracy(t.correct / t.total) })).sort((a, b) => a.accuracy - b.accuracy);
    const strands = [...strandMap.values()].sort((a, b) => strandIndex(a.strand) - strandIndex(b.strand));
    const done = await this.prisma.$transaction(async (tx) => {
      // Only the first request to close the exam marks it.
      const flipped = await tx.mockExam.updateMany({
        where: { id: mock.id, status: 'in_progress' },
        data: { status: 'submitted', submittedAt: new Date(), correct: marked.filter((m) => m.isCorrect).length, results: { topics, strands }, draft: answersById },
      });
      if (flipped.count === 0) return false;
      await tx.attemptAnswer.createMany({
        data: marked.map((m) => ({ userId: mock.userId, questionId: m.q.id, topicId: m.q.topicId, context: 'mock' as const, mockExamId: mock.id, answer: m.answer, isCorrect: m.isCorrect })),
      });
      return true;
    });
    if (!done) return null;
    await this.mastery.recompute(mock.userId, [...topicMap.keys()]);
    return this.prisma.mockExam.findUniqueOrThrow({ where: { id: mock.id } });
  }

  private async openMock(userId: string, exam: string) {
    const open = await this.prisma.mockExam.findFirst({ where: { userId, exam, status: 'in_progress' }, orderBy: { startedAt: 'desc' } });
    if (open && expired(open.endsAt)) {
      await this.finish(open, {});
      return null;
    }
    return open;
  }

  private async mock(userId: string, id: string) {
    const mock = await this.prisma.mockExam.findFirst({ where: { id, userId } });
    if (!mock) throw notFound('Exam');
    return mock;
  }
}

const expired = (endsAt: Date) => Date.now() > endsAt.getTime() + GRACE_MS;
const strandIndex = (s: string) => (STRAND_ORDER.indexOf(s) + 1 || STRAND_ORDER.length + 1);
const sortStrands = (s: string[]) => [...s].sort((a, b) => strandIndex(a) - strandIndex(b));

/** Keep only answers to this exam's questions. */
function clean(answers: Record<string, string>, questionIds: string[]) {
  const ids = new Set(questionIds);
  return Object.fromEntries(Object.entries(answers).filter(([k, v]) => ids.has(k) && v.trim()));
}
