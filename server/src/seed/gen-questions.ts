/**
 * Build the question bank: generate verified questions per topic with Gemini until
 * each topic has at least --target (default 20), save to seed/questions/<slug>.json
 * (human-reviewable), then import into the DB.
 * Usage: npm run seed:questions [-- --target=24] [-- --only=slug1,slug2]
 */
import { AiService } from '../ai/ai.service.js';
import { createPrismaClient } from '../prisma/prisma.service.js';
import { generateQuestions } from '../questions/generate.js';
import { importContent, loadTopics, readQuestions, seedTopics, writeQuestions } from './data.js';
import { parseArgs, pool } from './util.js';

const args = parseArgs();
const target = args.target ?? 20;
const prisma = createPrismaClient();
// Free-tier Gemini allows ~15 requests/min; AI_SEED_INTERVAL_MS=0 on a paid key.
const ai = new AiService(prisma, { minIntervalMs: Number(process.env.AI_SEED_INTERVAL_MS ?? 4500), retries: 4 });
try {
  await seedTopics(prisma);
  const topics = loadTopics().filter((t) => !args.only || args.only.includes(t.slug));
  await pool(topics, 4, async (t) => {
    for (let round = 0; round < 5; round++) {
      const existing = readQuestions(t.slug);
      const need = target - existing.length;
      if (need <= 0) break;
      try {
        const qs = await generateQuestions(ai, t, { count: Math.min(14, need + 4), avoidPrompts: existing.map((q) => q.prompt) });
        const total = writeQuestions(t.slug, qs);
        console.log(`  ${t.slug}: +${qs.length} verified (total ${total})`);
      } catch (e) {
        console.error(`  ✗ ${t.slug}: ${e instanceof Error ? e.message : e}`);
      }
    }
  });
  const short = topics.filter((t) => readQuestions(t.slug).length < target);
  if (short.length) console.warn(`Below target: ${short.map((t) => `${t.slug}(${readQuestions(t.slug).length})`).join(', ')}`);
  const { questions } = await importContent(prisma);
  console.log(`Imported ${questions} questions.`);
} finally {
  await prisma.$disconnect();
}
