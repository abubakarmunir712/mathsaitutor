import type { Question } from '../generated/prisma/client.js';

/** What the client may see of a question — never the answer. */
export function publicQuestion(q: Question & { topic?: { slug: string; title: string } }) {
  return {
    id: q.id,
    type: q.type,
    prompt: q.prompt,
    options: q.type === 'mcq' ? (q.options as string[]) : null,
    difficulty: q.difficulty,
    topic: q.topic ? { slug: q.topic.slug, title: q.topic.title } : undefined,
  };
}

export function shuffle<T>(items: T[]): T[] {
  const a = [...items];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

export interface TopicResult {
  topicId: string;
  slug: string;
  title: string;
  correct: number;
  total: number;
  accuracy: number;
  status: 'weak' | 'developing' | 'strong';
}
