import { z } from 'zod';

export interface SignupPolicy {
  mode: 'all' | 'only';
  allowed: string[];
}

const DOMAIN = /^[a-z0-9]([a-z0-9-]*[a-z0-9])?(\.[a-z0-9]([a-z0-9-]*[a-z0-9])?)+$/;
const ADDRESS = /^[^@\s]+@[a-z0-9]([a-z0-9-]*[a-z0-9])?(\.[a-z0-9]([a-z0-9-]*[a-z0-9])?)+$/;

/** "@Gmail.com", "gmail.com" and " GMAIL.COM " are the same entry; a full address is kept as is. */
export const normaliseEntry = (raw: string) => raw.trim().toLowerCase().replace(/^@/, '');

export const signupPolicySchema = z
  .object({
    mode: z.enum(['all', 'only']),
    allowed: z
      .array(z.string().transform(normaliseEntry))
      .max(200)
      .transform((a) => [...new Set(a.filter(Boolean))]),
  })
  .superRefine((v, ctx) => {
    v.allowed.forEach((e, i) => {
      if (!DOMAIN.test(e) && !ADDRESS.test(e)) ctx.addIssue({ code: 'custom', path: ['allowed', i], message: `"${e}" is not a domain like gmail.com or an email address` });
    });
    if (v.mode === 'only' && v.allowed.length === 0) ctx.addIssue({ code: 'custom', path: ['allowed'], message: 'Add at least one domain, or choose "Anyone can sign up". An empty list would block everyone.' });
  });

export function emailAllowed(email: string, policy: SignupPolicy) {
  if (policy.mode === 'all') return true;
  const e = email.trim().toLowerCase();
  const domain = e.slice(e.lastIndexOf('@') + 1);
  return policy.allowed.some((a) => (a.includes('@') ? a === e : a === domain));
}

/** For the message a student sees when their email isn't accepted. */
export const describeAllowed = (allowed: string[]) =>
  allowed
    .slice(0, 5)
    .map((a) => (a.includes('@') ? a : `@${a}`))
    .join(', ') + (allowed.length > 5 ? ' …' : '');
