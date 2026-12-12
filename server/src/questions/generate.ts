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

const CLASS_STYLE = {
  intro: (level: string) => `You write exam-style practice questions for the Nigerian ${level} mathematics curriculum (WAEC/NECO style).`,
  mix: 'Mix: about 60% mcq and 40% short_answer; about 35% difficulty 1, 40% difficulty 2, 25% difficulty 3.',
};

/**
 * JAMB UTME is all four-option multiple choice. Questions are original: modelled on the
 * topics, style and difficulty of past UTME papers, never copied from them.
 */
const JAMB_STYLE = {
  intro: () => `You write ORIGINAL practice questions for the JAMB UTME Mathematics exam (Nigeria). Match the syllabus, style and difficulty of real UTME questions — short, direct stems that can be solved in about one minute without a calculator — but never copy or closely paraphrase a real past question.`,
  mix: 'ALL questions must be type "mcq". Difficulty mix: about 30% difficulty 1, 45% difficulty 2, 25% difficulty 3 (difficulty 3 = the hardest questions seen in UTME).',
};

export async function generateQuestions(
  ai: AiService,
  topic: TopicBrief,
  opts: { count: number; avoidPrompts?: string[]; feature?: AiFeature; exam?: 'jamb' },
): Promise<GeneratedQuestion[]> {
  const style = opts.exam === 'jamb' ? JAMB_STYLE : CLASS_STYLE;
  const avoid = opts.avoidPrompts?.length ? `\nDo NOT repeat or closely copy any of these existing questions:\n${opts.avoidPrompts.slice(-40).map((p) => `- ${p}`).join('\n')}` : '';
  const { questions } = await ai.json({
    feature: opts.feature ?? 'seed_questions',
    schema: questionBatch,
    system: `${style.intro(topic.classLevel)}${CONTENT_RULES}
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
            text: `Topic: ${topic.title} (${topic.classLevel})\nDescription: ${topic.description}\nSubtopics: ${topic.subtopics.join('; ')}\n\nWrite ${opts.count} new questions spread across the subtopics. ${style.mix}${avoid}`,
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
    if (opts.exam) return false;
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

const workedExample = z.object({ problem: z.string(), steps: z.array(z.string()).min(2), answer: z.string() });

/** Structured so the Markdown layout is assembled in code, never left to the model. */
const lessonDraftSchema = z.object({
  title: z.string().min(3),
  hook: z.string().min(20),
  keyIdeas: z.array(z.string()).min(2).max(7),
  howTo: z.array(z.string()).min(2).max(8),
  commonMistakes: z.array(z.object({ mistake: z.string(), why: z.string() })).min(2).max(4),
  quickCheck: z.array(z.object({ question: z.string(), answer: z.string() })).min(2).max(3),
  workedExamples: z.array(workedExample).min(2).max(3),
});

export interface GeneratedLesson {
  title: string;
  contentMarkdown: string;
  workedExamples: z.infer<typeof workedExample>[];
}

export function lessonMarkdown(d: z.infer<typeof lessonDraftSchema>) {
  return [
    `**Why this matters:** ${d.hook}`,
    '## Key ideas',
    d.keyIdeas.map((k) => `- ${k}`).join('\n'),
    '## How to do it',
    d.howTo.map((h, i) => `${i + 1}. ${h}`).join('\n'),
    '## Common mistakes',
    d.commonMistakes.map((m) => `- **${m.mistake}** — ${m.why}`).join('\n'),
    '## Quick check',
    d.quickCheck.map((q, i) => `${i + 1}. ${q.question} *(Answer: ${q.answer})*`).join('\n'),
  ].join('\n\n');
}

export async function generateLesson(ai: AiService, topic: TopicBrief, prerequisites: string[]): Promise<GeneratedLesson> {
  const draft = await ai.json({
    feature: 'seed_lesson',
    schema: lessonDraftSchema,
    system: `You write short, friendly maths lessons for Nigerian secondary school students who are struggling with a topic.${CONTENT_RULES}
- hook: 1-2 sentences on why this matters, with a Nigerian everyday example.
- keyIdeas: one idea per bullet, short.
- howTo: the method as numbered steps, one action per step. Never skip arithmetic.
- commonMistakes: 2-4 typical student mistakes and why each is wrong.
- quickCheck: 2 short questions with their answers.
- workedExamples: 2-3 examples of increasing difficulty; each step is one short line (may contain LaTeX in $...$); answer is the final answer.
- Plain text inside each field (inline Markdown like **bold** and $maths$ is fine; no headings or line breaks).`,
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
  return { title: draft.title, contentMarkdown: lessonMarkdown(draft), workedExamples: draft.workedExamples };
}
