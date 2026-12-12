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
  SIGNUP_FREE_CREDITS: int(20),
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

export const config = schema.parse(process.env);
export const isProd = config.NODE_ENV === 'production';
