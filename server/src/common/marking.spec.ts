import { isCorrect, parseNumber } from './marking.js';

describe('marking', () => {
  it('parses common numeric answer formats', () => {
    expect(parseNumber('3/4')).toBe(0.75);
    expect(parseNumber('x = 4')).toBe(4);
    expect(parseNumber('-2.5')).toBe(-2.5);
    expect(parseNumber('1 1/2')).toBe(1.5);
    expect(parseNumber('₦1,200')).toBe(1200);
    expect(parseNumber('45°')).toBe(45);
    expect(parseNumber('12 cm')).toBe(12);
    expect(parseNumber('abc')).toBeNull();
  });

  it('marks short answers numerically', () => {
    expect(isCorrect('short_answer', '0.5', '1/2')).toBe(true);
    expect(isCorrect('short_answer', 'x=7', '7')).toBe(true);
    expect(isCorrect('short_answer', '8', '7')).toBe(false);
    expect(isCorrect('short_answer', '', '7')).toBe(false);
  });

  it('marks MCQ by option text', () => {
    expect(isCorrect('mcq', '(x+2)(x+3)', '(x + 2)(x + 3)')).toBe(true);
    expect(isCorrect('mcq', '(x+2)(x-3)', '(x + 2)(x + 3)')).toBe(false);
  });
});
