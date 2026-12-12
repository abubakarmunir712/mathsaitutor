/**
 * Build the question bank: generate verified questions per topic with Gemini until
 * each topic has at least --target (default 20), save to seed/questions/<slug>.json
 * (human-reviewable), then import into the DB.
 * Usage: npm run seed:questions [-- --target=24] [-- --only=slug1,slug2]
 *        npm run seed:questions -- --exam=jamb --target=16   (exam-style bank for topics on that syllabus)
 */
import { AiService } from '../ai/ai.service.js';
import { createPrismaClient } from '../prisma/prisma.service.js';
import { generateQuestions } from '../questions/generate.js';
import { EXAMS, type Exam } from '../common/exams.js';
import { importContent, loadTopics, readQuestions, seedTopics, writeQuestions } from './data.js';
import { parseArgs, pool } from './util.js';

const args = parseArgs();
const target = args.target ?? 20;
if (args.exam && !EXAMS.includes(args.exam as Exam)) throw new Error(`Unknown exam ${args.exam}; expected one of ${EXAMS.join(', ')}`);
const exam = args.exam as Exam | undefined;
const prisma = createPrismaClient();
// Free-tier Gemini allows ~15 requests/min; AI_SEED_INTERVAL_MS=0 on a paid key.
const ai = new AiService(prisma, { minIntervalMs: Number(process.env.AI_SEED_INTERVAL_MS ?? 4500), retries: 4 });
try {
  await seedTopics(prisma);
  const topics = loadTopics().filter((t) => (!args.only || args.only.includes(t.slug)) && (!exam || t.exams.includes(exam)));
  await pool(topics, 4, async (t) => {
    for (let round = 0; round < 5; round++) {
      const existing = readQuestions(t.slug, exam);
      const need = target - existing.length;
      if (need <= 0) break;
      try {
        // Exam questions should also differ from the class bank for the same topic.
        const avoid = [...(exam ? readQuestions(t.slug) : []), ...existing].map((q) => q.prompt);
        const qs = await generateQuestions(ai, t, { count: Math.min(14, need + 4), avoidPrompts: avoid, exam });
        const total = writeQuestions(t.slug, qs, exam);
        console.log(`  ${t.slug}: +${qs.length} verified (total ${total})`);
      } catch (e) {
        console.error(`  ✗ ${t.slug}: ${e instanceof Error ? e.message : e}`);
      }
    }
  });
  const short = topics.filter((t) => readQuestions(t.slug, exam).length < target);
  if (short.length) console.warn(`Below target: ${short.map((t) => `${t.slug}(${readQuestions(t.slug, exam).length})`).join(', ')}`);
  const { questions } = await importContent(prisma);
  console.log(`Imported ${questions} questions.`);
} finally {
  await prisma.$disconnect();
}
