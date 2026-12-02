/**
 * Rule-based learning path (no ML). Pure function so it is easy to test.
 *
 * 1. Every weak topic is a candidate.
 * 2. Weak topics are ordered by a prerequisite-first walk in curriculum order,
 *    so the deepest weak foundation always comes before the topics that need it.
 *    A weak topic that another weak topic depends on is labelled a foundation.
 * 3. Untested direct prerequisites of a weak topic are suggested as quick checks,
 *    because they may be the hidden root cause.
 * 4. Developing topics come last.
 */
import type { MasteryStatus } from '../generated/prisma/client.js';

export interface PathTopic {
  id: string;
  slug: string;
  title: string;
  orderIndex: number;
  prerequisites: string[]; // slugs
  mastery: { status: MasteryStatus; attempts: number; correct: number; score: number };
}

export type PathKind = 'foundation' | 'weak' | 'check' | 'developing';

export interface PathItem {
  slug: string;
  kind: PathKind;
  reason: string;
  neededFor: string[];
}

const plural = (n: number, w: string) => `${n} ${w}${n === 1 ? '' : 's'}`;
const list = (xs: string[]) => (xs.length <= 1 ? xs.join('') : `${xs.slice(0, -1).join(', ')} and ${xs[xs.length - 1]}`);

export function buildLearningPath(topics: PathTopic[], minAttempts: number): PathItem[] {
  const bySlug = new Map(topics.map((t) => [t.slug, t]));
  const byOrder = (a: PathTopic, b: PathTopic) => a.orderIndex - b.orderIndex;
  const prereqsOf = (t: PathTopic) =>
    t.prerequisites
      .map((s) => bySlug.get(s))
      .filter((p): p is PathTopic => !!p)
      .sort(byOrder);
  const isWeak = (t: PathTopic) => t.mastery.status === 'weak';
  const evidence = (t: PathTopic) => {
    const { correct, attempts } = t.mastery;
    const note = attempts < minAttempts ? ` (based on only ${plural(attempts, 'question')} — a retest will confirm)` : '';
    return `You got ${correct} of ${attempts} questions on ${t.title} right${note}.`;
  };

  const weak = topics.filter(isWeak).sort(byOrder);
  // For each weak topic, the weak topics that directly depend on it.
  const weakDependents = new Map<string, PathTopic[]>();
  for (const t of weak) {
    for (const p of prereqsOf(t).filter(isWeak)) {
      weakDependents.set(p.slug, [...(weakDependents.get(p.slug) ?? []), t]);
    }
  }

  const items: PathItem[] = [];
  const done = new Set<string>();
  const visit = (t: PathTopic) => {
    if (done.has(t.slug)) return;
    done.add(t.slug);
    for (const p of prereqsOf(t).filter(isWeak)) visit(p);
    const dependents = (weakDependents.get(t.slug) ?? []).map((d) => d.title);
    const weakPrereqs = prereqsOf(t).filter(isWeak).map((p) => p.title);
    if (dependents.length) {
      items.push({
        slug: t.slug,
        kind: 'foundation',
        reason: `${evidence(t)} ${t.title} is needed for ${list(dependents)}, so fix this first.`,
        neededFor: dependents,
      });
    } else {
      const also = weakPrereqs.length
        ? ` ${list(weakPrereqs)} (needed for ${t.title}) ${weakPrereqs.length > 1 ? 'are' : 'is'} also weak, so start there.`
        : '';
      items.push({ slug: t.slug, kind: 'weak', reason: `${evidence(t)}${also}`, neededFor: [] });
    }
  };
  for (const t of weak) visit(t);

  for (const t of weak) {
    for (const p of prereqsOf(t)) {
      if (p.mastery.status !== 'untested') continue;
      const existing = items.find((i) => i.slug === p.slug);
      if (existing) {
        if (!existing.neededFor.includes(t.title)) existing.neededFor.push(t.title);
        continue;
      }
      items.push({
        slug: p.slug,
        kind: 'check',
        reason: `${t.title} builds on ${p.title}, which you haven't been tested on yet. A quick check could reveal the real problem.`,
        neededFor: [t.title],
      });
    }
  }

  for (const t of topics.filter((x) => x.mastery.status === 'developing').sort(byOrder)) {
    items.push({
      slug: t.slug,
      kind: 'developing',
      reason: `You're getting there: ${t.mastery.correct} of ${t.mastery.attempts} right on ${t.title}. A little more practice will make it strong.`,
      neededFor: [],
    });
  }
  return items;
}
