import { createHmac } from 'node:crypto';
import { isValidSignature } from './paystack.js';
import { config } from '../config.js';
import { returnBaseUrl } from './payments.service.js';

describe('isValidSignature', () => {
  const body = Buffer.from(JSON.stringify({ event: 'charge.success', data: { reference: 'abc' } }));
  const sign = (b: Buffer, s: string) => createHmac('sha512', s).update(b).digest('hex');

  it('accepts a correct HMAC-SHA512 signature', () => {
    expect(isValidSignature(body, sign(body, 'sk_test_x'), 'sk_test_x')).toBe(true);
  });

  it('rejects wrong secret, tampered body, missing signature or secret', () => {
    expect(isValidSignature(body, sign(body, 'other'), 'sk_test_x')).toBe(false);
    expect(isValidSignature(Buffer.from('{}'), sign(body, 'sk_test_x'), 'sk_test_x')).toBe(false);
    expect(isValidSignature(body, undefined, 'sk_test_x')).toBe(false);
    expect(isValidSignature(body, sign(body, ''), '')).toBe(false);
  });
});

describe('returnBaseUrl', () => {
  it('returns to the tunnel or localhost the student is browsing from', () => {
    expect(returnBaseUrl('https://demo-abc.trycloudflare.com')).toBe('https://demo-abc.trycloudflare.com');
    expect(returnBaseUrl('http://localhost:5180')).toBe('http://localhost:5180');
  });
  it('ignores other origins and falls back to CLIENT_URL', () => {
    expect(returnBaseUrl('https://evil.example.com')).toBe(config.CLIENT_URL);
    expect(returnBaseUrl('not a url')).toBe(config.CLIENT_URL);
    expect(returnBaseUrl(undefined)).toBe(config.CLIENT_URL);
  });
});
