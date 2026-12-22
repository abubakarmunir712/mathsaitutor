/**
 * Runs on every container start, after migrations: fills an empty database and creates the first admin.
 * Safe to run repeatedly. It never overwrites content, bundles or accounts that already exist.
 */
import bcrypt from 'bcryptjs';
import { config } from '../config.js';
import { createPrismaClient } from '../prisma/prisma.service.js';
import { importContent, loadTopics, seedPackages, seedTopics } from './data.js';

const prisma = createPrismaClient();
try {
  // Loads everything into an empty database, and later adds topics that shipped in a newer version.
  const rows = await prisma.topic.findMany({ select: { slug: true, exams: true } });
  const have = new Map(rows.map((t) => [t.slug, t.exams.join(',')]));
  // New topics, or topics whose exam syllabus tags changed, mean this version ships content the database lacks.
  const missing = loadTopics().filter((t) => !have.has(t.slug) || have.get(t.slug) !== t.exams.join(','));
  if (missing.length > 0) {
    const topics = await seedTopics(prisma);
    const { lessons, questions } = await importContent(prisma);
    console.log(
      have.size === 0
        ? `First run: loaded ${topics} topics, ${lessons} lessons and ${questions} questions.`
        : `Updated content: ${missing.length} topics added or changed (${lessons} lessons and ${questions} questions are now up to date).`,
    );
  }
  if ((await prisma.creditPackage.count()) === 0) {
    await seedPackages(prisma);
    console.log('First run: created the starter credit bundles.');
  }

  if (config.ADMIN_EMAIL && config.ADMIN_PASSWORD && (await prisma.user.count({ where: { role: 'admin' } })) === 0) {
    const passwordHash = await bcrypt.hash(config.ADMIN_PASSWORD, 10);
    const existing = await prisma.user.findUnique({ where: { email: config.ADMIN_EMAIL } });
    if (existing) {
      await prisma.user.update({ where: { id: existing.id }, data: { role: 'admin', passwordHash, emailVerifiedAt: new Date() } });
    } else {
      await prisma.user.create({ data: { name: config.ADMIN_NAME, email: config.ADMIN_EMAIL, passwordHash, role: 'admin', emailVerifiedAt: new Date() } });
    }
    console.log(`First run: created the admin account ${config.ADMIN_EMAIL}. You can now remove ADMIN_PASSWORD from .env.`);
  }
} finally {
  await prisma.$disconnect();
}
