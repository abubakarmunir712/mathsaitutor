import { createHmac, timingSafeEqual } from 'node:crypto';

const BASE = 'https://api.paystack.co';

export interface PaystackTransaction {
  status: string; // 'success' | 'failed' | 'abandoned' | ...
  reference: string;
  amount: number; // kobo
  currency: string;
}

export class PaystackClient {
  constructor(private readonly secretKey: string) {}

  get configured() {
    return this.secretKey.length > 0;
  }

  private async request<T>(path: string, init: RequestInit = {}): Promise<T> {
    const res = await fetch(`${BASE}${path}`, {
      ...init,
      headers: { Authorization: `Bearer ${this.secretKey}`, 'Content-Type': 'application/json', ...init.headers },
      signal: AbortSignal.timeout(20_000),
    });
    const body = (await res.json().catch(() => ({}))) as { status?: boolean; message?: string; data?: T };
    if (!res.ok || !body.status || !body.data) throw new Error(`Paystack ${path} failed: ${res.status} ${body.message ?? ''}`);
    return body.data;
  }

  initialize(input: { email: string; amountKobo: number; reference: string; callbackUrl: string; metadata: Record<string, unknown> }) {
    return this.request<{ authorization_url: string; access_code: string; reference: string }>('/transaction/initialize', {
      method: 'POST',
      body: JSON.stringify({
        email: input.email,
        amount: input.amountKobo,
        currency: 'NGN',
        reference: input.reference,
        callback_url: input.callbackUrl,
        metadata: input.metadata,
      }),
    });
  }

  verify(reference: string) {
    return this.request<PaystackTransaction>(`/transaction/verify/${encodeURIComponent(reference)}`);
  }
}

/** Paystack signs the raw webhook body with HMAC-SHA512 using the secret key. */
export function isValidSignature(rawBody: Buffer, signature: string | undefined, secret: string) {
  if (!signature || !secret) return false;
  const expected = createHmac('sha512', secret).update(rawBody).digest('hex');
  const a = Buffer.from(expected, 'hex');
  const b = Buffer.from(signature, 'hex');
  return a.length === b.length && timingSafeEqual(a, b);
}
