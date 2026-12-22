import { Injectable, Logger } from '@nestjs/common';
import { config } from '../config.js';

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

/** The one page layout every email uses: a heading, some text and a single button. */
function layout(heading: string, lines: string[], button: { label: string; url: string }, footer: string) {
  return `<div style="font-family:Arial,Helvetica,sans-serif;max-width:480px;margin:0 auto;padding:24px;color:#0f172a">
<h2 style="margin:0 0 16px">${esc(heading)}</h2>
${lines.map((l) => `<p style="font-size:16px;line-height:1.5">${esc(l)}</p>`).join('\n')}
<p style="margin:24px 0"><a href="${esc(button.url)}" style="background:#1d4ed8;color:#fff;text-decoration:none;padding:12px 20px;border-radius:8px;font-weight:bold;display:inline-block">${esc(button.label)}</a></p>
<p style="font-size:13px;color:#475569">If the button doesn't work, copy this link into your browser:<br>${esc(button.url)}</p>
<p style="font-size:13px;color:#475569">${esc(footer)}</p>
</div>`;
}

@Injectable()
export class MailService {
  private readonly log = new Logger('Mail');

  async verifyEmail(to: string, name: string, url: string) {
    await this.send(
      to,
      'Confirm your email for Maths AI Tutor',
      layout(`Welcome, ${name.split(' ')[0]}!`, ['Please confirm your email address to start learning. This link works for 24 hours.'], { label: 'Confirm my email', url }, "If you didn't create this account, you can ignore this email."),
      url,
    );
  }

  async resetPassword(to: string, name: string, url: string) {
    await this.send(
      to,
      'Reset your Maths AI Tutor password',
      layout('Reset your password', [`Hi ${name.split(' ')[0]}, we got a request to reset your password. This link works for 1 hour.`], { label: 'Choose a new password', url }, "If you didn't ask for this, you can ignore this email. Your password stays the same."),
      url,
    );
  }

  private async send(to: string, subject: string, html: string, link: string) {
    if (!config.RESEND_API_KEY) {
      // Development only (production refuses to start without a key).
      this.log.warn(`No RESEND_API_KEY: would email ${to} "${subject}": ${link}`);
      return;
    }
    const res = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: { Authorization: `Bearer ${config.RESEND_API_KEY}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ from: `Maths AI Tutor <${config.MAIL_FROM}>`, to: [to], subject, html }),
      signal: AbortSignal.timeout(15_000),
    });
    if (!res.ok) throw new Error(`Resend ${res.status}: ${(await res.text()).slice(0, 300)}`);
  }
}
