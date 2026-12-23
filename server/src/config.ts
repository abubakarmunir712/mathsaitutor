import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { z } from 'zod';

// One .env at the repo root (or server/.env); in Docker the vars come from the environment.
for (const p of [resolve(import.meta.dirname, '../../.env'), resolve(import.meta.dirname, '../.env')]) {
  if (existsSync(p)) {
    process.loadEnvFile(p);
    break;
  }
}

const int = (def: number) => z.coerce.number().int().default(def);

const schema = z.object({
  NODE_ENV: z.string().default('development'),
  PORT: int(4000),
  CLIENT_URL: z.string().default('http://localhost:5180'),
  DATABASE_URL: z.string().min(1),
  JWT_SECRET: z.string().min(16),
  JWT_EXPIRES_IN: z.string().default('7d'),
  GEMINI_API_KEY: z.string().default(''),
  GEMINI_MODEL: z.string().default('gemini-3.5-flash-lite'),
  AI_TIMEOUT_MS: int(45000),
  AI_DAILY_CAP: int(60),
  CREDIT_COST_TUTOR: int(1),
  CREDIT_COST_CHECKER: int(3),
  // A tutor question sent as a photo (read once, then the conversation continues as text)
  CREDIT_COST_TUTOR_PHOTO: int(1),
  // Gemini image tokenisation: "medium" reads handwriting well at about a quarter of "high"'s tokens
  AI_IMAGE_RESOLUTION: z.enum(['low', 'medium', 'high']).default('medium'),
  PAYSTACK_SECRET_KEY: z.string().default(''),
  PAYSTACK_PUBLIC_KEY: z.string().default(''),
  // Paystack signs webhooks with the secret key; set this only if yours differs.
  PAYSTACK_WEBHOOK_SECRET: z.string().default(''),
  // First admin, created at startup when no admin exists yet (see seed/first-run.ts)
  ADMIN_NAME: z.string().trim().default('Administrator'),
  ADMIN_EMAIL: z.string().trim().toLowerCase().default(''),
  ADMIN_PASSWORD: z.string().default(''),
  // Transactional email (verification and password reset) via Resend. Without a key the links are printed to the log (development only).
  RESEND_API_KEY: z.string().default(''),
  MAIL_FROM: z.string().trim().default(''),
  // "Continue with Google" (OAuth). Both set = the button appears. Redirect URI to register: CLIENT_URL + /api/auth/google/callback
  GOOGLE_CLIENT_ID: z.string().trim().default(''),
  GOOGLE_CLIENT_SECRET: z.string().trim().default(''),
  MAX_UPLOAD_MB: int(4),
  RATE_LIMIT_PER_MIN: int(30),
  AI_RATE_LIMIT_PER_MIN: int(8),
  // Mastery thresholds
  WEAK_BELOW: z.coerce.number().default(0.5),
  STRONG_FROM: z.coerce.number().default(0.75),
  MIN_ATTEMPTS: int(3),
  RETEST_PASS_MARK: z.coerce.number().default(0.7),
  DIAGNOSTIC_QUESTIONS: int(20),
  RETEST_QUESTIONS: int(6),
});

// In production a half-configured server must refuse to start, with a message that says what to fix.
const checked = schema
  .superRefine((v, ctx) => {
    const bad = (path: string, message: string) => ctx.addIssue({ code: 'custom', path: [path], message });
    if (v.ADMIN_EMAIL && !v.ADMIN_PASSWORD) bad('ADMIN_PASSWORD', 'is required when ADMIN_EMAIL is set');
    if (v.ADMIN_PASSWORD && v.ADMIN_PASSWORD.length < 10) bad('ADMIN_PASSWORD', 'must be at least 10 characters');
    if (!!v.GOOGLE_CLIENT_ID !== !!v.GOOGLE_CLIENT_SECRET) bad('GOOGLE_CLIENT_SECRET', 'and GOOGLE_CLIENT_ID must be set together');
    if (v.NODE_ENV !== 'production') return;
    if (v.JWT_SECRET.length < 32) bad('JWT_SECRET', 'must be at least 32 characters in production (generate one with: openssl rand -hex 32)');
    if (!v.CLIENT_URL.startsWith('https://')) bad('CLIENT_URL', 'must start with https:// in production');
    if (!v.RESEND_API_KEY) bad('RESEND_API_KEY', 'is required in production (students confirm their email and reset passwords by email)');
    if (!v.MAIL_FROM) bad('MAIL_FROM', 'is required in production, e.g. no-reply@yourdomain.com');
    if (!v.GEMINI_API_KEY) bad('GEMINI_API_KEY', 'is required in production');
  })
  .safeParse(process.env);

if (!checked.success) {
  console.error('Invalid configuration. Fix these in .env and start again:');
  for (const i of checked.error.issues) console.error(`  - ${i.path.join('.')}: ${i.message}`);
  process.exit(1);
}

export const config = checked.data;
export const isProd = config.NODE_ENV === 'production';
