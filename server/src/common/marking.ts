/**
 * Deterministic answer marking — no AI. MCQ answers compare by option text;
 * short answers compare numerically when possible (accepting fractions,
 * decimals, "x = 4", thousands separators, units), otherwise by normalised text.
 */

export function normaliseText(s: string) {
  return s
    .toLowerCase()
    .replace(/\\[a-z]+/g, '') // strip stray LaTeX commands
    .replace(/[\s$,{}]/g, '')
    .replace(/^[a-z]\s*=/, '')
    .replace(/\.$/, '');
}

/** Parse "3/4", "-2.5", "1 1/2", "x = 4", "₦1,200", "45°", "12 cm" into a number. */
export function parseNumber(input: string): number | null {
  let s = input
    .trim()
    .toLowerCase()
    .replace(/^[a-z]\s*=\s*/, '')
    .replace(/[₦,\s°%]|naira|cm\^?[23]?|m\^?[23]?|km|kg|units?|degrees?/g, (m) => (m.trim() === '' ? ' ' : ''))
    .trim();
  s = s.replace(/−/g, '-');
  // Mixed number: "1 1/2"
  const mixed = s.match(/^(-?\d+)\s+(\d+)\/(\d+)$/);
  if (mixed) {
    const whole = Number(mixed[1]);
    const frac = Number(mixed[2]) / Number(mixed[3]);
    return whole < 0 ? whole - frac : whole + frac;
  }
  s = s.replace(/\s+/g, '');
  const frac = s.match(/^(-?\d+(?:\.\d+)?)\/(-?\d+(?:\.\d+)?)$/);
  if (frac) {
    const d = Number(frac[2]);
    return d === 0 ? null : Number(frac[1]) / d;
  }
  if (/^-?\d*\.?\d+(e-?\d+)?$/.test(s)) return Number(s);
  return null;
}

export function isCorrect(type: 'mcq' | 'short_answer', given: string, correct: string): boolean {
  if (!given.trim()) return false;
  if (type === 'mcq') return normaliseText(given) === normaliseText(correct);
  const a = parseNumber(given);
  const b = parseNumber(correct);
  if (a !== null && b !== null) {
    const tol = Math.max(1e-6, Math.abs(b) * 1e-4);
    return Math.abs(a - b) <= tol;
  }
  return normaliseText(given) === normaliseText(correct);
}
