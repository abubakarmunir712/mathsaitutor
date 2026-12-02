import type { z } from 'zod';
import { badRequest } from './errors.js';

/** Parse untrusted input with zod; throws a 400 with a readable message. */
export function validate<T extends z.ZodType>(schema: T, input: unknown): z.infer<T> {
  const result = schema.safeParse(input);
  if (!result.success) {
    const issue = result.error.issues[0];
    const path = issue.path.length ? `${issue.path.join('.')}: ` : '';
    throw badRequest(`${path}${issue.message}`, 'validation_error');
  }
  return result.data;
}
