import { creditsForCost, creditsToCharge, tokenCostUsd, type PricingSettings } from './pricing.js';

const settings: PricingSettings = { mode: 'metered', usdToNgn: 1500, nairaPerCredit: 8, markup: 2, minCredits: 1, signupCredits: 20 };
const flashLite = { inputUsdPerM: 0.3, outputUsdPerM: 2.5 };

describe('tokenCostUsd', () => {
  it('prices input and output tokens per million', () => {
    expect(tokenCostUsd(flashLite, 1_000_000, 0)).toBeCloseTo(0.3);
    expect(tokenCostUsd(flashLite, 0, 1_000_000)).toBeCloseTo(2.5);
    expect(tokenCostUsd(flashLite, 1600, 600)).toBeCloseTo(0.00198, 6);
  });
});

describe('creditsForCost', () => {
  it('never charges less than the minimum', () => {
    expect(creditsForCost(0, settings)).toBe(1);
    expect(creditsForCost(0.00198, settings)).toBe(1);
  });
  it('rounds up so a call is never undercharged', () => {
    // $0.01 -> N15 -> x2 markup = N30 -> 3.75 credits -> 4
    expect(creditsForCost(0.01, settings)).toBe(4);
  });
  it('does not round an exact amount up', () => {
    // $0.005333.. -> N8 -> x2 markup = N16 -> exactly 2 credits
    expect(creditsForCost(8 / 1500, settings)).toBe(2);
  });
});

describe('creditsToCharge', () => {
  const tally = { inputTokens: 0, outputTokens: 0, costUsd: 0.01 };
  it('uses the fixed price in fixed mode', () => {
    expect(creditsToCharge(3, tally, { ...settings, mode: 'fixed' })).toBe(3);
  });
  it('uses the metered amount in metered mode', () => {
    expect(creditsToCharge(3, tally, settings)).toBe(4);
  });
});
