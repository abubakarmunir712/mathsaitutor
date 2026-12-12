import { config } from '../config.js';

export const MIN_LEVEL = 1;
export const MAX_LEVEL = 3;
export const LEVEL_NAMES: Record<number, string> = { 1: 'Warm-up', 2: 'Standard', 3: 'Challenge' };

export interface RecentAnswer {
  difficulty: number;
  correct: boolean;
}

/** Starting level from overall topic mastery (null = never tested). */
export function baseLevel(masteryScore: number | null): number {
  if (masteryScore === null || masteryScore < config.WEAK_BELOW) return 1;
  if (masteryScore < config.STRONG_FROM) return 2;
  return 3;
}

/**
 * Difficulty of the next practice question. `recent` is this topic's practice answers,
 * oldest first. Two right in a row at the current level moves up; a wrong answer moves
 * down one level, so students are stretched without being left stuck.
 */
export function nextLevel(masteryScore: number | null, recent: RecentAnswer[]): { level: number; change: 'up' | 'down' | null } {
  const last = recent.at(-1);
  if (!last) return { level: baseLevel(masteryScore), change: null };
  const current = clamp(last.difficulty);
  if (!last.correct) {
    const level = clamp(current - 1);
    return { level, change: level < current ? 'down' : null };
  }
  const prev = recent.at(-2);
  if (prev?.correct && prev.difficulty >= current) {
    const level = clamp(current + 1);
    return { level, change: level > current ? 'up' : null };
  }
  return { level: current, change: null };
}

const clamp = (n: number) => Math.min(MAX_LEVEL, Math.max(MIN_LEVEL, n));
