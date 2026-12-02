/** Base seed (no AI): topics, prerequisite graph, credit packages, and reviewed lesson/question files. */
import { createPrismaClient } from '../prisma/prisma.service.js';
import { importContent, seedPackages, seedTopics } from './data.js';

const prisma = createPrismaClient();
try {
  const topics = await seedTopics(prisma);
  await seedPackages(prisma);
  const { lessons, questions } = await importContent(prisma);
  console.log(`Seeded ${topics} topics, credit packages, ${lessons} lessons, ${questions} questions.`);
} finally {
  await prisma.$disconnect();
}
