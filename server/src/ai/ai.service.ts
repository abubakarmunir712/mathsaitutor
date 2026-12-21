import { HttpStatus, Injectable, Logger } from '@nestjs/common';
import { GoogleGenAI, MediaResolution, ThinkingLevel, type Content } from '@google/genai';
import { z } from 'zod';
import type { PrismaClient } from '../generated/prisma/client.js';
import { config } from '../config.js';
import { AppError } from '../common/errors.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { PricingStore, tokenCostUsd, type UsageTally } from '../pricing/pricing.js';

export type AiFeature = 'tutor' | 'checker' | 'seed_lesson' | 'seed_questions' | 'retest_topup';

/** Features a student triggers directly; these count against the daily cap. */
const USER_FEATURES: AiFeature[] = ['tutor', 'checker'];

const IMAGE_RESOLUTION = {
  low: MediaResolution.MEDIA_RESOLUTION_LOW,
  medium: MediaResolution.MEDIA_RESOLUTION_MEDIUM,
  high: MediaResolution.MEDIA_RESOLUTION_HIGH,
}[config.AI_IMAGE_RESOLUTION];

interface CallOpts {
  feature: AiFeature;
  userId?: string;
  system: string;
  contents: Content[];
  maxOutputTokens: number;
  temperature?: number;
  thinking?: ThinkingLevel;
  /** Adds this call's tokens and cost, so the caller can charge the student for what was actually used. */
  usage?: UsageTally;
}

export const aiUnavailable = () =>
  new AppError(HttpStatus.SERVICE_UNAVAILABLE, 'ai_unavailable', "The maths helper is busy right now. You haven't been charged — please try again in a moment.");

/** All Gemini calls go through here: timeouts, JSON validation, usage logging. */
@Injectable()
export class AiService {
  private readonly logger = new Logger('AiService');
  private readonly client: GoogleGenAI;
  readonly model = config.GEMINI_MODEL;

  private nextSlot = 0;
  private readonly pricing: PricingStore;

  /**
   * Typed as PrismaClient so seed scripts can construct it outside Nest.
   * Batch mode (seed scripts) spaces calls out and waits out 429s, to stay
   * within per-minute quotas; request-time calls fail fast instead.
   */
  constructor(
    private readonly prisma: PrismaService | PrismaClient,
    private readonly batch: { minIntervalMs: number; retries: number } = { minIntervalMs: 0, retries: 0 },
  ) {
    this.client = new GoogleGenAI({ apiKey: config.GEMINI_API_KEY });
    this.pricing = new PricingStore(prisma as PrismaClient);
  }

  async assertWithinDailyCap(userId: string) {
    const since = new Date();
    since.setHours(0, 0, 0, 0);
    const used = await this.prisma.aiUsageLog.count({
      where: { userId, success: true, feature: { in: USER_FEATURES }, createdAt: { gte: since } },
    });
    if (used >= config.AI_DAILY_CAP) {
      throw new AppError(HttpStatus.TOO_MANY_REQUESTS, 'daily_cap', "You've reached today's limit for AI help. Come back tomorrow — lessons and retests are still free!");
    }
  }

  /** Plain-text (Markdown) generation. */
  async text(opts: CallOpts): Promise<string> {
    const text = await this.call(opts);
    if (!text.trim()) throw aiUnavailable();
    return text;
  }

  /** Structured generation validated with zod; retries once on invalid output. */
  async json<T extends z.ZodType>(opts: CallOpts & { schema: T }): Promise<z.infer<T>> {
    const jsonSchema = z.toJSONSchema(opts.schema, { target: 'draft-7', io: 'output' });
    delete (jsonSchema as Record<string, unknown>).$schema;
    for (let attempt = 1; attempt <= 2; attempt++) {
      const raw = await this.call(opts, jsonSchema);
      const parsed = opts.schema.safeParse(safeParse(raw));
      if (parsed.success) return parsed.data;
      this.logger.warn(`Invalid JSON from model (${opts.feature}, attempt ${attempt}): ${parsed.error.issues[0]?.message}`);
    }
    throw aiUnavailable();
  }

  private async call(opts: CallOpts, responseJsonSchema?: unknown): Promise<string> {
    for (let attempt = 0; ; attempt++) {
      await this.waitForSlot();
      try {
        return await this.callOnce(opts, responseJsonSchema);
      } catch (e) {
        // Quota (429) and overload (503) errors are worth waiting out in batch mode.
        const retryAfter = e instanceof QuotaError ? e.retryAfterMs : null;
        // Overload spikes are often brief: a student request gets one quick retry before "busy".
        if (e instanceof QuotaError && e.overloaded && attempt === 0 && !this.batch.retries) {
          await sleep(1500);
          continue;
        }
        if (retryAfter === null || attempt >= this.batch.retries) throw aiUnavailable();
        this.logger.warn(`Rate limited (${opts.feature}); retrying in ${Math.round(retryAfter / 1000)}s`);
        await sleep(retryAfter);
      }
    }
  }

  private async waitForSlot() {
    if (!this.batch.minIntervalMs) return;
    const now = Date.now();
    const slot = Math.max(now, this.nextSlot);
    this.nextSlot = slot + this.batch.minIntervalMs;
    if (slot > now) await sleep(slot - now);
  }

  private async callOnce(opts: CallOpts, responseJsonSchema?: unknown): Promise<string> {
    const started = Date.now();
    let inputTokens = 0;
    let outputTokens = 0;
    let success = false;
    const hasImage = opts.contents.some((c) => c.parts?.some((p) => p.inlineData));
    try {
      const res = await this.client.models.generateContent({
        model: this.model,
        contents: opts.contents,
        config: {
          systemInstruction: opts.system,
          maxOutputTokens: opts.maxOutputTokens,
          temperature: opts.temperature ?? 0.4,
          thinkingConfig: { thinkingLevel: opts.thinking ?? ThinkingLevel.LOW },
          // Photos dominate input tokens; a lower tokenisation level keeps them cheap.
          ...(hasImage ? { mediaResolution: IMAGE_RESOLUTION } : {}),
          ...(responseJsonSchema ? { responseMimeType: 'application/json', responseJsonSchema } : {}),
          abortSignal: AbortSignal.timeout(config.AI_TIMEOUT_MS),
          httpOptions: { timeout: config.AI_TIMEOUT_MS },
        },
      });
      inputTokens = res.usageMetadata?.promptTokenCount ?? 0;
      outputTokens = (res.usageMetadata?.candidatesTokenCount ?? 0) + (res.usageMetadata?.thoughtsTokenCount ?? 0);
      const text = res.text ?? '';
      success = text.length > 0;
      if (!success) this.logger.warn(`Empty response (${opts.feature}); finishReason=${res.candidates?.[0]?.finishReason}`);
      return text;
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      this.logger.error(`Gemini call failed (${opts.feature}): ${msg.slice(0, 300)}`);
      if (/\b429\b|RESOURCE_EXHAUSTED/.test(msg)) {
        const secs = Number(msg.match(/retry in ([\d.]+)s/i)?.[1] ?? 30);
        throw new QuotaError(Math.ceil(secs * 1000) + 1000);
      }
      if (/\b503\b|UNAVAILABLE|overloaded/i.test(msg)) throw new QuotaError(10_000, true);
      throw aiUnavailable();
    } finally {
      const costUsd = await this.costOf(inputTokens, outputTokens);
      if (opts.usage) {
        opts.usage.inputTokens += inputTokens;
        opts.usage.outputTokens += outputTokens;
        opts.usage.costUsd += costUsd;
      }
      await this.prisma.aiUsageLog
        .create({
          data: { userId: opts.userId, feature: opts.feature, model: this.model, inputTokens, outputTokens, costUsd, success, latencyMs: Date.now() - started },
        })
        .catch((e: unknown) => this.logger.error(`Failed to log AI usage: ${String(e)}`));
    }
  }

  private async costOf(inputTokens: number, outputTokens: number) {
    if (!inputTokens && !outputTokens) return 0;
    try {
      const { rates, known } = await this.pricing.ratesFor(this.model);
      if (!known) this.logger.warn(`No price set for model ${this.model}; billing at the dearest known price. Add it in the admin Pricing page.`);
      return tokenCostUsd(rates, inputTokens, outputTokens);
    } catch (e) {
      this.logger.error(`Could not price AI usage: ${String(e)}`);
      return 0;
    }
  }
}

class QuotaError extends Error {
  constructor(
    readonly retryAfterMs: number,
    readonly overloaded = false,
  ) {
    super('quota');
  }
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

function safeParse(raw: string): unknown {
  const cleaned = raw.trim().replace(/^```(?:json)?\s*/i, '').replace(/```$/, '');
  try {
    return JSON.parse(cleaned);
  } catch {
    return undefined;
  }
}
