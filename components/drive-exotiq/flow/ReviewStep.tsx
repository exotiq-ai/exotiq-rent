'use client';

import { useId, useRef, useState, type ReactNode } from 'react';
import Image from 'next/image';
import { CalendarCheck2, CalendarDays, ChevronDown, ChevronRight, Info, LockKeyhole, Mail, MapPin, Wallet, type LucideIcon } from 'lucide-react';
import { Money, PrimaryButton } from '../BookingChrome';
import { foldFees, type FeeGroups, type FeeLine } from '../feeGroups';
import { formatRangeLabel } from '@/domain/booking/dates';
import { formatMoney } from '@/domain/booking/totals';
import type { BookingCart, BookingTotals, ProtectionTier } from '@/domain/booking/types';
import type { PublicQuote } from '@/domain/booking/publicContracts';
import { QuoteNotice, ScreenShell, StepHeader, Sticky } from './shared';
import { microLabelClassName } from '@/components/browse/tokens';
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
        {/* GOLD MOCK (2026-12-01): the Figma "Checkout" frame's look applied to this step: the car's
            photo behind the title, a car card, round-icon detail rows, one dark price card with the
            total in its footer strip, and a pill button. Every sentence and figure is the same as
            the step it replaces; only the presentation differs. */}
        {/* Kept short on purpose: on a 390px phone the Total row must clear the pinned button
            without scrolling, and every row above it is in the way. */}
        <div className="relative -mx-4 -mt-2 overflow-hidden px-4 pb-4 pt-6">
          {cart.vehicle.heroImage && <Image src={cart.vehicle.heroImage} alt="" aria-hidden fill priority sizes="480px" className="object-cover opacity-70" />}
          <div aria-hidden className="absolute inset-0 bg-gradient-to-b from-black/20 via-black/55 to-panel" />
          <div className="relative">
            <div className={`${microLabelClassName} text-faint`}>{stepEyebrow(3)}</div>
            <h1 className="mt-2 text-heading text-ink" style={display}>Review your request</h1>
          </div>
        </div>
        {/* What is being requested: the car (the phone has no summary rail), the trip, and where
            the confirmation goes. A mistyped address means the renter never hears back, so the
            address is shown back in full with a way to fix it before anything is sent. */}
        <div className={`flex items-stretch overflow-hidden ${card}`}>
          <div className="min-w-0 flex-1 py-4 pl-4 pr-3">
            <div className="text-body-sm text-faint">{cart.operator.name}</div>
            <div className="mt-1 text-title-sm leading-6 text-ink" style={display}>{cart.vehicle.name}</div>
          </div>
          {cart.vehicle.heroImage && (
            <div className="relative m-2 w-28 shrink-0 overflow-hidden rounded-2xl bg-surface">
              <Image src={cart.vehicle.heroImage} alt={cart.vehicle.name} fill sizes="112px" className="object-cover" />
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

        <div data-money="card" className={`mt-4 overflow-hidden ${card}`}>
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
            <GoldBreakdown
              groups={groups}
              onRentalClick={requesting ? undefined : toDates}
              between={protectEnabled() && onProtect && <ProtectSwitch cart={cart} m={m} protectionOn={protectionOn} onProtectionChange={onProtect} disabled={requesting} />}
            />
            <div className="flex items-start gap-2 px-4 pb-4 text-label leading-5 text-faint">
              <LockKeyhole size={14} aria-hidden className="mt-0.5 shrink-0" />
              <p>Two charges: {cart.operator.name}, and <span className="text-ink">EXOTIQ RENT</span> for Trip fees{protectEnabled() && ' and protection'}.</p>
            </div>
          </div>
          <div data-money="total" className="flex items-baseline justify-between gap-3 bg-[#1F1F1F] px-4 py-4">
            <span className="text-title-sm text-ink" style={display}>Total</span>
            {/* Not Dfaalt: its zero is slashed, which reads as a misprint on a price. */}
            <span className="text-title font-semibold tabular-nums text-ink"><Money cents={m.grandTotalCents} /></span>
          </div>
        </div>

        <div className={`mt-4 p-4 ${card}`}>
          <DetailRow
            icon={LockKeyhole}
            label={<span className="text-body font-medium text-ink">Nothing is charged yet</span>}
            value={<span className="mt-1 block text-body-sm leading-5 text-muted">{cart.operator.name} reviews your request, then we email you a secure payment link. Your card is only charged when you pay from that link.</span>}
            top
          />
        </div>

        <div className="mt-6 space-y-5">
          {/* Unconditional: the deposit is the operator's to collect at pickup and
              Exotiq quotes no amount, so there is no value to gate on. */}
          <DetailRow
            icon={Wallet}
            label={<span className="text-body text-ink">Damage deposit at pickup</span>}
            value={<span className="mt-1 block text-body-sm leading-5 text-faint">{cart.operator.name} collects a refundable deposit at pickup. Amount and accepted methods vary by operator. Separate from your Exotiq total — collected by the operator at pickup.</span>}
            top
          />
          {/* T-6: this mirrors the platform-enforced rule (and the derived
              cancellation_policy text snapshotted on every booking). */}
          <DetailRow
            icon={CalendarCheck2}
            label={<span className="text-body text-ink">{protectEnabled() ? 'Cancellation & coverage' : 'Cancellation policy'}</span>}
            value={
              <span className="mt-1 block text-body-sm leading-5 text-faint">
                Free cancellation until 72 hours before your scheduled pickup — both charges refunded in full. Within 72 hours of pickup, the booking total is non-refundable.
                {protectEnabled() && protectionOn && <span className="mt-2 block">Exotiq Protect covers damage to the vehicle during your rental period. Full coverage terms are provided before pickup.</span>}
              </span>
            }
            top
          />
        </div>
        <label className="mt-6 flex gap-3 border-t border-white/[.08] pt-5 text-body-sm leading-5 text-ink">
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

/* GOLD MOCK tokens, from the Figma file's variables: metallic gold #B48F4A, card grey #141414 on a
   hairline, footer strip grey/800 #1F1F1F, 24px card radius, Dfaalt SemiBold for display type. */
const goldText = 'text-[#B48F4A]';
const card = 'rounded-3xl border border-white/[.08] bg-[#141414]';
const display = { fontFamily: "'Dfaalt', var(--font-drive-inter), system-ui, sans-serif", fontWeight: 600, letterSpacing: '0.01em' } as const;

/** The Figma frame's detail row: a round icon well, a small label, the value under it. */
function DetailRow({ icon: Icon, label, value, action, top = false }: { icon: LucideIcon; label: ReactNode; value: ReactNode; action?: ReactNode; top?: boolean }) {
  return (
    <div className={`flex gap-3 ${top ? 'items-start' : 'items-center'}`}>
      <span aria-hidden className="grid h-11 w-11 shrink-0 place-items-center rounded-full border border-white/10 bg-[#1F1F1F] text-ink">
        <Icon size={20} strokeWidth={1.6} />
      </span>
      <div className={`min-w-0 flex-1 ${top ? 'pt-0.5' : ''}`}>
        {typeof label === 'string' ? <div className="text-body-sm text-faint">{label}</div> : label}
        {typeof value === 'string' ? <div className="mt-0.5 text-body text-ink">{value}</div> : value}
      </div>
      {action}
    </div>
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

/** PrimaryButton's behaviour (inert vs soft-disabled) in the Figma frame's pill shape. Dark text on
 *  the gold, not the frame's white: white on this gold is about 3:1, dark is about 6:1. */
function GoldPill({ children, onClick, disabled = false, softDisabled = false }: { children: ReactNode; onClick?: () => void; disabled?: boolean; softDisabled?: boolean }) {
  const soft = softDisabled && !disabled;
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      aria-disabled={soft ? true : undefined}
      className={`w-full rounded-full bg-[#B48F4A] px-5 py-4 text-body-lg font-semibold text-goldInk transition hover:brightness-110 active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-45 ${soft ? 'cursor-not-allowed opacity-45' : ''}`}
      style={display}
    >
      {children}
    </button>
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
