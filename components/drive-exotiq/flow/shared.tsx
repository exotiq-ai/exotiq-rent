'use client';

import { useEffect, useRef, type ReactNode } from 'react';
import { CheckCircle2 } from 'lucide-react';
import { HTitle, Money } from '../BookingChrome';
import { stickyBarClassName } from '@/components/browse/tokens';
import { CookieControls } from '@/components/analytics/CookieControls';

export function StepHeader({ eyebrow, title, sub }: { eyebrow: string; title: string; sub?: string }) {
  return (
    <div className="mb-4">
      {/* Read out before the title, not drawn: the progress bar above already shows the step. */}
      <div className="sr-only">{eyebrow}</div>
      <HTitle>{title}</HTitle>
      {sub && <p className="mt-2 text-body-sm leading-5 text-muted">{sub}</p>}
    </div>
  );
}

export function ScreenShell({ children, stickySafe = true }: { children: ReactNode; stickySafe?: boolean }) {
  // Below 1024px: is there too little room left for the step once the header, the progress and
  // the action bar under this shell have taken theirs? A short window answers that with a media
  // query. Large text changes no media query on a phone but makes the bar and header taller, so
  // this measures instead: with less room than 260px or 45% of the window, whichever is more, the
  // booking frame is marked `data-cramped` and
  // takes the same un-pinned layout (the page scrolls; the bar stays the last thing in it).
  // The bar's height changes with what it says (a prompt, then a total), and at very large text the
  // window's own measure differs a little between the two layouts. So the two directions have
  // different limits: once the page scrolls, it goes back to a pinned bar only with a clear 120px
  // to spare. Without that the layout flipped under the renter between one tap and the next.
  const shell = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const box = shell.current;
    const frame = box?.closest<HTMLElement>('[data-flow-frame]');
    const stepBox = box?.parentElement;
    if (!box || !frame || !stepBox) return;
    const measure = () => {
      const bar = box.nextElementSibling instanceof HTMLElement ? box.nextElementSibling : null;
      const wide = window.matchMedia('(min-width: 1024px)').matches;
      // The bar is measured with a quarter more than its present height: its words change as days
      // are chosen (a prompt, then a longer prompt, then a total), and at large text the longer
      // ones wrap. Deciding from the bar as first painted left a step 3px inside the limit, which
      // then switched layout on the renter's first tap.
      const barRoom = bar ? bar.offsetHeight * 1.25 : 0;
      const limit = Math.max(260, window.innerHeight * 0.45) + (frame.hasAttribute('data-cramped') ? 120 : 0);
      frame.toggleAttribute('data-cramped', !wide && window.innerHeight - stepBox.offsetTop - barRoom < limit);
    };
    // Decided when the step is first painted, again once its fonts are in, and when the window
    // changes (a rotation, a zoom). Not when the bar's own height changes: that is the renter
    // choosing days, and the layout must hold still under them.
    measure();
    let live = true;
    document.fonts?.ready.then(() => { if (live) measure(); });
    window.addEventListener('resize', measure);
    return () => {
      live = false;
      window.removeEventListener('resize', measure);
      frame.removeAttribute('data-cramped');
    };
  }, []);
  return (
    <div
      ref={shell}
      // min-h-0 is load-bearing: without it this flex child grows to its
      // content instead of scrolling, pushing the "sticky" footer below the
      // fold on long steps (review/pay).
      // No scrollbar under a finger. Where the frame has too little room for the step (a short
      // window, or large text: see PhoneViewport) the page scrolls instead and this box takes its
      // content's height. From 1024px the page always scrolls (PhoneViewport says why): this box
      // is as tall as its step, and still grows to fill a panel taller than the step.
      className={`min-h-0 flex-1 overflow-y-auto px-4 pt-2 max-lg:[scrollbar-width:none] lg:flex-auto lg:overflow-visible ${stickySafe ? 'pb-5' : 'pb-20'} overscroll-y-contain animate-step-in group-data-[cramped]/frame:flex-none group-data-[cramped]/frame:overflow-visible [@media(max-height:31.25em)]:flex-none [@media(max-height:31.25em)]:overflow-visible`}
    >
      {children}
      {/* Owner decision 2026-12-02: the cookie line sits at the foot of the step, as on the
          storefront, not inside the action bar above the button. */}
      <CookieControls viewport="all" className="mt-8 max-w-sm border-t border-line" />
    </div>
  );
}

/**
 * Every booking step on a short, wide screen (`sideways:` in tailwind.config.ts; owner decision
 * 2026-12-02, widened 2026-12-03 to all three steps). Classes for the booking frame.
 *
 * The frame takes the whole width and the height of its step; the window scrolls and nothing is
 * pinned. The frame holds the side gutters (see PhoneViewport), so the header row, the progress,
 * the step and the action bar give up their own. The progress moves up into the header row,
 * between Back and Close, where the lockup was: the brand is on the pages before and after, and a
 * row of its own was a tenth of this screen. The lockup stays in the markup, not drawn.
 */
const flowSidewaysFrame = [
  'sideways:h-auto sideways:min-h-dvh sideways:max-w-none sideways:overflow-visible sideways:border-x-0',
  'sideways:[&>div:first-child]:px-0 sideways:[&>div:first-child]:pb-0 sideways:[&>div:first-child]:pt-0 sideways:[&>div:first-child>div]:invisible',
  // The progress is 1.5rem tall without its padding; pulled up by 2.125rem it sits in the middle of
  // the 2.75rem controls, and the margin under it gives back what the pull took from the flow.
  'sideways:[&>nav]:mx-[3.25rem] sideways:[&>nav]:-mt-[2.125rem] sideways:[&>nav]:mb-2.5 sideways:[&>nav]:px-0 sideways:[&>nav]:py-0',
  'sideways:[&_[data-chrome=pinned-bar]]:border-t-0 sideways:[&_[data-chrome=pinned-bar]]:bg-transparent sideways:[&_[data-chrome=pinned-bar]]:px-0 sideways:[&_[data-chrome=pinned-bar]]:pb-2 sideways:[&_[data-chrome=pinned-bar]]:pt-2 sideways:[&_[data-chrome=pinned-bar]]:shadow-none',
];

/**
 * The Dates step sideways: two columns on the frame's own grid. The calendar on the right, from the
 * top of the screen; on the left, in reading order, back and close with the progress, the title,
 * the two pills, the pickup time, then the total and Continue, so that after the second tap the
 * total and the button are on the first screen of every phone (they were under it: the sentence
 * about charging and the progress row came first). That sentence and the cookie line follow the
 * button. The frame's inner wrapper and the step's shell step aside (`contents`) so their blocks
 * sit on the grid; the calendar card and the line that explains its marks place themselves in the
 * second column (see DatesStep); the rest flow down the first.
 */
export const datesSidewaysFrameClassName = [
  ...flowSidewaysFrame,
  'sideways:grid sideways:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] sideways:content-start sideways:items-start sideways:gap-x-6',
  'sideways:[&>div:last-child]:contents sideways:[&_.animate-step-in]:contents',
  'sideways:[&_[data-cookie-controls]]:order-1',
].join(' ');

/**
 * The Driver step sideways: the same grid. The title and the four fields, two to a row, take the
 * whole width; under them the two notes on the left and Continue on the right, so the button is on
 * the first screen beside what it asks for. The title and its line share one row here.
 */
export const driverSidewaysFrameClassName = [
  ...flowSidewaysFrame,
  'sideways:grid sideways:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] sideways:content-start sideways:items-start sideways:gap-x-6',
  'sideways:[&>div:first-child]:col-span-full sideways:[&>nav]:col-span-full',
  'sideways:[&>div:last-child]:contents sideways:[&_.animate-step-in]:contents',
  'sideways:[&_.animate-step-in>div:first-child]:col-span-full sideways:[&_.animate-step-in>div:first-child]:mb-2 sideways:[&_.animate-step-in>div:first-child]:flex sideways:[&_.animate-step-in>div:first-child]:flex-wrap sideways:[&_.animate-step-in>div:first-child]:items-baseline sideways:[&_.animate-step-in>div:first-child]:gap-x-3',
  'sideways:[&_[data-cookie-controls]]:order-1 sideways:[&_[data-cookie-controls]]:col-span-full',
  'sideways:[&_[data-chrome=pinned-bar]]:col-start-2',
].join(' ');

/**
 * The Review step sideways: the whole width, the step laying itself out in two columns (the car
 * and the trip on the left, the price and the notes on the right: see ReviewStep). The action bar
 * keeps its place under the step and takes the right-hand half, under the column it closes.
 */
export const reviewSidewaysFrameClassName = [
  ...flowSidewaysFrame,
  'sideways:[&_.animate-step-in]:px-0 sideways:[&_.animate-step-in]:pb-2',
  'sideways:[&_[data-chrome=pinned-bar]]:ml-auto sideways:[&_[data-chrome=pinned-bar]]:w-[calc(50%-0.75rem)]',
].join(' ');

export function Sticky({ children }: { children: ReactNode }) {
  return (
    <div data-chrome="pinned-bar" className={stickyBarClassName}>
      <div className="space-y-3">{children}</div>
    </div>
  );
}

/**
 * One pinned row, the booking-app pattern renters already know: what they are agreeing to on
 * the left, the one action on the right. Replaces the stacked total card + full-width button
 * on the flow's steps, which took two rows of the phone's pinned bar. The bar's own border is
 * the only line above it (the cookie row that once sat above it is at the foot of the page).
 */
export function PinnedRow({ summary, children }: { summary: ReactNode; children: ReactNode }) {
  return (
    <div data-chrome="pinned-row" className="flex flex-wrap items-center gap-x-3 gap-y-2.5">
      {/* The words take the room the button does not need, so a caption stays on one line where it
          can. Both are sized in rem and follow the reader's text size: at ordinary sizes they
          share one row down to a 320px phone; with large text the button takes its own row
          instead of the words sliding under it. */}
      <div className="min-w-0 flex-[100_1_8.75rem] max-sm:sideways:basis-[7.5rem]">{summary}</div>
      {/* Under 360px the button's floor drops to 7rem, which leaves the words room for the total and
          its caption on two lines: the bar is then the same height before and after a total arrives.
          The same on the narrowest sideways screens, where the bar is half the width: the button
          stays beside the total there instead of dropping under it and off the screen. */}
      <div className="min-w-[max(8.25rem,42%)] flex-[1_0_auto] max-[359px]:min-w-[7rem] max-sm:sideways:min-w-[7rem]">{children}</div>
    </div>
  );
}

/**
 * The left half of a PinnedRow. With an amount: the trip total in gold and a caption (the
 * dates). Pending: a quiet bar where the figure will land, so nothing jumps. Otherwise a
 * prompt (title + caption). The figure passed in must be one the renter can rely on — the
 * server quote in live mode — never a daily rate multiplied up in the browser.
 */
export function BarSummary({ amountCents, pending = false, title, caption }: { amountCents?: number; pending?: boolean; title?: string; caption?: ReactNode }) {
  // From 1024px the summary beside the step shows the total and its caption, and announces them
  // (it is a live region too), so the bar neither draws nor announces them a second time.
  const figure = amountCents != null || pending;
  return (
    <div className={figure ? 'min-w-0 lg:hidden' : 'min-w-0'} aria-live="polite">
      {amountCents != null ? (
        <div className="flex flex-wrap items-baseline gap-x-1.5">
          {/* 22px, not Money's 28px: the figure must fit beside the button on a 320px phone. */}
          <span className="text-title font-semibold text-gold"><Money cents={amountCents} /></span>
          <span className="text-body-sm text-muted">total</span>
        </div>
      ) : pending ? (
        <div className="flex h-[1.86rem] items-center"><span className="sr-only">Getting your total…</span><span aria-hidden className="animate-shimmer h-5 w-28 rounded bg-surface2" /></div>
      ) : title ? (
        <div className="text-body font-medium text-ink">{title}</div>
      ) : null}
      {caption && <div className="mt-0.5 text-body-sm text-muted">{caption}</div>}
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
