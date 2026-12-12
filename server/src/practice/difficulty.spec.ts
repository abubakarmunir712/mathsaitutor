import { describe, expect, it } from 'vitest';
import { baseLevel, nextLevel } from './difficulty.js';

describe('baseLevel', () => {
  it('starts untested and weak students on warm-up questions', () => {
    expect(baseLevel(null)).toBe(1);
    expect(baseLevel(0.3)).toBe(1);
  });
  it('starts developing students on standard and strong students on challenge', () => {
    expect(baseLevel(0.6)).toBe(2);
    expect(baseLevel(0.9)).toBe(3);
  });
});

describe('nextLevel', () => {
  it('uses mastery when there is no practice yet', () => {
    expect(nextLevel(0.6, [])).toEqual({ level: 2, change: null });
  });
  it('moves up after two right in a row at the current level', () => {
    expect(nextLevel(null, [{ difficulty: 1, correct: true }, { difficulty: 1, correct: true }])).toEqual({ level: 2, change: 'up' });
  });
  it('stays after one right answer at a new level', () => {
    expect(nextLevel(null, [{ difficulty: 1, correct: true }, { difficulty: 2, correct: true }]).level).toBe(2);
  });
  it('drops a level after a wrong answer', () => {
    expect(nextLevel(0.9, [{ difficulty: 3, correct: false }])).toEqual({ level: 2, change: 'down' });
  });
  it('never goes above challenge or below warm-up', () => {
    expect(nextLevel(1, [{ difficulty: 3, correct: true }, { difficulty: 3, correct: true }])).toEqual({ level: 3, change: null });
    expect(nextLevel(0, [{ difficulty: 1, correct: false }])).toEqual({ level: 1, change: null });
  });
});
