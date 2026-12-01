'use client';

import type { ReactNode } from 'react';
import { CheckCircle2 } from 'lucide-react';
import { HTitle, Money } from '../BookingChrome';
import { microLabelClassName, stickyBarClassName } from '@/components/browse/tokens';
import { CookieControls } from '@/components/analytics/CookieControls';

export function StepHeader({ eyebrow, title, sub }: { eyebrow: string; title: string; sub?: string }) {
  return (
    <div className="mb-4">
      <div className={`${microLabelClassName} text-faint`}>{eyebrow}</div>
      <HTitle className="mt-2">{title}</HTitle>
      {sub && <p className="mt-2 text-body-sm leading-5 text-muted">{sub}</p>}
    </div>
  );
}

export function ScreenShell({ children, stickySafe = true }: { children: ReactNode; stickySafe?: boolean }) {
  return (
    <div
      // min-h-0 is load-bearing: without it this flex child grows to its
      // content instead of scrolling, pushing the "sticky" footer below the
      // fold on long steps (review/pay).
      className={`min-h-0 flex-1 overflow-y-auto px-4 pt-2 [scrollbar-width:none] ${stickySafe ? 'pb-5' : 'pb-20'} overscroll-y-contain animate-step-in`}
      style={{ fontFamily: 'var(--font-drive-inter), system-ui, sans-serif' }}
    >
      {children}
    </div>
  );
}

export function Sticky({ children }: { children: ReactNode }) {
  return (
    <div data-chrome="pinned-bar" className={stickyBarClassName}>
      <CookieControls />
      <div className="space-y-3">{children}</div>
    </div>
  );
}

/**
 * The running total in the Dates bar: a hairline row, the gold on the figure, not the frame
 * (MP-16, D2). Its rule separates it from the cookie row above. When that row renders nothing
 * (before hydration, or no row on this host) the wrapper it sits in becomes the bar's first
 * child, and the rule and its padding drop so the bar's own border is the only line.
 */
export function RunningTotalCard({
  label,
  detail,
  amountCents,
}: {
  label: string;
  detail?: string;
  amountCents: number;
}) {
  return (
    <div className="border-t border-line pt-2 [:first-child>&]:border-t-0 [:first-child>&]:pt-0">
      <div className="flex items-baseline justify-between gap-3">
        <div className="min-w-0">
          <div className="truncate text-body-sm font-medium text-ink">{label}</div>
          {detail && <div className="mt-1 text-label text-muted">{detail}</div>}
        </div>
        <span className="text-gold"><Money cents={amountCents} large /></span>
      </div>
    </div>
  );
}

/**
 * One pinned row, the booking-app pattern renters already know: what they are agreeing to on
 * the left, the one action on the right. Replaces the stacked total card + full-width button
 * on the flow's steps, which took two rows of the phone's pinned bar. The hairline rule follows
 * RunningTotalCard's: it separates the row from the cookie row above and drops when that row
 * renders nothing.
 */
export function PinnedRow({ summary, children }: { summary: ReactNode; children: ReactNode }) {
  return (
    <div data-chrome="pinned-row" className="flex items-center gap-4 border-t border-line pt-3 [:first-child>&]:border-t-0 [:first-child>&]:pt-0">
      <div className="min-w-0 flex-1">{summary}</div>
      <div className="w-[48%] shrink-0">{children}</div>
    </div>
  );
}

/**
 * The left half of a PinnedRow. With an amount: the trip total in gold and a caption (the
 * dates). Pending: a quiet bar where the figure will land, so nothing jumps. Otherwise a
 * prompt (title + caption). The figure passed in must be one the renter can rely on — the
 * server quote in live mode — never a daily rate multiplied up in the browser.
 */
export function BarSummary({ amountCents, pending = false, title, caption }: { amountCents?: number; pending?: boolean; title?: string; caption?: string }) {
  return (
    <div className="min-w-0" aria-live="polite">
      {amountCents != null ? (
        <div className="flex items-baseline gap-1.5">
          {/* 22px, not Money's 28px: the figure must fit beside the button on a 320px phone. */}
          <span className="text-title font-medium text-gold"><Money cents={amountCents} /></span>
          <span className="text-label text-muted">total</span>
        </div>
      ) : pending ? (
        <div className="flex h-[1.86rem] items-center"><span className="sr-only">Getting your total…</span><span aria-hidden className="animate-shimmer h-5 w-28 rounded bg-surface2" /></div>
      ) : title ? (
        <div className="truncate text-body font-medium text-ink">{title}</div>
      ) : null}
      {caption && <div className="mt-0.5 truncate text-label text-muted">{caption}</div>}
    </div>
  );
}

/**
 * Shown in place of money when the server quote is pending or unavailable.
 * Deliberately renders no figures: a stale or invented number that looks
 * plausible is worse than an honest absence, because the renter would agree
 * to it.
 */
export function QuoteNotice({
  pending,
  message,
  onRetry,
}: {
  pending?: boolean;
  message?: string;
  onRetry?: () => void;
}) {
  if (pending) {
    return (
      <div className="mt-4 rounded-xl border border-line bg-surface p-4" aria-busy="true">
        <div className="text-body font-medium text-ink">Confirming final pricing…</div>
        <p className="mt-1 text-body-sm leading-5 text-faint">Checking today&apos;s rate and availability with the operator.</p>
        <div className="mt-4 space-y-2">
          {[0, 1, 2].map((row) => (
            <div key={row} className="flex items-center justify-between gap-4">
              <div className="animate-shimmer h-3 w-1/2 rounded bg-surface2" />
              <div className="animate-shimmer h-3 w-16 rounded bg-surface2" />
            </div>
          ))}
        </div>
      </div>
    );
  }
  return (
    <div className="mt-4 rounded-xl border border-danger/45 bg-danger/10 p-4">
      <div className="text-body font-medium text-danger">We couldn&apos;t confirm final pricing</div>
      <p className="mt-1 text-body-sm leading-5 text-ink">{message ?? 'Please try again in a moment.'}</p>
      {onRetry && (
        <button type="button" onClick={onRetry} className="mt-3 rounded-lg border border-danger/45 px-4 py-2 text-body-sm font-semibold text-ink">
          Try again
        </button>
      )}
    </div>
  );
}

/**
 * Damage-deposit disclosure (FINAL decision, docs/rent/DECISION_MEMO_DEPOSIT_HOLD.md
 * 2026-07-26). Exotiq never touches the deposit: no hold, no charge, no card on
 * file, no Stripe object. The renter settles it with the operator at pickup, by
 * whatever method that operator accepts — which is the point, since keeping it
 * offline is what lets operators take methods a card-only flow would exclude.
 *
 * Quotes NO amount, by design. Operators set and vary their own figures, so a
 * number here is a promise Exotiq cannot keep and would be argued back at us
 * when the counter asks for something different.
 *
 * Rendered UNCONDITIONALLY, not gated on a value. The previous card was gated on
 * `depositHoldCents > 0`, so the moment the backend started returning 0 the whole
 * disclosure silently vanished — leaving renters to discover a five-figure
 * deposit at handoff with no warning. Verified that had already happened in
 * production. An expectation this consequential must not hinge on a number.
 *
 * Still names the operator but does not contrast them against Exotiq: the pilot
 * tenant is itself called "Drive Exotiq", which turned "not Exotiq" phrasing
 * into "Drive Exotiq, not Exotiq".
 */
export function DepositDisclosure({ operatorName }: { operatorName: string }) {
  return (
    <div className="mt-4 rounded-xl border border-dashed border-dim2 bg-field p-4 text-body">
      <div className="text-ink">Damage deposit at pickup</div>
      <p className="mt-2 text-body-sm leading-5 text-faint">
        {operatorName} collects a refundable deposit at pickup. Amount and accepted methods
        vary by operator. Separate from your Exotiq total — collected by the operator at pickup.
      </p>
    </div>
  );
}

export function VerifiedPill() {
  return <CheckCircle2 size={20} className="text-verified" />;
}
