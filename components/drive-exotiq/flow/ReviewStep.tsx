'use client';

import { useId, useRef, useState, type ReactNode } from 'react';
import { CalendarCheck2, CalendarDays, ChevronDown, ChevronRight, Info, LockKeyhole, Mail, MapPin, Wallet } from 'lucide-react';
import { Money, PrimaryButton } from '../BookingChrome';
import { foldFees, type FeeGroups, type FeeLine } from '../feeGroups';
import { formatRangeLabel } from '@/domain/booking/dates';
import { formatMoney } from '@/domain/booking/totals';
import type { BookingCart, BookingTotals, ProtectionTier } from '@/domain/booking/types';
import type { PublicQuote } from '@/domain/booking/publicContracts';
import { QuoteNotice, ScreenShell, StepHeader, Sticky } from './shared';
import { FadeImage } from '@/components/browse/FadeImage';
import { DetailRow, GoldPill, goldCard as card, goldDisplay as display, goldText } from './gold';
import { requestButtonState, stepEyebrow, whileIdle } from './steps';
import { renterCaptureUiEnabled } from '@/domain/renters/flags';
import { CONSENT_TEXT } from '@/domain/renters/consentText';
// TODO(PROTECT_ENABLED): see domain/booking/protect.ts. The switch, the statement's "and protection", the summary and the cover paragraph are gated where they render.
import { protectEnabled } from '@/domain/booking/protect';
import { attemptContinue, termsMissing, TERMS_MESSAGE } from '@/domain/booking/driverValidation';

type ProtectChoice = Extract<ProtectionTier, 'premium' | 'decline'>;

/**
 * Review & Request (MP-26): the flow's last step and its one money moment.
 * Nothing is charged here. The renter sees who charges what, chooses Protect,
 * accepts the terms and sends the request; the operator approves it, and
 * payment happens later from the emailed payment link.
 */
export function ReviewStep({
  cart,
  goTo,
  quote,
  quotePending,
  quoteError,
  onRetryQuote,
  blocked,
  onProtectionChange,
  onMarketingConsentChange,
  onRequest,
  requesting = false,
  requestError,
}: {
  cart: BookingCart;
  goTo: (step: number) => void;
  /** Server figures; when present these are what the renter is agreeing to. */
  quote?: PublicQuote | null;
  quotePending?: boolean;
  quoteError?: string;
  onRetryQuote?: () => void;
  /** MP-14: present when the host runs renter capture; the line renders only then. */
  onMarketingConsentChange?: (checked: boolean) => void;
  /** True when live pricing is unconfirmed — the renter must not request. */
  blocked?: boolean;
  /** T-12: premium is the default; the renter may toggle to declined while
   * the protect-plan T&C are finalized. Only these two tiers are offered. */
  onProtectionChange?: (tier: ProtectChoice) => void;
  /** Sends the booking request (BookingFlow's reserve). */
  onRequest: () => void;
  requesting?: boolean;
  requestError?: string;
}) {
  const dateLabel = formatRangeLabel(cart.dates.start, cart.dates.end);
  // Money comes from the server quote whenever we have one; the client engine
  // is only the fallback for mock mode, which has no backend to quote against.
  const m = quote ?? cart.totals;
  const [termsAccepted, setTermsAccepted] = useState(false);
  // MP-18 AC10: when the unticked box is the ONLY thing between the renter and the request, the
  // button stays tappable (aria-disabled) and explains itself; it stays truly disabled while a
  // request is in flight and on the blocked branch below (states the renter cannot fix).
  const [termsAttempted, setTermsAttempted] = useState(false);
  const termsInput = useRef<HTMLInputElement>(null);
  const termsGap = termsMissing(termsAccepted);
  const showTermsError = termsAttempted && termsGap.length > 0;
  const termsOnly = !requesting && termsGap.length > 0;
  const protectionOn = cart.protection !== 'decline';
  const button = requestButtonState({ blocked: Boolean(blocked), pending: Boolean(quotePending), termsAccepted, requesting });
  // A request in flight freezes the payload controls: reserve posts the cart as it was at the
  // click, so a change made now would show on screen and never reach the booking.
  const onProtect = onProtectionChange && whileIdle(requesting, onProtectionChange);
  const onConsent = onMarketingConsentChange && whileIdle(requesting, onMarketingConsentChange);
  const toDates = whileIdle(requesting, () => goTo(1));
  const toDriver = whileIdle(requesting, () => goTo(2));
  // One total up front; the two-charge breakdown sits behind "View price details" (owner
  // decision, 2026-12-01). It opens by itself while Protect is on, because the Protect switch
  // lives inside it and a choice must never be hidden.
  const [detailsOpen, setDetailsOpen] = useState(protectEnabled());
  const detailsId = `${useId()}price-details`;

  if (blocked) {
    return (
      <>
        <ScreenShell>
          <StepHeader eyebrow={stepEyebrow(3)} title="Review your request" sub="Nothing is charged yet." />
          <QuoteNotice pending={quotePending} message={quoteError} onRetry={onRetryQuote} />
        </ScreenShell>
        <Sticky><PrimaryButton onClick={onRequest} disabled={button.inert}>{button.label}</PrimaryButton></Sticky>
      </>
    );
  }

  // Every component of exotiqTotalCents is shown: the server adds processing and
  // state fees into that total, and an unexplained remainder was once visible in
  // production. They come straight off the quote; mock mode has neither.
  const groups = foldFees({
    operatorName: cart.operator.name,
    operatorTotalCents: m.operatorTotalCents,
    operatorTaxCents: m.operatorTaxesCents,
    operatorTaxLabel: quote?.operatorTaxLabel,
    operatorTaxRate: quote?.operatorTaxRate,
    days: quote ? quote.rentalDays : cart.totals.days,
    dailyRateCents: quote ? quote.dailyRateCents : cart.vehicle.dailyRateCents,
    platformFeeCents: m.platformFeeCents,
    platformFeePercent: Math.round(m.platformFeeRate * 100),
    protectionTotalCents: m.protectionTotalCents,
    stateFeeCents: quote?.stateFeeCents ?? 0,
    stateFeeLabel: quote?.stateFeeLabel,
    processingFeeCents: quote?.processingFeeCents ?? 0,
    exotiqTotalCents: m.exotiqTotalCents,
  });

  return (
    <>
      <ScreenShell>
        <div aria-busy={requesting || undefined}>
        {/* Demo 2026-12-02: the Figma checkout look without the photo behind the title; the car card
            just below already shows the car, so the photo was shown twice. */}
        <div className="pb-4 pt-1">
          <div className="sr-only">{stepEyebrow(3)}</div>
          <h1 className="text-heading text-ink" style={display}>Review your request</h1>
        </div>
        {/* What is being requested: the car (the phone has no summary rail), the trip, and where
            the confirmation goes. A mistyped address means the renter never hears back, so the
            address is shown back in full with a way to fix it before anything is sent. */}
        {/* Sideways (`sideways:`) the step is two columns: what is requested on the left, what it
            costs and the terms on the right, with the request button under the right column (see
            reviewSidewaysFrameClassName in shared.tsx). Upright the two groups simply follow each other. */}
        <div className="sideways:grid sideways:grid-cols-2 sideways:items-start sideways:gap-x-6">
        <div>
        <div className={`flex items-stretch overflow-hidden ${card}`}>
          <div className="min-w-0 flex-1 py-4 pl-4 pr-3">
            <div className="text-body-sm text-faint">{cart.operator.name}</div>
            <div className="mt-1 text-title-sm leading-6 text-ink" style={display}>{cart.vehicle.name}</div>
          </div>
          {cart.vehicle.heroImage && (
            // Never more than two fifths of the card: its width follows the reader's text size, and at
            // twice the size on a small phone it was wider than the card and the page with it.
            <div className="relative m-2 w-28 max-w-[40%] shrink-0 overflow-hidden rounded-2xl bg-surface">
              <FadeImage src={cart.vehicle.heroImage} alt={cart.vehicle.name} fill sizes="112px" className="object-cover" />
            </div>
          )}
        </div>
        <div className="mt-4 space-y-3">
          <DetailRow icon={CalendarDays} label="Trip dates" value={`${dateLabel} · pickup ${cart.pickupTime}`} />
          <DetailRow icon={MapPin} label="Pickup location" value={cart.operator.city} />
          <DetailRow
            icon={Mail}
            label="Confirmation goes to"
            value={<span data-review="email" className="break-all">{cart.driver.email}</span>}
            action={
              <button type="button" onClick={toDriver} disabled={requesting} className={`-mr-2 inline-flex min-h-11 shrink-0 items-center gap-0.5 rounded-lg px-2 text-body-sm font-semibold ${goldText} disabled:opacity-45`}>
                Edit<ChevronRight size={16} aria-hidden />
              </button>
            }
          />
        </div>
        </div>

        <div className="mt-4 sideways:mt-0">
        <div data-money="card" className={`overflow-hidden ${card}`}>
          <button
            type="button"
            data-money="details-toggle"
            aria-expanded={detailsOpen}
            aria-controls={detailsId}
            onClick={() => setDetailsOpen((value) => !value)}
            className="flex min-h-12 w-full items-center justify-between gap-3 px-4 py-3 text-left"
          >
            <span className="text-body text-muted">Includes all fees{m.operatorTaxesCents > 0 ? ' and taxes' : ''}</span>
            <span className={`inline-flex shrink-0 items-center gap-1 text-body-sm font-semibold ${goldText}`}>
              {detailsOpen ? 'Hide price details' : 'View price details'}
              <ChevronDown size={16} aria-hidden className={`transition-transform motion-reduce:transition-none ${detailsOpen ? 'rotate-180' : ''}`} />
            </span>
          </button>
          {/* No display utility on the region itself: one would beat `hidden`. */}
          <div id={detailsId} data-money="details" hidden={!detailsOpen}>
            {protectEnabled() ? (
              <>
                <GoldBreakdown
                  groups={groups}
                  onRentalClick={requesting ? undefined : toDates}
                  between={onProtect && <ProtectSwitch cart={cart} m={m} protectionOn={protectionOn} onProtectionChange={onProtect} disabled={requesting} />}
                />
                <div className="flex items-start gap-2 px-4 pb-4 text-body-sm leading-5 text-faint">
                  <LockKeyhole size={14} aria-hidden className="mt-0.5 shrink-0" />
                  <p>Two charges: {cart.operator.name}, and <span className="text-ink">EXOTIQ RENT</span> for Trip fees and protection.</p>
                </div>
              </>
            ) : (
              <SimpleBreakdown groups={groups} serviceFeeCents={m.exotiqTotalCents} onRentalClick={requesting ? undefined : toDates} />
            )}
            {!protectEnabled() && (
              <p className="px-4 pb-4 text-body-sm leading-5 text-faint">
                Your card shows two charges: {cart.operator.name} for the rental and <span className="text-muted">EXOTIQ RENT</span> for the service fee.
              </p>
            )}
          </div>
          <div data-money="total" className="flex items-baseline justify-between gap-3 bg-surface2 px-4 py-4">
            <span className="text-title-sm text-ink" style={display}>Total</span>
            {/* Not Dfaalt: its zero is slashed, which reads as a misprint on a price. */}
            <span className="text-title font-semibold tabular-nums text-ink"><Money cents={m.grandTotalCents} /></span>
          </div>
        </div>

        {/* Demo 2026-12-02 (owner: "too many words"): one short line under each heading, the full
            wording one tap away. Nothing is removed: the Terms promise the cancellation schedule is
            shown before payment, and the deposit line must say it is not part of the total. */}
        <div className={`mt-4 divide-y divide-line ${card}`}>
          <NoteRow icon={LockKeyhole} title="Nothing is charged yet" line="You pay from a secure link once your request is approved." />
          {/* Unconditional: the deposit is the operator's to collect at pickup and
              Exotiq quotes no amount, so there is no value to gate on. */}
          <NoteRow
            icon={Wallet}
            title="Deposit at pickup"
            line="Not part of this total. The rental company sets the amount."
            details={`${cart.operator.name} collects a refundable damage deposit at pickup. The amount and accepted payment methods vary by rental company.`}
          />
          {/* T-6: this mirrors the platform-enforced rule (and the derived
              cancellation_policy text snapshotted on every booking). */}
          <NoteRow
            icon={CalendarCheck2}
            title={protectEnabled() ? 'Cancellation & coverage' : 'Cancellation'}
            line="Free until 72 hours before pickup."
            details={
              <>
                Free cancellation until 72 hours before your scheduled pickup, with everything refunded in full. Within 72 hours of pickup, the booking total is non-refundable.
                {protectEnabled() && protectionOn && <span className="mt-2 block">Exotiq Protect covers damage to the vehicle during your rental period. Full coverage terms are provided before pickup.</span>}
              </>
            }
          />
        </div>
        <label className="mt-6 flex gap-3 px-1 text-body leading-6 text-ink">
          <input
            ref={termsInput}
            id="review-terms"
            type="checkbox"
            checked={termsAccepted}
            onChange={(event) => setTermsAccepted(event.target.checked)}
            aria-invalid={showTermsError ? true : undefined}
            aria-describedby={showTermsError ? 'review-terms-error' : undefined}
            className="control-check mt-0.5"
          />
          {/* MP-33: /terms is public in every site mode, so these words always link to it. A new tab,
              because the cart lives only in memory. The new-tab hint sits outside the label so its
              text is unchanged. */}
          <span>I agree to the <a href="/terms" target="_blank" rel="noopener noreferrer" aria-describedby="review-terms-new-tab" className="text-ink underline decoration-faint underline-offset-2">Rental Terms &amp; Conditions</a>.</span>
        </label>
        <span id="review-terms-new-tab" className="sr-only">(opens in a new tab)</span>
        {showTermsError && <p id="review-terms-error" className="mt-2 px-1 text-body-sm leading-5 text-danger">{TERMS_MESSAGE}</p>}
        <p id="review-terms-status" role="status" aria-live="polite" className="sr-only">{showTermsError ? TERMS_MESSAGE : ''}</p>
        {/* MP-14: opt-in, unchecked, never required. Posted with the booking. */}
        {onConsent && renterCaptureUiEnabled() && (
          <label className="mt-3 flex gap-3 px-1 text-body-sm leading-5 text-muted">
            <input type="checkbox" checked={Boolean(cart.driver.marketingConsent)} disabled={requesting} onChange={(event) => onConsent(event.target.checked)} className="control-check mt-0.5" />
            <span>{CONSENT_TEXT.booking.text}</span>
          </label>
        )}
        </div>
        </div>
        </div>
      </ScreenShell>
      <Sticky>
        {requestError && <p className="rounded-xl border border-danger/45 bg-danger/10 p-3 text-center text-body-sm leading-5 text-ink">{requestError}</p>}
        {/* The button sends a request, not a payment: nothing is charged until
            the renter pays from the link the operator's approval sends. */}
        {/* Full width here: the total is the screen's headline just above, and the request is
            the flow's one irreversible tap, so it gets the whole bar. */}
        <GoldPill
          onClick={() => attemptContinue(termsGap, onRequest, () => {
            setTermsAttempted(true);
            termsInput.current?.focus();
          })}
          disabled={button.inert && !termsOnly}
          softDisabled={termsOnly}
        >
          {button.label}
        </GoldPill>
      </Sticky>
    </>
  );
}

/**
 * The same two charges, lines and labels as TwoPartyBreakdown, laid out as the Figma price card:
 * label left, amount right in gold. Each charge keeps its heading; a charge with more than one
 * line keeps its subtotal, so the two amounts on the renter's statement are always on screen.
 */
function GoldBreakdown({ groups, onRentalClick, between }: { groups: FeeGroups; onRentalClick?: () => void; between?: ReactNode }) {
  const id = useId();
  const [open, setOpen] = useState(false);
  const detailId = `${id}trip-fees`;
  const amount = (cents: number) => <span className={`shrink-0 tabular-nums ${goldText}`}><Money cents={cents} /></span>;
  const label = (line: FeeLine) => (
    <span>
      <span className="text-ink">{line.label}</span>
      {line.detail && <span className="ml-1.5 text-body-sm text-faint">{line.detail}</span>}
    </span>
  );
  const row = (line: FeeLine) => {
    if (line.key === 'trip-fees') {
      return (
        <div key={line.key} data-money-line="trip-fees">
          <div className="flex items-center justify-between gap-3">
            <button type="button" data-money="trip-fees-toggle" aria-expanded={open} aria-controls={detailId} onClick={() => setOpen((v) => !v)} className="-my-2.5 inline-flex min-h-11 items-center gap-1.5 text-left text-ink">
              {line.label}
              <Info size={14} aria-hidden className="text-faint" />
            </button>
            {amount(line.cents)}
          </div>
          <div id={detailId} data-money="trip-fees-detail" hidden={!open}>
            <div className="mt-1 space-y-1.5 border-l border-white/10 pl-3 text-body-sm text-faint">
              {groups.exotiq.tripFees.components.map((part) => (
                <div key={part.key} data-money-line={part.key} className="flex items-start justify-between gap-3">
                  <span>{part.label}{part.detail && <span className="ml-1.5">{part.detail}</span>}</span>
                  <span className="tabular-nums"><Money cents={part.cents} /></span>
                </div>
              ))}
            </div>
          </div>
        </div>
      );
    }
    if (line.key === 'processing') {
      return (
        <div key={line.key} data-money-line="processing" className="flex justify-between gap-3 text-body-sm text-faint">
          <span>{line.label}</span>
          <span className="tabular-nums"><Money cents={line.cents} /></span>
        </div>
      );
    }
    if (line.key === 'rental' && onRentalClick) {
      return (
        <button key={line.key} type="button" data-money-line="rental" onClick={onRentalClick} className="flex w-full items-baseline justify-between gap-3 text-left">
          {label(line)}
          {amount(line.cents)}
        </button>
      );
    }
    return (
      <div key={line.key} data-money-line={line.key} className="flex items-baseline justify-between gap-3">
        {label(line)}
        {amount(line.cents)}
      </div>
    );
  };
  const heading = (name: string, note: string) => (
    <div className="text-label uppercase tracking-[0.08em] text-faint">
      <span className="text-muted">{name}</span> · {note}
    </div>
  );
  const subtotal = (cents: number) => (
    <div data-money-line="subtotal" className="flex justify-between gap-3 border-t border-white/[.08] pt-2 text-ink">
      <span>Subtotal</span>
      <span className="tabular-nums"><Money cents={cents} /></span>
    </div>
  );
  return (
    <div className="space-y-5 border-t border-white/[.08] px-4 py-4 text-body">
      <div role="group" aria-label={`${groups.operator.name}, charged by the operator`} data-money="group-operator" className="space-y-2.5">
        {heading(groups.operator.name, 'charged by the operator')}
        {groups.operator.lines.map(row)}
        {groups.operator.lines.length > 1 && subtotal(groups.operator.subtotalCents)}
      </div>
      {between}
      <div role="group" aria-label="Drive Exotiq, charged separately" data-money="group-exotiq" className="space-y-2.5">
        {heading('Drive Exotiq', 'charged separately')}
        {groups.exotiq.lines.map(row)}
        {groups.exotiq.lines.length > 1 && subtotal(groups.exotiq.subtotalCents)}
      </div>
    </div>
  );
}

/**
 * T-12: Exotiq Protect is premium-by-default with a single decline toggle (no
 * tier menu). Toggling recomputes the cart; quoteKey includes the tier, so the
 * flow blocks on a fresh server quote before the renter can commit either way.
 * The shipped switch, markup and copy unchanged (MP-26 compares it with the
 * base); it sits between the operator's charge and Drive Exotiq's.
 * TODO(PROTECT_ENABLED): see domain/booking/protect.ts. Rendered only while the flag is on (the
 * `between=` gate in ReviewStep); MP-31 replaces it to meet the re-enable requirements there.
 */
function ProtectSwitch({
  cart,
  m,
  protectionOn,
  onProtectionChange,
  disabled,
}: {
  cart: BookingCart;
  m: PublicQuote | BookingTotals;
  protectionOn: boolean;
  onProtectionChange: (tier: ProtectChoice) => void;
  /** AC21: frozen while a request is in flight; the class string never changes. */
  disabled: boolean;
}) {
  return (
    <div className="mt-4 border-t border-line pt-4">
      <div className="flex items-center justify-between gap-3">
        <div>
          <div className="text-body font-medium text-ink">Exotiq Protect</div>
          <p className="mt-1 text-body-sm leading-5 text-muted">
            {protectionOn
              ? // Rate from the same source as the charged row (m), not the
                // client constant — review note: constant drift would make
                // this subtitle contradict the row it sits above.
                `Premium coverage · ${formatMoney(m.protectionDailyRateCents)}/day`
              : `Declined — you're responsible for damage under ${cart.operator.name}'s rental agreement.`}
          </p>
        </div>
        <button
          type="button"
          role="switch"
          aria-checked={protectionOn}
          aria-label="Exotiq Protect"
          onClick={() => onProtectionChange(protectionOn ? 'decline' : 'premium')}
          disabled={disabled}
          className={`relative h-7 w-12 shrink-0 rounded-full transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gold/60 focus-visible:ring-offset-2 focus-visible:ring-offset-panel ${protectionOn ? 'bg-gold' : 'bg-line'}`}
        >
          <span className={`absolute top-1 h-5 w-5 rounded-full bg-ink shadow-[0_1px_2px_rgba(0,0,0,.4)] transition-all ${protectionOn ? 'left-6' : 'left-1'}`} />
        </button>
      </div>
    </div>
  );
}

/**
 * Demo 2026-12-02: a note in one short line, with its full wording behind "Details" when it has
 * more to say. The heading and the line are always visible; nothing material hides behind a tap.
 */
function NoteRow({ icon: Icon, title, line, details }: { icon: typeof LockKeyhole; title: string; line: string; details?: ReactNode }) {
  const id = useId();
  const [open, setOpen] = useState(false);
  return (
    <div className="flex gap-3 p-4">
      <span aria-hidden className="grid h-10 w-10 shrink-0 place-items-center rounded-full border border-line bg-surface2 text-ink">
        <Icon size={18} strokeWidth={1.7} />
      </span>
      <div className="min-w-0 flex-1">
        {/* The heading and "Details" share a row, the heading wrapping beside the button, down to a
            heading 6rem wide. With large text on a small phone there is not that much room: the
            button then moves under the heading, and a one-word heading too long for its column
            breaks, instead of pushing the page wider than the screen. */}
        <div className="flex flex-wrap items-start justify-between gap-x-3">
          <div className="min-w-0 flex-[1_1_6rem] break-words pt-0.5 text-body font-medium leading-6 text-ink">{title}</div>
          {details && (
            <button type="button" aria-expanded={open} aria-controls={`${id}note`} onClick={() => setOpen((v) => !v)} className={`-my-2 -mr-2 inline-flex min-h-11 shrink-0 items-center gap-0.5 rounded-lg px-2 text-body-sm font-semibold ${goldText}`}>
              Details
              <ChevronDown size={16} aria-hidden className={`transition-transform motion-reduce:transition-none ${open ? 'rotate-180' : ''}`} />
            </button>
          )}
        </div>
        <p className="mt-0.5 text-body leading-6 text-muted">{line}</p>
        {details && (
          <p id={`${id}note`} hidden={!open} className="mt-2 text-body-sm leading-5 text-faint">{details}</p>
        )}
      </div>
    </div>
  );
}

/**
 * Demo 2026-12-02 (owner: fees take as little room as possible): the price details as three plain
 * lines. The operator's own lines as the server quoted them (the rental, and its taxes when there
 * are any), then everything Drive Exotiq charges as one "Service fee". Figures are unchanged; only
 * the grouping is simpler. Used while Exotiq Protect is off; with Protect on, GoldBreakdown keeps
 * the switch between the two charges.
 */
function SimpleBreakdown({ groups, serviceFeeCents, onRentalClick }: { groups: FeeGroups; serviceFeeCents: number; onRentalClick?: () => void }) {
  const amount = (cents: number) => <span className="shrink-0 tabular-nums text-ink"><Money cents={cents} /></span>;
  return (
    <div className="space-y-3 border-t border-line px-4 py-4 text-body">
      {groups.operator.lines.map((line) => {
        const label = (
          <span>
            <span className="text-ink">{line.label}</span>
            {line.detail && <span className="ml-1.5 text-body-sm text-faint">{line.detail}</span>}
          </span>
        );
        return line.key === 'rental' && onRentalClick ? (
          <button key={line.key} type="button" data-money-line="rental" onClick={onRentalClick} className="flex w-full items-baseline justify-between gap-3 text-left">
            {label}
            {amount(line.cents)}
          </button>
        ) : (
          <div key={line.key} data-money-line={line.key} className="flex items-baseline justify-between gap-3">
            {label}
            {amount(line.cents)}
          </div>
        );
      })}
      <ServiceFeeLine groups={groups} cents={serviceFeeCents} amount={amount} />
    </div>
  );
}

/**
 * The Service fee as one line (the Terms' own name for it: "shown as a separate line item"), with
 * what it is made of one tap away: the platform fee, any state rental fee, card processing. The
 * parts add up to the line; nothing is hidden, it just takes no room until asked for.
 */
function ServiceFeeLine({ groups, cents, amount }: { groups: FeeGroups; cents: number; amount: (cents: number) => ReactNode }) {
  const id = useId();
  const [open, setOpen] = useState(false);
  const processing = groups.exotiq.lines.find((line) => line.key === 'processing');
  const parts = [...groups.exotiq.tripFees.components, ...(processing ? [{ key: processing.key, label: processing.label, detail: undefined, cents: processing.cents }] : [])];
  return (
    <div data-money-line="service-fee">
      <div className="flex items-baseline justify-between gap-3">
        <button type="button" data-money="service-fee-toggle" aria-expanded={open} aria-controls={`${id}parts`} onClick={() => setOpen((v) => !v)} className="-my-2 inline-flex min-h-11 items-center gap-1.5 text-left text-ink">
          Service fee
          <Info size={14} aria-hidden className="text-faint" />
        </button>
        {amount(cents)}
      </div>
      <div id={`${id}parts`} data-money="service-fee-parts" hidden={!open} className="mt-1 space-y-1.5 border-l border-line pl-3 text-body-sm text-faint">
        {parts.map((part) => (
          <div key={part.key} data-money-line={part.key} className="flex items-start justify-between gap-3">
            <span>{part.label}{part.detail && <span className="ml-1.5">{part.detail}</span>}</span>
            <span className="tabular-nums"><Money cents={part.cents} /></span>
          </div>
        ))}
      </div>
    </div>
  );
}
