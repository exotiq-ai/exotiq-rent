'use client';

import { useEffect, useRef } from 'react';
import { X } from 'lucide-react';
import { CodeSignIn } from './CodeSignIn';
import { serifStyle } from '@/components/browse/tokens';

/**
 * The booking flow's e-mail check (renter accounts, 2026-12-02): before Review, a renter who is not
 * signed in with this address confirms it with a six-digit code. That signs them in, so the next
 * booking skips it, and a mistyped address is caught before the request is sent.
 */
export function VerifyEmailSheet({ email, onVerified, onClose }: { email: string; onVerified: (email: string) => void; onClose: () => void }) {
  const close = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);
  return (
    <div className="fixed inset-0 z-[70] flex items-end justify-center bg-black/70 backdrop-blur-sm lg:items-center" role="dialog" aria-modal="true" aria-labelledby="verify-email-title">
      <div className="w-full max-w-[480px] animate-rise-in rounded-t-3xl border border-line bg-panel p-6 pb-[max(1.5rem,env(safe-area-inset-bottom))] lg:rounded-3xl">
        <div className="flex items-start justify-between gap-4">
          <div>
            <h2 id="verify-email-title" className="text-title text-ink" style={serifStyle}>Confirm your e-mail</h2>
            <p className="mt-1 text-body leading-6 text-muted">So your confirmation and payment link reach you. It also signs you in for next time.</p>
          </div>
          <button ref={close} type="button" onClick={onClose} aria-label="Close" className="grid h-10 w-10 shrink-0 place-items-center rounded-full text-muted transition hover:bg-surface hover:text-ink">
            <X size={20} />
          </button>
        </div>
        <div className="mt-5">
          <CodeSignIn lockedEmail={email} onVerified={onVerified} />
        </div>
      </div>
    </div>
  );
}
