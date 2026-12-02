import { Injectable } from '@nestjs/common';
import { config } from '../config.js';
import { notFound } from '../common/errors.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { buildLearningPath } from './path.js';

@Injectable()
export class LearningService {
  constructor(private readonly prisma: PrismaService) {}

  async path(userId: string) {
    const topics = await this.prisma.topic.findMany({
      select: {
        id: true,
        slug: true,
        title: true,
        classLevel: true,
        orderIndex: true,
        prerequisites: { select: { prerequisite: { select: { slug: true } } } },
        mastery: { where: { userId }, select: { status: true, attempts: true, correct: true, score: true } },
        lessons: { select: { id: true, title: true, progress: { where: { userId }, select: { completedAt: true } } }, take: 1 },
      },
    });
    const items = buildLearningPath(
      topics.map((t) => ({
        id: t.id,
        slug: t.slug,
        title: t.title,
        orderIndex: t.orderIndex,
        prerequisites: t.prerequisites.map((p) => p.prerequisite.slug),
        mastery: t.mastery[0] ?? { status: 'untested', attempts: 0, correct: 0, score: 0 },
      })),
      config.MIN_ATTEMPTS,
    );
    const bySlug = new Map(topics.map((t) => [t.slug, t]));
    const tested = topics.some((t) => (t.mastery[0]?.attempts ?? 0) > 0);
    return {
      tested,
      items: items.map((item) => {
        const t = bySlug.get(item.slug)!;
        const lesson = t.lessons[0];
        const completed = !!lesson?.progress.length;
        return {
          ...item,
          topic: { slug: t.slug, title: t.title, classLevel: t.classLevel },
          status: t.mastery[0]?.status ?? 'untested',
          score: t.mastery[0]?.score ?? null,
          lesson: lesson ? { id: lesson.id, title: lesson.title, completed } : null,
          // What the student should do next for this topic.
          nextAction: item.kind === 'check' ? 'retest' : completed || !lesson ? 'retest' : 'lesson',
        };
      }),
    };
  }

  async lesson(userId: string, id: string) {
    const lesson = await this.prisma.lesson.findUnique({
      where: { id },
      include: {
        topic: { select: { slug: true, title: true, classLevel: true, mastery: { where: { userId }, select: { status: true } } } },
        progress: { where: { userId }, select: { completedAt: true } },
      },
    });
    if (!lesson) throw notFound('Lesson');
    const { topic, progress, ...rest } = lesson;
    return {
      ...rest,
      topic: { slug: topic.slug, title: topic.title, classLevel: topic.classLevel, status: topic.mastery[0]?.status ?? 'untested' },
      completedAt: progress[0]?.completedAt ?? null,
    };
  }

  async complete(userId: string, id: string) {
    const lesson = await this.prisma.lesson.findUnique({ where: { id }, select: { id: true } });
    if (!lesson) throw notFound('Lesson');
    await this.prisma.lessonProgress.upsert({
      where: { userId_lessonId: { userId, lessonId: id } },
      create: { userId, lessonId: id },
      update: {},
    });
    return { ok: true };
  }
}
