'use client';

import { useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Clock3, LockKeyhole } from 'lucide-react';
import { Money } from './BookingChrome';
import { ChargeLines } from './ChargeLines';
import { paymentCountdownLabel, paymentWindowState } from '@/domain/booking/payment';
import { postRenterCheckout } from '@/domain/booking/rpcClient';
import { getBookingConfirmation } from '@/domain/booking/service';
import { ctaClassName, serifStyle } from '@/components/browse/tokens';
// TODO(PROTECT_ENABLED): see domain/booking/protect.ts. The Protect line (ChargeLines) and the statement's "and protection" show only when this booking carries a Protect charge.

const CONFIRM_POLL_MS = 3000;
const CONFIRM_POLL_MAX = 40; // ~2 minutes of webhook grace

/** A note under the card: a heads-up (warn) or a failure that blocks the renter (danger). */
type Notice = { kind: 'warn' | 'danger'; text: string };

/**
 * M6b: the pay surface on the confirmation page for approved
 * (pending_payment) bookings. Renders only when payment_due_at is present —
 * which is also the staging gate: against a pre-M6b backend the field is
 * absent and this card never mounts.
 */
export function PaymentCard({
  bookingRef,
  accessToken,
  dueAtIso,
  rentalCents,
  platformFeeCents,
  protectionTotalCents,
  stateFeeCents = 0,
  processingFeeCents = 0,
  operatorTaxCents = 0,
  operatorTaxLabel,
  operatorName,
  demoPaidHref,
}: {
  bookingRef: string;
  accessToken: string;
  dueAtIso: string;
  rentalCents: number;
  platformFeeCents: number;
  protectionTotalCents: number;
  /** The Exotiq leg has four components. Defaulting these to 0 is safe only
   * because the backend returns 0 for bookings predating the fee columns —
   * for anything newer, omitting them under-quotes the renter. */
  stateFeeCents?: number;
  processingFeeCents?: number;
  /** Operator tax — INSIDE rentalCents (the operator-leg snapshot). Displayed
   * as its own line; never added to the total again (T-11). */
  operatorTaxCents?: number;
  operatorTaxLabel?: string;
  operatorName: string;
  /** Demo 2026-12-02, mock mode only: where "Pay" goes instead of Stripe (the same booking, paid). */
  demoPaidHref?: string;
}) {
  const router = useRouter();
  const [starting, setStarting] = useState(false);
  const [finalizing, setFinalizing] = useState(false);
  const [notice, setNotice] = useState<Notice | undefined>();
  const [nowMs, setNowMs] = useState(() => Date.now());
  const pollTimer = useRef<ReturnType<typeof setInterval> | null>(null);

  // Must equal what rent-checkout charges as the Exotiq leg, which is all four
  // snapshot columns. Summing only two showed "Total due $1,224" on a booking
  // that charged $1,258.70 — verified live on BK-03459.
  const exotiqCents = platformFeeCents + protectionTotalCents + stateFeeCents + processingFeeCents;
  const windowState = paymentWindowState(dueAtIso, nowMs);

  // T-4: the poll exits on ANY post-payment movement — paid_at set, or the
  // status leaving pending_payment (confirmed, active, even an operator edit
  // back to pending_documents). The old exit condition was status ===
  // 'confirmed' only, so every other landing state spun the poll to its cap
  // and then showed a promise ("this page will update automatically") that
  // nothing kept.
  const startConfirmPoll = () => {
    if (pollTimer.current) return; // one poll, however many entry points
    let polls = 0;
    pollTimer.current = setInterval(async () => {
      polls += 1;
      if (polls > CONFIRM_POLL_MAX) {
        if (pollTimer.current) clearInterval(pollTimer.current);
        pollTimer.current = null;
        setNotice({ kind: 'warn', text: 'Payment received — confirmation is taking a little longer than usual. Your payment is safe; reopen your booking link in a minute to see the receipt.' });
        return;
      }
      try {
        const lookup = await getBookingConfirmation(bookingRef, accessToken);
        if (lookup && !('restricted' in lookup) && lookup.live && (lookup.live.paidAt || lookup.live.status !== 'pending_payment')) {
          if (pollTimer.current) clearInterval(pollTimer.current);
          // Review note: never leave the cleared ref truthy — the start guard
          // latches and no poll can ever run again (dev StrictMode remounts,
          // paid_at-before-status refreshes).
          pollTimer.current = null;
          router.refresh();
        }
      } catch {
        // transient — keep polling
      }
    }, CONFIRM_POLL_MS);
  };

  // Live countdown + return-from-Stripe handling.
  useEffect(() => {
    const tick = setInterval(() => setNowMs(Date.now()), 30_000);
    const params = new URLSearchParams(window.location.search);
    if (params.get('payment') === 'success') {
      // Rental captured; the webhook is finishing the Exotiq leg. Poll until
      // the booking moves, then re-render the server page as the receipt.
      setFinalizing(true);
      startConfirmPoll();
    } else if (params.get('payment') === 'cancelled') {
      setNotice({ kind: 'warn', text: 'Payment was not completed — your reservation is still held. Pick up where you left off below.' });
    }
    return () => {
      clearInterval(tick);
      if (pollTimer.current) clearInterval(pollTimer.current);
      pollTimer.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [bookingRef, accessToken, router]);

  const pay = async () => {
    if (starting) return;
    setStarting(true);
    setNotice(undefined);
    if (demoPaidHref) {
      router.push(demoPaidHref);
      return;
    }
    try {
      const { url } = await postRenterCheckout(bookingRef, accessToken);
      window.location.assign(url);
    } catch (err) {
      const code = err instanceof Error ? (err as Error & { code?: string }).code : undefined;
      if (code === 'rental_already_paid') {
        // T-4/audit: this used to strand a PAID renter on a permanent
        // "finalizing" card — no poll, no refresh, ever. Same poll as the
        // return-from-Stripe path.
        setFinalizing(true);
        startConfirmPoll();
      } else {
        setNotice({ kind: 'danger', text: err instanceof Error ? err.message : 'Payment could not be started — please try again.' });
      }
      setStarting(false);
    }
  };

  const totalCents = rentalCents + exotiqCents;
  // Demo 2026-12-02: the pay card in the new look. The same figures and the same states; the
  // two-company breakdown becomes Rental, Service fee and Total, with one sentence on the charges.
  // A Protect charge is an optional product, not part of the service fee (Terms 8.1): a booking that
  // carries one shows it on its own line (ChargeLines) and names it in the sentence (MP-30).
  if (finalizing) {
    return (
      <div className="rounded-3xl border border-line bg-surface p-5">
        <div className="flex items-center gap-3">
          <span aria-hidden className="inline-block h-2.5 w-2.5 shrink-0 animate-pulse rounded-full bg-gold" />
          <div>
            <div className="text-body-lg text-ink">Payment received. Confirming your booking.</div>
            <p className="mt-1 text-body leading-6 text-muted">This usually takes a few seconds.</p>
          </div>
        </div>
        {notice && <p className="mt-3 text-body-sm leading-5 text-muted">{notice.text}</p>}
      </div>
    );
  }

  if (windowState === 'expired') {
    return (
      <div className="rounded-3xl border border-danger/45 bg-danger/10 p-5">
        <div className="text-body-lg text-ink">The payment window has closed</div>
        <p className="mt-1 text-body leading-6 text-muted">The dates may have been released. Contact {operatorName} or book again.</p>
      </div>
    );
  }

  return (
    <div data-money="card" className="overflow-hidden rounded-3xl border border-gold/40 bg-surface shadow-[0_24px_60px_-28px_rgba(200,166,100,.35)]">
      <div className="p-5">
        <div className="flex items-start justify-between gap-3">
          <div>
            <div className="text-title-sm text-ink" style={serifStyle}>Pay to confirm</div>
            <p className="mt-1 text-body leading-6 text-muted">{operatorName} approved your request.</p>
          </div>
          <span className={`flex shrink-0 items-center gap-1.5 rounded-full px-3 py-1.5 text-body-sm ${windowState === 'urgent' ? 'bg-warn/15 text-warn' : 'bg-surface2 text-ink'}`}>
            <Clock3 size={15} aria-hidden />
            {paymentCountdownLabel(dueAtIso, nowMs)}
          </span>
        </div>
        <div className="mt-5 space-y-2.5 text-body">
          <ChargeLines
            rentalLabel={<>Rental{operatorTaxCents > 0 ? <span className="ml-1.5 text-body-sm text-faint">incl. {operatorTaxLabel ?? 'tax'}</span> : null}</>}
            rentalCents={rentalCents}
            protectionCents={protectionTotalCents}
            serviceFeeCents={platformFeeCents + stateFeeCents + processingFeeCents}
          />
        </div>
      </div>
      <div data-money="total" className="flex items-end justify-between gap-4 border-t border-line bg-surface2/60 px-5 py-4">
        <div>
          <div className="text-body text-ink">Total due</div>
          <div className="text-body-sm text-faint">Includes all fees</div>
        </div>
        <div className="text-title font-semibold tabular-nums text-gold"><Money cents={totalCents} /></div>
      </div>
      <div className="p-5 pt-4">
        <p className="text-body-sm leading-5 text-faint">Your card shows two charges: {operatorName} for the rental and EXOTIQ RENT for the service fee{protectionTotalCents > 0 && ' and protection'}.</p>
        <button
          type="button"
          onClick={pay}
          disabled={starting}
          className={`mt-4 flex w-full items-center justify-center gap-2 rounded-full px-5 py-4 text-body-lg font-semibold disabled:opacity-60 ${ctaClassName}`}
        >
          <LockKeyhole size={17} aria-hidden />
          {starting ? 'Opening secure payment…' : <>Pay <Money cents={totalCents} /> securely</>}
        </button>
        {notice && <p className={`mt-3 rounded-xl border p-3 text-body-sm leading-5 text-ink ${notice.kind === 'danger' ? 'border-danger/45 bg-danger/10' : 'border-warn/45 bg-warn/10'}`}>{notice.text}</p>}
      </div>
    </div>
  );
}
