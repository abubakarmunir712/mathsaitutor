import type { ClassLevel } from '../generated/prisma/client.js';

const ORDER: ClassLevel[] = ['JSS1', 'JSS2', 'JSS3', 'SS1', 'SS2', 'SS3'];

export function nextClass(c: ClassLevel): ClassLevel | null {
  return ORDER[ORDER.indexOf(c) + 1] ?? null;
}

/** Nigerian school years start in September: the most recent 1 September on or before `now`. */
export function schoolYearStart(now = new Date()): Date {
  const year = now.getUTCMonth() >= 8 ? now.getUTCFullYear() : now.getUTCFullYear() - 1;
  return new Date(Date.UTC(year, 8, 1));
}

/** True when the class was last set before this school year began and there is a class above it. */
export function movesUpDue(c: ClassLevel, classUpdatedAt: Date, now = new Date()): boolean {
  return nextClass(c) !== null && classUpdatedAt < schoolYearStart(now);
}
