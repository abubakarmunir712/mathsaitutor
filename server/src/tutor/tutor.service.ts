import { Injectable } from '@nestjs/common';
import { ThinkingLevel } from '@google/genai';
import { z } from 'zod';
import { newTally } from '../pricing/pricing.js';
import { AiService } from '../ai/ai.service.js';
import { config } from '../config.js';
import { badRequest, notFound } from '../common/errors.js';
import { photoPart, unclearPhoto } from '../common/image.js';
import { CreditsService } from '../credits/credits.service.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { PHOTO_RULES, tutorSystemPrompt } from './tutor.prompt.js';

export const askSchema = z.object({
  // Optional when a photo is attached (the photo can be the whole question).
  message: z.string().trim().max(1500, 'Please keep your question shorter').default(''),
  conversationId: z.preprocess((v) => v || undefined, z.uuid().optional()),
  topicSlug: z.string().max(80).optional().transform((v) => v || undefined),
});

const photoReplySchema = z.object({
  readable: z.boolean(),
  unclearReason: z.string(),
  kind: z.enum(['question', 'working', '']),
  // Lists, joined in code: in JSON mode the model tends to drop line breaks inside one long string.
  transcriptionLines: z.array(z.string()),
  replyBlocks: z.array(z.string()),
});

/** How a stored student message is shown to the model: photos are sent once, then only as text. */
function userTurnText(m: { content: string; imageText: string | null }) {
  if (!m.imageText) return m.content;
  return `${m.content ? `${m.content}\n\n` : ''}[Photo the student sent, as read earlier:]\n${m.imageText}`;
}

/** Last N messages (≈ 3 student/tutor turns) are sent as context to cap tokens. */
const HISTORY_MESSAGES = 6;
const CACHE_TTL_MS = 6 * 60 * 60 * 1000;
const CACHE_MAX = 500;

@Injectable()
export class TutorService {
  /** Fresh questions (no conversation context) with identical text + topic reuse a recent answer. */
  private readonly cache = new Map<string, { answer: string; at: number }>();

  constructor(
    private readonly prisma: PrismaService,
    private readonly ai: AiService,
    private readonly credits: CreditsService,
  ) {}

  async ask(userId: string, input: z.infer<typeof askSchema>, file?: Express.Multer.File) {
    const photo = file ? photoPart(file) : null;
    if (!photo && input.message.length < 2) throw badRequest('Type your maths question or add a photo of it.', 'message_required');
    const fixedCost = photo ? config.CREDIT_COST_TUTOR_PHOTO : config.CREDIT_COST_TUTOR;
    await this.credits.assertCanAfford(userId, await this.credits.minimumCharge(fixedCost));
    const usage = newTally();
    await this.ai.assertWithinDailyCap(userId);

    const conversation = input.conversationId
      ? await this.prisma.tutorConversation.findFirst({ where: { id: input.conversationId, userId } })
      : null;
    if (input.conversationId && !conversation) throw notFound('Conversation');
    const topicSlug = conversation?.topicSlug ?? input.topicSlug ?? null;
    const topic = topicSlug ? await this.prisma.topic.findUnique({ where: { slug: topicSlug }, select: { title: true } }) : null;

    const history = conversation
      ? (await this.prisma.tutorMessage.findMany({ where: { conversationId: conversation.id }, orderBy: { createdAt: 'desc' }, take: HISTORY_MESSAGES })).reverse()
      : [];

    const contents = history.map((m) => ({ role: m.role === 'model' ? 'model' : 'user', parts: [{ text: m.role === 'model' ? m.content : userTurnText(m) }] }));
    let answer: string;
    let imageText: string | null = null;
    if (photo) {
      const res = await this.ai.json({
        feature: 'tutor',
        userId,
        usage,
        schema: photoReplySchema,
        system: tutorSystemPrompt(topic?.title) + PHOTO_RULES,
        contents: [...contents, { role: 'user', parts: [{ text: input.message || '(The student sent only a photo.)' }, photo] }],
        maxOutputTokens: 3000,
        temperature: 0.3,
        thinking: ThinkingLevel.LOW,
      });
      if (file) file.buffer = Buffer.alloc(0);
      // Unclear photos are never charged: ask for a better one instead of guessing.
      const transcription = res.transcriptionLines.map((l) => l.trim()).filter(Boolean).join('\n');
      const reply = res.replyBlocks.map((b) => b.trim()).filter(Boolean).join('\n\n');
      if (!res.readable || !transcription || !reply) throw unclearPhoto(res.unclearReason);
      answer = reply;
      imageText = transcription;
    } else {
      const cacheKey = history.length === 0 ? `${topicSlug ?? ''}|${input.message.toLowerCase().replace(/\s+/g, ' ').replace(/[?.!]+$/, '')}` : null;
      const cached = cacheKey ? this.fromCache(cacheKey) : null;
      answer =
        cached ??
        (await this.ai.text({
          feature: 'tutor',
          userId,
          usage,
          system: tutorSystemPrompt(topic?.title),
          contents: [...contents, { role: 'user', parts: [{ text: input.message }] }],
          maxOutputTokens: 2500,
          temperature: 0.4,
          thinking: ThinkingLevel.LOW,
        }));
      if (cacheKey && !cached) this.toCache(cacheKey, answer);
    }

    // Charge only after a successful answer (a cached answer costs the student the minimum); save the exchange in the same transaction.
    const cost = await this.credits.aiCharge(userId, fixedCost, usage);
    const result = await this.prisma.$transaction(async (tx) => {
      const conv =
        conversation ??
        (await tx.tutorConversation.create({ data: { userId, topicSlug, title: (input.message || `📷 ${imageText}`).slice(0, 80) } }));
      const asked = await tx.tutorMessage.create({ data: { conversationId: conv.id, role: 'user', content: input.message, imageText } });
      const reply = await tx.tutorMessage.create({ data: { conversationId: conv.id, role: 'model', content: answer } });
      await tx.tutorConversation.update({ where: { id: conv.id }, data: { updatedAt: new Date() } });
      const balance = await this.credits.spend(userId, 'spend_tutor', cost, `Tutor${photo ? ' (photo)' : ''}: ${(input.message || imageText || '').slice(0, 60)}`, tx);
      return { conversationId: conv.id, asked, reply, balance };
    });
    return {
      conversationId: result.conversationId,
      asked: { id: result.asked.id, role: 'user', content: input.message, imageText, createdAt: result.asked.createdAt },
      message: { id: result.reply.id, role: 'model', content: answer, createdAt: result.reply.createdAt },
      balance: result.balance,
      cost,
    };
  }

  conversations(userId: string) {
    return this.prisma.tutorConversation.findMany({
      where: { userId },
      orderBy: { updatedAt: 'desc' },
      take: 30,
      select: { id: true, title: true, topicSlug: true, updatedAt: true },
    });
  }

  async conversation(userId: string, id: string) {
    const conv = await this.prisma.tutorConversation.findFirst({
      where: { id, userId },
      include: { messages: { orderBy: { createdAt: 'asc' }, select: { id: true, role: true, content: true, imageText: true, createdAt: true } } },
    });
    if (!conv) throw notFound('Conversation');
    return conv;
  }

  private fromCache(key: string) {
    const hit = this.cache.get(key);
    if (!hit) return null;
    if (Date.now() - hit.at > CACHE_TTL_MS) {
      this.cache.delete(key);
      return null;
    }
    return hit.answer;
  }

  private toCache(key: string, answer: string) {
    if (this.cache.size >= CACHE_MAX) this.cache.delete(this.cache.keys().next().value!);
    this.cache.set(key, { answer, at: Date.now() });
  }
}
