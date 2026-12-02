/**
 * The sign-in code e-mail (2026-12-02), in the next-generation look: one typeface, no small
 * capitals, the code large. Transactional, so no unsubscribe link. Logged like every renter mail.
 */
import { rentersFromEmail, rentersReplyTo, resendApiKey } from '@/domain/renters/config';
import { logEmail } from '@/domain/renters/store';
import { CODE_MINUTES } from './config';

const FONT = "Inter,-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif";

export async function sendCodeEmail(to: string, code: string): Promise<void> {
  const html = `<!doctype html><html><body style="margin:0;background:#06070a;" bgcolor="#06070a">
<div style="display:none;max-height:0;overflow:hidden;">${code} is your Drive Exotiq code. It works for ${CODE_MINUTES} minutes.</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#06070a;"><tr><td align="center" style="padding:32px 16px;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:520px;background:#0D0F14;border:1px solid #2A2E3A;border-radius:24px;">
<tr><td style="padding:28px 32px 0;font-family:${FONT};font-size:17px;font-weight:600;color:#F4F6F9;">Drive Exotiq</td></tr>
<tr><td style="padding:20px 32px 0;font-family:${FONT};font-size:28px;line-height:34px;font-weight:600;color:#F4F6F9;">Your sign-in code</td></tr>
<tr><td style="padding:10px 32px 0;font-family:${FONT};font-size:16px;line-height:24px;color:#E1E4EA;">Enter this code to confirm your e-mail address.</td></tr>
<tr><td style="padding:24px 32px 0;"><div style="font-family:${FONT};font-size:40px;line-height:48px;font-weight:600;letter-spacing:10px;color:#C8A664;">${code}</div></td></tr>
<tr><td style="padding:20px 32px 28px;font-family:${FONT};font-size:14px;line-height:21px;color:#B9BFCC;">It works for ${CODE_MINUTES} minutes. If you did not ask for it, you can ignore this e-mail.</td></tr>
</table></td></tr></table></body></html>`;
  const text = `Your Drive Exotiq code: ${code}\n\nIt works for ${CODE_MINUTES} minutes. If you did not ask for it, you can ignore this e-mail.`;
  const res = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: { Authorization: `Bearer ${resendApiKey()}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ from: rentersFromEmail(), to: [to], reply_to: rentersReplyTo(), subject: `${code} is your Drive Exotiq code`, html, text }),
    cache: 'no-store',
  });
  if (!res.ok) {
    await logEmail({ kind: 'login_code', to_email: to, status: 'failed', error: `${res.status}` }).catch(() => undefined);
    throw new Error(`resend ${res.status}`);
  }
  const data = (await res.json().catch(() => ({}))) as { id?: string };
  await logEmail({ kind: 'login_code', to_email: to, provider_id: data.id ?? null }).catch(() => undefined);
}
