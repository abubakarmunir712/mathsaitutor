import { describe, expect, it } from 'vitest';
import { movesUpDue, nextClass, schoolYearStart } from './classes.js';

describe('classes', () => {
  it('moves up one class and stops at SS3', () => {
    expect(nextClass('JSS1')).toBe('JSS2');
    expect(nextClass('JSS3')).toBe('SS1');
    expect(nextClass('SS3')).toBeNull();
  });

  it('school year starts on the latest 1 September', () => {
    expect(schoolYearStart(new Date('2026-12-22')).toISOString()).toBe('2026-09-01T00:00:00.000Z');
    expect(schoolYearStart(new Date('2027-03-10')).toISOString()).toBe('2026-09-01T00:00:00.000Z');
    expect(schoolYearStart(new Date('2027-09-02')).toISOString()).toBe('2027-09-01T00:00:00.000Z');
  });

  it('asks to move up only when the class was set before this school year', () => {
    const now = new Date('2027-09-15');
    expect(movesUpDue('SS1', new Date('2026-10-01'), now)).toBe(true);
    expect(movesUpDue('SS1', new Date('2027-09-10'), now)).toBe(false);
    expect(movesUpDue('SS3', new Date('2026-10-01'), now)).toBe(false);
  });
});
