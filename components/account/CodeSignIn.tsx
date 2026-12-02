'use client';

import { useEffect, useRef, useState } from 'react';
import { Mail } from 'lucide-react';
import { ctaClassName } from '@/components/browse/tokens';

/**
 * Sign in with an e-mailed six-digit code (renter accounts, 2026-12-02). No passwords. Two steps:
 * the address, then the code. With `lockedEmail` (the booking flow) the address is already known,
 * so the code is sent straight away and only the code is asked for. In the demo the code is shown
 * on screen, since the demo sends no e-mail.
 */
export function CodeSignIn({ lockedEmail, onVerified, intro }: { lockedEmail?: string; onVerified: (email: string) => void; intro?: string }) {
  const [email, setEmail] = useState(lockedEmail ?? '');
  const [step, setStep] = useState<'email' | 'code'>(lockedEmail ? 'code' : 'email');
  const [code, setCode] = useState('');
  const [demoCode, setDemoCode] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [resendIn, setResendIn] = useState(0);
  const codeInput = useRef<HTMLInputElement>(null);
  const sentFor = useRef<string | null>(null);

  useEffect(() => {
    if (resendIn <= 0) return;
    const t = setTimeout(() => setResendIn((s) => s - 1), 1000);
    return () => clearTimeout(t);
  }, [resendIn]);

  const send = async (address: string) => {
    setBusy(true);
    setError('');
    try {
      const res = await fetch('/api/account/code', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email: address }) });
      const body = (await res.json().catch(() => ({}))) as { error?: string; demoCode?: string };
      if (!res.ok) throw new Error(body.error ?? 'The code could not be sent. Try again.');
      sentFor.current = address;
      setDemoCode(body.demoCode ?? null);
      setStep('code');
      setCode('');
      setResendIn(30);
      setTimeout(() => codeInput.current?.focus(), 50);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'The code could not be sent. Try again.');
    } finally {
      setBusy(false);
    }
  };

  // The booking flow already knows the address: send at once, once.
  useEffect(() => {
    if (lockedEmail && sentFor.current !== lockedEmail) void send(lockedEmail);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- send once per locked address
  }, [lockedEmail]);

  const verify = async (value: string) => {
    if (busy || value.length !== 6) return;
    setBusy(true);
    setError('');
    try {
      const res = await fetch('/api/account/verify', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email, code: value }) });
      const body = (await res.json().catch(() => ({}))) as { error?: string; email?: string };
      if (!res.ok) throw new Error(body.error ?? 'That code is not right. Check it and try again.');
      onVerified(body.email ?? email);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'That code is not right. Check it and try again.');
      setCode('');
      codeInput.current?.focus();
    } finally {
      setBusy(false);
    }
  };

  const field = 'w-full rounded-2xl border border-line bg-surface px-4 py-3.5 text-body-lg text-ink outline-none transition placeholder:text-faint/[.85] hover:border-line2 focus:border-gold focus-visible:ring-2 focus-visible:ring-gold/40 [color-scheme:dark]';
  const button = `w-full rounded-full px-5 py-4 text-body-lg font-semibold disabled:cursor-not-allowed disabled:opacity-45 ${ctaClassName}`;

  if (step === 'email') {
    return (
      <form onSubmit={(event) => { event.preventDefault(); void send(email.trim()); }} noValidate>
        {intro && <p className="text-body leading-6 text-muted">{intro}</p>}
        <label className="mt-5 block">
          <span className="text-body-sm text-faint">E-mail</span>
          <input type="email" value={email} onChange={(event) => setEmail(event.target.value)} autoComplete="email" inputMode="email" placeholder="you@example.com" className={`mt-1.5 ${field}`} aria-invalid={error ? true : undefined} />
        </label>
        {error && <p role="alert" className="mt-2 text-body-sm leading-5 text-danger">{error}</p>}
        <button type="submit" disabled={busy || !email.trim()} className={`mt-5 ${button}`}>{busy ? 'Sending…' : 'Send code'}</button>
        <p className="mt-3 text-center text-body-sm text-faint">We e-mail you a six-digit code. No password needed.</p>
      </form>
    );
  }

  return (
    <form onSubmit={(event) => { event.preventDefault(); void verify(code); }} noValidate>
      <div className="flex items-start gap-3">
        <span aria-hidden className="grid h-10 w-10 shrink-0 place-items-center rounded-full border border-line bg-surface2 text-ink"><Mail size={18} strokeWidth={1.7} /></span>
        <p className="text-body leading-6 text-muted">Enter the code we sent to <span className="break-all text-ink">{email}</span>.</p>
      </div>
      <label className="mt-5 block">
        <span className="sr-only">Six-digit code</span>
        <input
          ref={codeInput}
          value={code}
          onChange={(event) => {
            const next = event.target.value.replace(/\D/g, '').slice(0, 6);
            setCode(next);
            if (next.length === 6) void verify(next);
          }}
          inputMode="numeric"
          autoComplete="one-time-code"
          pattern="\d{6}"
          maxLength={6}
          placeholder="000000"
          aria-invalid={error ? true : undefined}
          className={`${field} text-center text-[2rem] font-semibold tabular-nums tracking-[0.45em] placeholder:tracking-[0.45em]`}
        />
      </label>
      {demoCode && (
        <div className="mt-3 flex items-center justify-between gap-3 rounded-2xl border border-gold/30 bg-gold/10 px-4 py-3">
          <p className="text-body-sm leading-5 text-ink">Demo: no e-mail is sent. Your code is <span className="font-semibold tabular-nums">{demoCode}</span>.</p>
          <button type="button" onClick={() => { setCode(demoCode); void verify(demoCode); }} className="shrink-0 text-body-sm font-semibold text-gold">Fill it in</button>
        </div>
      )}
      {error && <p role="alert" className="mt-2 text-body-sm leading-5 text-danger">{error}</p>}
      <button type="submit" disabled={busy || code.length !== 6} className={`mt-5 ${button}`}>{busy ? 'Checking…' : 'Confirm'}</button>
      <div className="mt-4 flex items-center justify-between gap-3 text-body-sm">
        {!lockedEmail ? (
          <button type="button" onClick={() => { setStep('email'); setError(''); }} className="text-muted underline decoration-line underline-offset-4 hover:text-ink">Use a different e-mail</button>
        ) : <span />}
        <button type="button" disabled={resendIn > 0 || busy} onClick={() => void send(email)} className="text-muted underline decoration-line underline-offset-4 hover:text-ink disabled:no-underline disabled:opacity-60">
          {resendIn > 0 ? `Send a new code in ${resendIn}s` : 'Send a new code'}
        </button>
      </div>
    </form>
  );
}
