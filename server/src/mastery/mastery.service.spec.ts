import { statusFor, weightedScore } from './mastery.service.js';

describe('mastery scoring', () => {
  const now = new Date('2026-06-01');
  const daysAgo = (d: number) => new Date(now.getTime() - d * 86_400_000);

  it('is plain accuracy when all evidence is fresh', () => {
    expect(weightedScore([{ correct: true, at: now }, { correct: false, at: now }], now)).toBe(0.5);
  });

  it('weighs recent attempts more than old ones', () => {
    const improved = weightedScore([{ correct: false, at: daysAgo(60) }, { correct: true, at: now }], now);
    expect(improved).toBeCloseTo(0.8, 5); // weights 0.25 vs 1
  });

  it('maps scores to statuses', () => {
    expect(statusFor(0, 0)).toBe('untested');
    expect(statusFor(0.4, 3)).toBe('weak');
    expect(statusFor(0.6, 3)).toBe('developing');
    expect(statusFor(0.75, 3)).toBe('strong');
  });
});
