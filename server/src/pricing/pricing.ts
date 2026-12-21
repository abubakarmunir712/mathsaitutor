import type { PrismaClient } from '../generated/prisma/client.js';

export interface PricingSettings {
  mode: 'fixed' | 'metered';
  usdToNgn: number;
  nairaPerCredit: number;
  markup: number;
  minCredits: number;
  signupCredits: number;
}

export interface ModelRates {
  inputUsdPerM: number;
  outputUsdPerM: number;
}

/** Collects the tokens and cost of every Gemini call made for one request. */
export interface UsageTally {
  inputTokens: number;
  outputTokens: number;
  costUsd: number;
}

export const newTally = (): UsageTally => ({ inputTokens: 0, outputTokens: 0, costUsd: 0 });

export const tokenCostUsd = (rates: ModelRates, inputTokens: number, outputTokens: number) =>
  (inputTokens * rates.inputUsdPerM + outputTokens * rates.outputUsdPerM) / 1_000_000;

/** What a metered request costs the student: real cost in naira, plus the markup, in credits (rounded up). */
export function creditsForCost(costUsd: number, s: PricingSettings): number {
  const naira = costUsd * s.usdToNgn * s.markup;
  return Math.max(s.minCredits, Math.ceil(naira / s.nairaPerCredit - 1e-9));
}

/** Credits to charge: the fixed price in fixed mode, otherwise the metered amount for the tally. */
export const creditsToCharge = (fixed: number, tally: UsageTally, s: PricingSettings) =>
  s.mode === 'fixed' ? fixed : creditsForCost(tally.costUsd, s);

const TTL_MS = 30_000;
let cache: { at: number; settings: PricingSettings; rates: Map<string, ModelRates> } | null = null;

/** Reads prices and settings from the database (cached briefly; cleared when an admin saves a change). */
export class PricingStore {
  constructor(private readonly prisma: PrismaClient) {}

  static invalidate() {
    cache = null;
  }

  private async load() {
    if (cache && Date.now() - cache.at < TTL_MS) return cache;
    const [row, prices] = await Promise.all([this.prisma.pricingSettings.findUnique({ where: { id: 1 } }), this.prisma.modelPrice.findMany()]);
    cache = {
      at: Date.now(),
      settings: row
        ? { mode: row.mode, usdToNgn: row.usdToNgn, nairaPerCredit: row.nairaPerCredit, markup: row.markup, minCredits: row.minCredits, signupCredits: row.signupCredits }
        : { mode: 'metered', usdToNgn: 1500, nairaPerCredit: 8, markup: 2, minCredits: 1, signupCredits: 20 },
      rates: new Map(prices.map((p) => [p.model, { inputUsdPerM: p.inputUsdPerM, outputUsdPerM: p.outputUsdPerM }])),
    };
    return cache;
  }

  async settings() {
    return (await this.load()).settings;
  }

  /** Unknown models are billed at the dearest known price, so a missing row never means free. */
  async ratesFor(model: string): Promise<{ rates: ModelRates; known: boolean }> {
    const { rates } = await this.load();
    const found = rates.get(model);
    if (found) return { rates: found, known: true };
    const dearest = [...rates.values()].sort((a, b) => b.outputUsdPerM - a.outputUsdPerM)[0];
    return { rates: dearest ?? { inputUsdPerM: 0, outputUsdPerM: 0 }, known: false };
  }
}
