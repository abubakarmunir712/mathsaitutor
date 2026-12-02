/**
 * Rule-based learning path (no ML). Pure function so it is easy to test.
 *
 * 1. Every weak topic is a candidate.
 * 2. Before a weak topic, walk its prerequisites: weak prerequisites go first
 *    (deepest first), and untested direct prerequisites of a weak topic are
 *    suggested as a quick check because they may be the root cause.
 * 3. Developing topics come after all weak ones.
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

export function buildLearningPath(topics: PathTopic[], minAttempts: number): PathItem[] {
  const bySlug = new Map(topics.map((t) => [t.slug, t]));
  const items = new Map<string, PathItem>();
  const order: string[] = [];
  const evidence = (t: PathTopic) => {
    const { correct, attempts } = t.mastery;
    const note = attempts < minAttempts ? ` (based on only ${plural(attempts, 'question')} — a retest will confirm)` : '';
    return `You got ${correct} of ${attempts} ${t.title.toLowerCase()} questions right${note}.`;
  };

  const add = (slug: string, item: Omit<PathItem, 'slug'>) => {
    const existing = items.get(slug);
    if (existing) {
      for (const n of item.neededFor) if (!existing.neededFor.includes(n)) existing.neededFor.push(n);
      return;
    }
    items.set(slug, { slug, ...item });
    order.push(slug);
  };

  const visiting = new Set<string>();
  /** Post-order walk: weak prerequisites are added before the topic that needs them. */
  const visitWeak = (t: PathTopic, neededFor?: PathTopic) => {
    if (items.has(t.slug) && !neededFor) return;
    if (visiting.has(t.slug)) return;
    visiting.add(t.slug);
    const prereqs = t.prerequisites.map((s) => bySlug.get(s)).filter((p): p is PathTopic => !!p);
    for (const p of prereqs.sort((a, b) => a.orderIndex - b.orderIndex)) {
      if (p.mastery.status === 'weak') visitWeak(p, t);
    }
    for (const p of prereqs) {
      if (p.mastery.status === 'untested') {
        add(p.slug, {
          kind: 'check',
          reason: `${t.title} builds on ${p.title}, which you haven't been tested on yet. A quick check could reveal the real problem.`,
          neededFor: [t.title],
        });
      }
    }
    visiting.delete(t.slug);
    const weakPrereqs = prereqs.filter((p) => p.mastery.status === 'weak');
    if (neededFor) {
      add(t.slug, {
        kind: 'foundation',
        reason: `${evidence(t)} ${t.title} is needed for ${neededFor.title}, so fix this first.`,
        neededFor: [neededFor.title],
      });
    } else {
      const also = weakPrereqs.length
        ? ` ${weakPrereqs.map((p) => p.title).join(' and ')} (needed for ${t.title}) ${weakPrereqs.length > 1 ? 'are' : 'is'} also weak, so start there.`
        : '';
      add(t.slug, { kind: 'weak', reason: `${evidence(t)}${also}`, neededFor: [] });
    }
  };

  // Most advanced weak topics drive the walk; their foundations get pulled in first.
  const weak = topics.filter((t) => t.mastery.status === 'weak').sort((a, b) => b.orderIndex - a.orderIndex);
  for (const t of weak) visitWeak(t);

  for (const t of topics.filter((x) => x.mastery.status === 'developing').sort((a, b) => a.orderIndex - b.orderIndex)) {
    add(t.slug, {
      kind: 'developing',
      reason: `You're getting there: ${t.mastery.correct} of ${t.mastery.attempts} right. A little more practice will make it strong.`,
      neededFor: [],
    });
  }

  // Weak/foundation items first (in dependency order), then checks, then developing.
  const rank: Record<PathKind, number> = { foundation: 0, weak: 0, check: 1, developing: 2 };
  return order
    .map((slug, i) => ({ item: items.get(slug)!, i }))
    .sort((a, b) => rank[a.item.kind] - rank[b.item.kind] || a.i - b.i)
    .map((x) => x.item);
}
