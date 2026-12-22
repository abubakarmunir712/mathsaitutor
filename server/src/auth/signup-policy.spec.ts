import { describe, expect, it } from 'vitest';
import { emailAllowed, signupPolicySchema } from './signup-policy.js';

describe('sign-up policy', () => {
  it('lets anyone in when the mode is all', () => {
    expect(emailAllowed('a@anything.org', { mode: 'all', allowed: [] })).toBe(true);
  });
  it('matches the domain exactly, not a lookalike or a subdomain', () => {
    const p = { mode: 'only' as const, allowed: ['gmail.com'] };
    expect(emailAllowed('Kid@Gmail.com', p)).toBe(true);
    expect(emailAllowed('kid@notgmail.com', p)).toBe(false);
    expect(emailAllowed('kid@gmail.com.evil.io', p)).toBe(false);
    expect(emailAllowed('kid@mail.gmail.com', p)).toBe(false);
  });
  it('accepts a single full address', () => {
    const p = { mode: 'only' as const, allowed: ['teacher@school.ng'] };
    expect(emailAllowed('teacher@school.ng', p)).toBe(true);
    expect(emailAllowed('other@school.ng', p)).toBe(false);
  });
  it('cleans up entries and refuses an empty allow-list or junk', () => {
    expect(signupPolicySchema.parse({ mode: 'only', allowed: ['@Gmail.com', ' gmail.com ', 'yahoo.com'] }).allowed).toEqual(['gmail.com', 'yahoo.com']);
    expect(signupPolicySchema.safeParse({ mode: 'only', allowed: [] }).success).toBe(false);
    expect(signupPolicySchema.safeParse({ mode: 'only', allowed: ['not a domain'] }).success).toBe(false);
    expect(signupPolicySchema.safeParse({ mode: 'all', allowed: [] }).success).toBe(true);
  });
});
