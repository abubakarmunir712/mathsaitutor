/**
 * Generate one static lesson per topic with Gemini into seed/lessons/<slug>.json
 * (human-reviewable), then import into the DB. Existing files are kept unless --force.
 * Usage: npm run seed:lessons [-- --force] [-- --only=slug1,slug2]
 */
import { existsSync } from 'node:fs';
import { AiService } from '../ai/ai.service.js';
import { createPrismaClient } from '../prisma/prisma.service.js';
import { generateLesson } from '../questions/generate.js';
import { importContent, lessonFile, loadTopics, seedTopics, writeLesson } from './data.js';
import { parseArgs, pool } from './util.js';

const args = parseArgs();
const prisma = createPrismaClient();
// Free-tier Gemini allows ~15 requests/min; AI_SEED_INTERVAL_MS=0 on a paid key.
const ai = new AiService(prisma, { minIntervalMs: Number(process.env.AI_SEED_INTERVAL_MS ?? 4500), retries: 4 });
try {
  await seedTopics(prisma);
  const topics = loadTopics();
  const titles = new Map(topics.map((t) => [t.slug, t.title]));
  const todo = topics.filter((t) => (!args.only || args.only.includes(t.slug)) && (args.force || !existsSync(lessonFile(t.slug))));
  console.log(`Generating ${todo.length} lessons...`);
  await pool(todo, 4, async (t) => {
    try {
      const lesson = await generateLesson(ai, t, t.prerequisites.map((p) => titles.get(p)!));
      writeLesson(t.slug, lesson);
      console.log(`  ✓ ${t.slug}`);
    } catch (e) {
      console.error(`  ✗ ${t.slug}: ${e instanceof Error ? e.message : e}`);
    }
  });
  const { lessons } = await importContent(prisma);
  console.log(`Imported ${lessons} lessons.`);
} finally {
  await prisma.$disconnect();
}
