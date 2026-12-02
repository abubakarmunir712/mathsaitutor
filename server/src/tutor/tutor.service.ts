import { Injectable } from '@nestjs/common';
import { ThinkingLevel } from '@google/genai';
import { z } from 'zod';
import { AiService } from '../ai/ai.service.js';
import { config } from '../config.js';
import { notFound } from '../common/errors.js';
import { CreditsService } from '../credits/credits.service.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { tutorSystemPrompt } from './tutor.prompt.js';

export const askSchema = z.object({
  message: z.string().trim().min(2, 'Type your maths question').max(1500, 'Please keep your question shorter'),
  conversationId: z.uuid().optional(),
  topicSlug: z.string().max(80).optional(),
});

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

  async ask(userId: string, input: z.infer<typeof askSchema>) {
    const cost = config.CREDIT_COST_TUTOR;
    await this.credits.assertCanAfford(userId, cost);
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

    const cacheKey = history.length === 0 ? `${topicSlug ?? ''}|${input.message.toLowerCase().replace(/\s+/g, ' ').replace(/[?.!]+$/, '')}` : null;
    let answer = cacheKey ? this.fromCache(cacheKey) : null;
    if (!answer) {
      answer = await this.ai.text({
        feature: 'tutor',
        userId,
        system: tutorSystemPrompt(topic?.title),
        contents: [
          ...history.map((m) => ({ role: m.role === 'model' ? 'model' : 'user', parts: [{ text: m.content }] })),
          { role: 'user', parts: [{ text: input.message }] },
        ],
        maxOutputTokens: 2500,
        temperature: 0.4,
        thinking: ThinkingLevel.LOW,
      });
      if (cacheKey) this.toCache(cacheKey, answer);
    }

    // Charge only after a successful answer; save the exchange in the same transaction.
    const result = await this.prisma.$transaction(async (tx) => {
      const conv =
        conversation ??
        (await tx.tutorConversation.create({ data: { userId, topicSlug, title: input.message.slice(0, 80) } }));
      await tx.tutorMessage.create({ data: { conversationId: conv.id, role: 'user', content: input.message } });
      const reply = await tx.tutorMessage.create({ data: { conversationId: conv.id, role: 'model', content: answer } });
      await tx.tutorConversation.update({ where: { id: conv.id }, data: { updatedAt: new Date() } });
      const balance = await this.credits.spend(userId, 'spend_tutor', cost, `Tutor: ${input.message.slice(0, 60)}`, tx);
      return { conversationId: conv.id, reply, balance };
    });
    return {
      conversationId: result.conversationId,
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
      include: { messages: { orderBy: { createdAt: 'asc' }, select: { id: true, role: true, content: true, createdAt: true } } },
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
