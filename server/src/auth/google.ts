import { HttpStatus } from '@nestjs/common';
import { config } from '../config.js';
import { AppError } from '../common/errors.js';

export const googleEnabled = () => !!config.GOOGLE_CLIENT_ID && !!config.GOOGLE_CLIENT_SECRET;

/** The address Google sends the student back to. It must be listed under "Authorised redirect URIs" in Google Cloud. */
export const googleRedirectUri = () => `${config.CLIENT_URL.replace(/\/$/, '')}/api/auth/google/callback`;

export interface GoogleProfile {
  sub: string;
  email: string;
  name: string;
}

export function googleAuthUrl(state: string) {
  const q = new URLSearchParams({
    client_id: config.GOOGLE_CLIENT_ID,
    redirect_uri: googleRedirectUri(),
    response_type: 'code',
    scope: 'openid email profile',
    state,
    prompt: 'select_account',
  });
  return `https://accounts.google.com/o/oauth2/v2/auth?${q}`;
}

const fail = (message: string) => new AppError(HttpStatus.BAD_GATEWAY, 'google_failed', message);

/** Trade the one-time code for the student's Google profile. Both calls go straight to Google over HTTPS. */
export async function googleProfile(code: string): Promise<GoogleProfile> {
  const tokenRes = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      code,
      client_id: config.GOOGLE_CLIENT_ID,
      client_secret: config.GOOGLE_CLIENT_SECRET,
      redirect_uri: googleRedirectUri(),
      grant_type: 'authorization_code',
    }),
    signal: AbortSignal.timeout(15_000),
  });
  if (!tokenRes.ok) throw fail('Google would not confirm the sign-in. Please try again.');
  const { access_token } = (await tokenRes.json()) as { access_token?: string };
  if (!access_token) throw fail('Google would not confirm the sign-in. Please try again.');
  const infoRes = await fetch('https://openidconnect.googleapis.com/v1/userinfo', {
    headers: { Authorization: `Bearer ${access_token}` },
    signal: AbortSignal.timeout(15_000),
  });
  if (!infoRes.ok) throw fail('Could not read your Google profile. Please try again.');
  const info = (await infoRes.json()) as { sub?: string; email?: string; email_verified?: boolean; name?: string };
  if (!info.sub || !info.email) throw fail('Google did not share an email address.');
  if (info.email_verified !== true) throw new AppError(HttpStatus.FORBIDDEN, 'google_unverified', 'That Google email is not verified.');
  return { sub: info.sub, email: info.email.trim().toLowerCase(), name: (info.name ?? info.email.split('@')[0]).slice(0, 80) };
}
