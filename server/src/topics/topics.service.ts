import { Injectable } from '@nestjs/common';
import { notFound } from '../common/errors.js';
import { PrismaService } from '../prisma/prisma.service.js';

@Injectable()
export class TopicsService {
  constructor(private readonly prisma: PrismaService) {}

  async list(userId: string) {
    const topics = await this.prisma.topic.findMany({
      orderBy: { orderIndex: 'asc' },
      select: {
        id: true,
        slug: true,
        title: true,
        description: true,
        classLevel: true,
        strand: true,
        diagnostic: true,
        lessons: { select: { id: true }, take: 1 },
        mastery: { where: { userId }, select: { score: true, status: true, attempts: true } },
        prerequisites: { select: { prerequisite: { select: { slug: true } } } },
      },
    });
    return topics.map(({ lessons, mastery, prerequisites, ...t }) => ({
      ...t,
      lessonId: lessons[0]?.id ?? null,
      mastery: mastery[0] ?? { score: 0, status: 'untested', attempts: 0 },
      prerequisites: prerequisites.map((p) => p.prerequisite.slug),
    }));
  }

  async get(userId: string, slug: string) {
    const topic = await this.prisma.topic.findUnique({
      where: { slug },
      include: {
        lessons: { select: { id: true, title: true, progress: { where: { userId }, select: { completedAt: true } } }, take: 1 },
        mastery: { where: { userId } },
        prerequisites: { include: { prerequisite: { include: { mastery: { where: { userId } } } } } },
        dependents: { include: { topic: { select: { slug: true, title: true } } } },
        retests: { where: { userId, status: 'submitted' }, orderBy: { submittedAt: 'desc' }, take: 5 },
        _count: { select: { questions: true } },
      },
    });
    if (!topic) throw notFound('Topic');
    const lesson = topic.lessons[0];
    return {
      id: topic.id,
      slug: topic.slug,
      title: topic.title,
      description: topic.description,
      classLevel: topic.classLevel,
      strand: topic.strand,
      subtopics: topic.subtopics,
      questionCount: topic._count.questions,
      lesson: lesson ? { id: lesson.id, title: lesson.title, completed: lesson.progress.length > 0 } : null,
      mastery: topic.mastery[0] ?? { score: 0, status: 'untested', attempts: 0, correct: 0 },
      prerequisites: topic.prerequisites.map(({ prerequisite: p }) => ({
        slug: p.slug,
        title: p.title,
        status: p.mastery[0]?.status ?? 'untested',
      })),
      usedIn: topic.dependents.map((d) => d.topic),
      recentRetests: topic.retests.map((r) => ({ id: r.id, percent: r.percent, passed: r.passed, submittedAt: r.submittedAt })),
    };
  }
}
