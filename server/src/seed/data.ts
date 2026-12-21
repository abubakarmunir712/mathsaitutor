import { randomUUID } from 'node:crypto';
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { EXAMS, type Exam } from '../common/exams.js';
import type { ClassLevel, PrismaClient } from '../generated/prisma/client.js';
import type { GeneratedLesson, GeneratedQuestion, TopicBrief } from '../questions/generate.js';

export const SEED_DIR = import.meta.dirname;
export const LESSONS_DIR = join(SEED_DIR, 'lessons');
export const QUESTIONS_DIR = join(SEED_DIR, 'questions');
/** Exam-style questions live in seed/exam-questions/<exam>/<slug>.json. */
export const EXAM_QUESTIONS_DIR = join(SEED_DIR, 'exam-questions');

export interface TopicSeed extends TopicBrief {
  strand: string;
  prerequisites: string[];
  diagnostic: boolean;
  orderIndex: number;
  exams: Exam[];
}

export type StoredQuestion = GeneratedQuestion & { id: string };

export function loadTopics(): TopicSeed[] {
  return JSON.parse(readFileSync(join(SEED_DIR, 'topics.json'), 'utf8')).topics;
}

export const CREDIT_PACKAGES = [
  { code: 'small', name: 'Starter', credits: 50, priceKobo: 50_000, sortOrder: 1 },
  { code: 'medium', name: 'Standard', credits: 150, priceKobo: 120_000, sortOrder: 2 },
  { code: 'large', name: 'Exam Prep', credits: 400, priceKobo: 280_000, sortOrder: 3 },
];

export async function seedTopics(prisma: PrismaClient) {
  const topics = loadTopics();
  for (const t of topics) {
    const data = {
      title: t.title,
      description: t.description,
      classLevel: t.classLevel as ClassLevel,
      strand: t.strand,
      subtopics: t.subtopics,
      orderIndex: t.orderIndex,
      diagnostic: t.diagnostic,
      exams: t.exams ?? [],
    };
    await prisma.topic.upsert({ where: { slug: t.slug }, create: { slug: t.slug, ...data }, update: data });
  }
  const ids = new Map((await prisma.topic.findMany({ select: { id: true, slug: true } })).map((t) => [t.slug, t.id]));
  await prisma.topicPrerequisite.deleteMany({});
  await prisma.topicPrerequisite.createMany({
    data: topics.flatMap((t) => t.prerequisites.map((p) => ({ topicId: ids.get(t.slug)!, prerequisiteId: ids.get(p)! }))),
  });
  return topics.length;
}

/** Creates the starter bundles. Existing ones are left alone so prices an admin has edited survive a re-seed. */
export async function seedPackages(prisma: PrismaClient) {
  for (const p of CREDIT_PACKAGES) {
    await prisma.creditPackage.upsert({ where: { code: p.code }, create: p, update: {} });
  }
}

export function lessonFile(slug: string) {
  return join(LESSONS_DIR, `${slug}.json`);
}
export function questionFile(slug: string, exam?: Exam) {
  return exam ? join(EXAM_QUESTIONS_DIR, exam, `${slug}.json`) : join(QUESTIONS_DIR, `${slug}.json`);
}

export function readQuestions(slug: string, exam?: Exam): StoredQuestion[] {
  const f = questionFile(slug, exam);
  return existsSync(f) ? JSON.parse(readFileSync(f, 'utf8')) : [];
}

export function writeQuestions(slug: string, questions: GeneratedQuestion[], exam?: Exam) {
  const existing = readQuestions(slug, exam);
  const all = [...existing, ...questions.map((q) => ({ id: randomUUID(), ...q }))];
  if (exam) mkdirSync(join(EXAM_QUESTIONS_DIR, exam), { recursive: true });
  writeFileSync(questionFile(slug, exam), JSON.stringify(all, null, 2) + '\n');
  return all.length;
}

export function writeLesson(slug: string, lesson: GeneratedLesson) {
  writeFileSync(lessonFile(slug), JSON.stringify(lesson, null, 2) + '\n');
}

/** Load the reviewed JSON files in seed/lessons and seed/questions into the DB. */
export async function importContent(prisma: PrismaClient) {
  const topics = new Map((await prisma.topic.findMany({ select: { id: true, slug: true } })).map((t) => [t.slug, t.id]));
  let lessons = 0;
  let questions = 0;
  for (const file of existsSync(LESSONS_DIR) ? readdirSync(LESSONS_DIR).filter((f) => f.endsWith('.json')) : []) {
    const slug = file.replace(/\.json$/, '');
    const topicId = topics.get(slug);
    if (!topicId) continue;
    const l: GeneratedLesson = JSON.parse(readFileSync(join(LESSONS_DIR, file), 'utf8'));
    const data = { title: l.title, contentMarkdown: l.contentMarkdown, workedExamples: l.workedExamples };
    await prisma.lesson.upsert({ where: { topicId_level: { topicId, level: 1 } }, create: { topicId, level: 1, ...data }, update: data });
    lessons++;
  }
  const sources: { dir: string; exam?: Exam }[] = [{ dir: QUESTIONS_DIR }, ...EXAMS.map((exam) => ({ dir: join(EXAM_QUESTIONS_DIR, exam), exam }))];
  for (const { dir, exam } of sources) {
    for (const file of existsSync(dir) ? readdirSync(dir).filter((f) => f.endsWith('.json')) : []) {
      const slug = file.replace(/\.json$/, '');
      const topicId = topics.get(slug);
      if (!topicId) continue;
      for (const q of readQuestions(slug, exam)) {
        const data = {
          topicId,
          difficulty: q.difficulty,
          type: q.type,
          prompt: q.prompt,
          options: q.type === 'mcq' ? q.options : undefined,
          correctAnswer: q.correctAnswer,
          explanation: q.explanation,
          source: 'seed' as const,
          exams: exam ? [exam] : [],
        };
        await prisma.question.upsert({ where: { id: q.id }, create: { id: q.id, ...data }, update: data });
        questions++;
      }
    }
  }
  return { lessons, questions };
}
