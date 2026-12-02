import { Injectable } from '@nestjs/common';
import type { MasteryStatus } from '../generated/prisma/client.js';
import { config } from '../config.js';
import { PrismaService } from '../prisma/prisma.service.js';

const HALF_LIFE_DAYS = 30;
/** Checker evidence is a single worked problem, so it counts a bit more than one quiz answer. */
const CHECKER_WEIGHT = 1.5;

export interface Evidence {
  correct: boolean;
  at: Date;
  weight?: number;
}

export function statusFor(score: number, attempts: number): MasteryStatus {
  if (attempts === 0) return 'untested';
  if (score < config.WEAK_BELOW) return 'weak';
  if (score < config.STRONG_FROM) return 'developing';
  return 'strong';
}

/** score = Σ(weight × correct) / Σ(weight); weights halve every 30 days so recent work counts more. */
export function weightedScore(evidence: Evidence[], now = new Date()) {
  let num = 0;
  let den = 0;
  for (const e of evidence) {
    const ageDays = Math.max(0, (now.getTime() - e.at.getTime()) / 86_400_000);
    const w = (e.weight ?? 1) * Math.pow(0.5, ageDays / HALF_LIFE_DAYS);
    num += w * (e.correct ? 1 : 0);
    den += w;
  }
  return den === 0 ? 0 : num / den;
}

@Injectable()
export class MasteryService {
  constructor(private readonly prisma: PrismaService) {}

  /** Recompute mastery for the given topics from all stored evidence. */
  async recompute(userId: string, topicIds: string[]) {
    const ids = [...new Set(topicIds)];
    if (!ids.length) return;
    const topics = await this.prisma.topic.findMany({ where: { id: { in: ids } }, select: { id: true, slug: true } });
    const slugs = topics.map((t) => t.slug);
    const [answers, checks] = await Promise.all([
      this.prisma.attemptAnswer.findMany({ where: { userId, topicId: { in: ids } }, select: { topicId: true, isCorrect: true, createdAt: true } }),
      this.prisma.checkerSubmission.findMany({
        where: { userId, readable: true, OR: [{ likelyTopicSlug: { in: slugs } }, { rootCauseTopicSlugs: { hasSome: slugs } }] },
        select: { likelyTopicSlug: true, rootCauseTopicSlugs: true, finalAnswerCorrect: true, firstIncorrectStepIndex: true, createdAt: true },
      }),
    ]);
    for (const topic of topics) {
      const evidence: Evidence[] = answers.filter((a) => a.topicId === topic.id).map((a) => ({ correct: a.isCorrect, at: a.createdAt }));
      for (const c of checks) {
        const fullyCorrect = c.finalAnswerCorrect === true && c.firstIncorrectStepIndex == null;
        if (c.likelyTopicSlug === topic.slug) evidence.push({ correct: fullyCorrect, at: c.createdAt, weight: CHECKER_WEIGHT });
        else if (c.rootCauseTopicSlugs.includes(topic.slug) && !fullyCorrect) evidence.push({ correct: false, at: c.createdAt, weight: CHECKER_WEIGHT });
      }
      const score = weightedScore(evidence);
      const data = {
        score,
        status: statusFor(score, evidence.length),
        attempts: evidence.length,
        correct: evidence.filter((e) => e.correct).length,
      };
      await this.prisma.topicMastery.upsert({
        where: { userId_topicId: { userId, topicId: topic.id } },
        create: { userId, topicId: topic.id, ...data },
        update: data,
      });
    }
  }

  async scoreFor(userId: string, topicId: string) {
    const m = await this.prisma.topicMastery.findUnique({ where: { userId_topicId: { userId, topicId } } });
    return m && m.attempts > 0 ? m.score : null;
  }
}
