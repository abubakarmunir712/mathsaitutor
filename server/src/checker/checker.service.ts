import { Injectable } from '@nestjs/common';
import { ThinkingLevel } from '@google/genai';
import { z } from 'zod';
import { AiService } from '../ai/ai.service.js';
import { config } from '../config.js';
import { badRequest, notFound } from '../common/errors.js';
import { CreditsService } from '../credits/credits.service.js';
import { MasteryService } from '../mastery/mastery.service.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { checkerSystemPrompt } from './checker.prompt.js';

export const submitFieldsSchema = z.object({
  questionText: z.string().trim().min(3, 'Type the question you solved').max(1000),
  topicSlug: z.string().max(80).optional().transform((v) => v || undefined),
});

export const checkerResultSchema = z.object({
  readable: z.boolean(),
  question: z.string(),
  steps: z.array(
    z.object({
      index: z.number().int(),
      transcribed: z.string(),
      correct: z.boolean(),
      comment: z.string().nullable(),
    }),
  ),
  firstIncorrectStepIndex: z.number().int().nullable(),
  mistakeExplanation: z.string(),
  correctedSolution: z.array(z.string()),
  finalAnswerCorrect: z.boolean(),
  likelyTopicSlug: z.string(),
  likelyRootCauseTopicSlugs: z.array(z.string()),
  encouragement: z.string(),
});
export type CheckerResult = z.infer<typeof checkerResultSchema>;

/** Gemini-supported image types, identified by magic bytes (never trust the client's mimetype). */
function sniffImageType(buf: Buffer): string | null {
  if (buf.length < 12) return null;
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return 'image/jpeg';
  if (buf.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return 'image/png';
  if (buf.toString('ascii', 0, 4) === 'RIFF' && buf.toString('ascii', 8, 12) === 'WEBP') return 'image/webp';
  if (buf.toString('ascii', 4, 8) === 'ftyp' && /^(heic|heix|mif1|msf1|heif)$/.test(buf.toString('ascii', 8, 12))) return 'image/heic';
  return null;
}

/** Make the model's output self-consistent before we store or show it. */
export function normaliseResult(r: CheckerResult, validSlugs: Set<string>): CheckerResult {
  const steps = r.steps.map((s, i) => ({ ...s, index: i + 1 }));
  const firstWrong = steps.find((s) => !s.correct)?.index ?? null;
  const likelyTopicSlug = validSlugs.has(r.likelyTopicSlug) ? r.likelyTopicSlug : '';
  return {
    ...r,
    steps,
    firstIncorrectStepIndex: firstWrong,
    likelyTopicSlug,
    // The main topic already gets the evidence; root causes are the other, underlying gaps.
    likelyRootCauseTopicSlugs: [...new Set(r.likelyRootCauseTopicSlugs.filter((s) => validSlugs.has(s) && s !== likelyTopicSlug))].slice(0, 3),
  };
}

@Injectable()
export class CheckerService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly ai: AiService,
    private readonly credits: CreditsService,
    private readonly mastery: MasteryService,
  ) {}

  async submit(userId: string, file: Express.Multer.File | undefined, fields: z.infer<typeof submitFieldsSchema>) {
    if (!file) throw badRequest('Please add a photo of your working.', 'image_required');
    const mimeType = sniffImageType(file.buffer);
    if (!mimeType) throw badRequest('That file is not a photo we can read. Please upload a JPG or PNG picture.', 'invalid_image');

    const cost = config.CREDIT_COST_CHECKER;
    await this.credits.assertCanAfford(userId, cost);
    await this.ai.assertWithinDailyCap(userId);

    const topics = await this.prisma.topic.findMany({ select: { slug: true, title: true }, orderBy: { orderIndex: 'asc' } });
    const validSlugs = new Set(topics.map((t) => t.slug));
    const topicHint = fields.topicSlug && validSlugs.has(fields.topicSlug) ? `\nTopic chosen by the student: ${fields.topicSlug}` : '';

    // The image lives only in memory for this request: it is sent to Gemini and
    // never written to disk or the database, so nothing needs cleaning up afterwards.
    const raw = await this.ai.json({
      feature: 'checker',
      userId,
      schema: checkerResultSchema,
      system: checkerSystemPrompt(topics),
      contents: [
        {
          role: 'user',
          parts: [
            { text: `The question the student was solving:\n"""${fields.questionText}"""${topicHint}\n\nThe photo of the student's handwritten working:` },
            { inlineData: { mimeType, data: file.buffer.toString('base64') } },
          ],
        },
      ],
      maxOutputTokens: 6000,
      temperature: 0.1,
      thinking: ThinkingLevel.MEDIUM,
    });
    file.buffer = Buffer.alloc(0);

    const result = normaliseResult(raw, validSlugs);
    const readable = result.readable && result.steps.length > 0;

    const submission = await this.prisma.$transaction(async (tx) => {
      const created = await tx.checkerSubmission.create({
        data: {
          userId,
          questionText: fields.questionText,
          topicSlug: fields.topicSlug ?? null,
          readable,
          result,
          firstIncorrectStepIndex: readable ? result.firstIncorrectStepIndex : null,
          finalAnswerCorrect: readable ? result.finalAnswerCorrect : null,
          likelyTopicSlug: readable ? result.likelyTopicSlug || fields.topicSlug || null : null,
          rootCauseTopicSlugs: readable ? result.likelyRootCauseTopicSlugs : [],
          creditsCharged: readable ? cost : 0,
        },
      });
      // Unreadable photos are free.
      if (readable) await this.credits.spend(userId, 'spend_checker', cost, `Checked: ${fields.questionText.slice(0, 50)}`, tx);
      return created;
    });

    if (readable) {
      const slugs = [submission.likelyTopicSlug, ...submission.rootCauseTopicSlugs].filter((s): s is string => !!s);
      const ids = await this.prisma.topic.findMany({ where: { slug: { in: slugs } }, select: { id: true } });
      await this.mastery.recompute(userId, ids.map((t) => t.id));
    }
    return this.get(userId, submission.id);
  }

  async get(userId: string, id: string) {
    const s = await this.prisma.checkerSubmission.findFirst({ where: { id, userId } });
    if (!s) throw notFound('Submission');
    const slugs = [s.likelyTopicSlug, ...s.rootCauseTopicSlugs].filter((x): x is string => !!x);
    const topics = await this.prisma.topic.findMany({
      where: { slug: { in: slugs } },
      select: { slug: true, title: true, lessons: { select: { id: true }, take: 1 } },
    });
    const info = (slug: string) => {
      const t = topics.find((x) => x.slug === slug);
      return t ? { slug, title: t.title, lessonId: t.lessons[0]?.id ?? null } : null;
    };
    return {
      id: s.id,
      createdAt: s.createdAt,
      questionText: s.questionText,
      readable: s.readable,
      creditsCharged: s.creditsCharged,
      result: s.result as unknown as CheckerResult,
      topic: s.likelyTopicSlug ? info(s.likelyTopicSlug) : null,
      rootCauses: s.rootCauseTopicSlugs.map(info).filter((x) => x !== null),
    };
  }

  list(userId: string) {
    return this.prisma.checkerSubmission.findMany({
      where: { userId },
      orderBy: { createdAt: 'desc' },
      take: 30,
      select: { id: true, questionText: true, readable: true, finalAnswerCorrect: true, firstIncorrectStepIndex: true, createdAt: true },
    });
  }
}

