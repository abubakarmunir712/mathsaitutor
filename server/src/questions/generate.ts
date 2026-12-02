import { ThinkingLevel } from '@google/genai';
import { z } from 'zod';
import type { AiFeature, AiService } from '../ai/ai.service.js';
import { isCorrect, normaliseText, parseNumber } from '../common/marking.js';

export interface TopicBrief {
  slug: string;
  title: string;
  classLevel: string;
  description: string;
  subtopics: string[];
}

const rawQuestion = z.object({
  difficulty: z.number().int().min(1).max(3),
  type: z.enum(['mcq', 'short_answer']),
  prompt: z.string().min(5),
  options: z.array(z.string()),
  correctAnswer: z.string().min(1),
  explanation: z.string().min(5),
});
const questionBatch = z.object({ questions: z.array(rawQuestion) });
export type GeneratedQuestion = z.infer<typeof rawQuestion>;

const CONTENT_RULES = `
- Audience: Nigerian secondary school students. Use simple English and Nigerian contexts where natural (naira ₦, Lagos, Abuja, market, okada, jollof, school), but keep the maths standard.
- Write maths in LaTeX inside $...$ (inline) or $$...$$ (display). Escape nothing else.
- Every question must have exactly ONE correct answer that you have checked carefully step by step.`;

export async function generateQuestions(
  ai: AiService,
  topic: TopicBrief,
  opts: { count: number; avoidPrompts?: string[]; feature?: AiFeature },
): Promise<GeneratedQuestion[]> {
  const avoid = opts.avoidPrompts?.length ? `\nDo NOT repeat or closely copy any of these existing questions:\n${opts.avoidPrompts.slice(-40).map((p) => `- ${p}`).join('\n')}` : '';
  const { questions } = await ai.json({
    feature: opts.feature ?? 'seed_questions',
    schema: questionBatch,
    system: `You write exam-style practice questions for the Nigerian ${topic.classLevel} mathematics curriculum (WAEC/NECO style).${CONTENT_RULES}
- type "mcq": exactly 4 distinct options; correctAnswer must be copied EXACTLY from one of the options; wrong options should reflect common student mistakes.
- type "short_answer": options must be []; correctAnswer must be a single number only (integer, decimal or simple fraction like 3/4) — no units, no words, no variables. Say in the prompt what form/rounding the answer should take.
- difficulty: 1 = basic recall/one step, 2 = standard, 3 = multi-step/challenging.
- explanation: a short step-by-step worked solution (2-5 short steps).
- Questions must be answerable without a diagram.`,
    contents: [
      {
        role: 'user',
        parts: [
          {
            text: `Topic: ${topic.title} (${topic.classLevel})\nDescription: ${topic.description}\nSubtopics: ${topic.subtopics.join('; ')}\n\nWrite ${opts.count} new questions spread across the subtopics. Mix: about 60% mcq and 40% short_answer; about 35% difficulty 1, 40% difficulty 2, 25% difficulty 3.${avoid}`,
          },
        ],
      },
    ],
    maxOutputTokens: 12000,
    temperature: 0.8,
    thinking: ThinkingLevel.LOW,
  });
  const seen = new Set((opts.avoidPrompts ?? []).map(normaliseText));
  const wellFormed = questions.filter((q) => {
    const key = normaliseText(q.prompt);
    if (seen.has(key)) return false;
    seen.add(key);
    if (q.type === 'mcq') {
      const opts = q.options.map(normaliseText);
      return q.options.length === 4 && new Set(opts).size === 4 && opts.includes(normaliseText(q.correctAnswer));
    }
    return q.options.length === 0 && parseNumber(q.correctAnswer) !== null;
  });
  return verifyQuestions(ai, topic, wellFormed, opts.feature ?? 'seed_questions');
}

const verification = z.object({ answers: z.array(z.object({ index: z.number().int(), answer: z.string() })) });

/** Independently re-solve each question; keep only those where both answers agree. */
async function verifyQuestions(ai: AiService, topic: TopicBrief, questions: GeneratedQuestion[], feature: AiFeature) {
  if (!questions.length) return [];
  const list = questions
    .map((q, i) => `${i}. [${q.type}] ${q.prompt}${q.type === 'mcq' ? `\nOptions: ${q.options.map((o) => `«${o}»`).join(' ')}` : ''}`)
    .join('\n\n');
  const { answers } = await ai.json({
    feature,
    schema: verification,
    system: `You are a careful mathematics examiner. Solve each question independently and carefully, checking your arithmetic. For mcq, answer with the exact text of the correct option (without the « » marks). For short_answer, answer with a single number only.`,
    contents: [{ role: 'user', parts: [{ text: `Topic: ${topic.title}\n\n${list}` }] }],
    maxOutputTokens: 16000,
    temperature: 0,
    thinking: ThinkingLevel.MEDIUM,
  });
  const byIndex = new Map(answers.map((a) => [a.index, a.answer]));
  return questions.filter((q, i) => {
    const a = byIndex.get(i);
    return a !== undefined && isCorrect(q.type, a.replace(/[«»]/g, ''), q.correctAnswer);
  });
}

const lessonSchema = z.object({
  title: z.string().min(3),
  contentMarkdown: z.string().min(200),
  workedExamples: z
    .array(z.object({ problem: z.string(), steps: z.array(z.string()).min(2), answer: z.string() }))
    .min(2)
    .max(4),
});
export type GeneratedLesson = z.infer<typeof lessonSchema>;

export function generateLesson(ai: AiService, topic: TopicBrief, prerequisites: string[]) {
  return ai.json({
    feature: 'seed_lesson',
    schema: lessonSchema,
    system: `You write short, friendly maths lessons for Nigerian secondary school students who are struggling with a topic.${CONTENT_RULES}
- contentMarkdown: Markdown, 400-800 words. Structure: a one-line "Why this matters" hook with a Nigerian everyday example; "## Key ideas" (bullets, one idea each); "## How to do it" (numbered steps); "## Common mistakes" (2-4 bullets, explain why each is wrong); "## Quick check" (2 short questions with answers in brackets).
- Never skip arithmetic. Keep sentences short. One idea per step.
- workedExamples: 2-3 examples of increasing difficulty; each step is one short line (may contain LaTeX); answer is the final answer.
- Do not include the worked examples inside contentMarkdown.`,
    contents: [
      {
        role: 'user',
        parts: [
          {
            text: `Write the lesson for: ${topic.title} (${topic.classLevel})\nDescription: ${topic.description}\nCover these subtopics: ${topic.subtopics.join('; ')}\nStudents should already know: ${prerequisites.join(', ') || 'basic arithmetic'}.`,
          },
        ],
      },
    ],
    maxOutputTokens: 8000,
    temperature: 0.5,
  });
}
