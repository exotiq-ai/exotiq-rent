'use client';

import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { IdCard, UserCheck, BadgeCheck } from 'lucide-react';
import { DetailRow, GoldPill, GoldTitle, goldFieldClassName } from './gold';
import { caretAfterDigits, digitsBefore, displayFromIso, maskDob } from '@/domain/booking/dob';
import { attemptContinue, driverMissing, fieldMessages, missingSummary, withAgeBlock } from '@/domain/booking/driverValidation';
import type { BookingCart, Driver } from '@/domain/booking/types';
import { BarSummary, PinnedRow, ScreenShell, Sticky } from './shared';
import { formatRangeLabel } from '@/domain/booking/dates';
import { PLATFORM_MIN_DRIVER_AGE, SUPPORT_EMAIL, minimumDriverAge } from '@/domain/booking/eligibility';
import { stepEyebrow } from './steps';

function ageOn(dobIso: string, onIso: string): number {
  const dob = new Date(`${dobIso}T00:00:00Z`);
  const on = new Date(`${onIso}T00:00:00Z`);
  if (Number.isNaN(dob.valueOf()) || Number.isNaN(on.valueOf())) return 0;
  let age = on.getUTCFullYear() - dob.getUTCFullYear();
  const beforeBirthday = on.getUTCMonth() < dob.getUTCMonth() || (on.getUTCMonth() === dob.getUTCMonth() && on.getUTCDate() < dob.getUTCDate());
  return beforeBirthday ? age - 1 : age;
}

export function DriverStep({
  cart,
  setCart,
  next,
  announce,
  total,
  emailStatus,
}: {
  cart: BookingCart;
  setCart: (cart: BookingCart) => void;
  next: () => void;
  /** MP-18: writes one sentence into BookingFlow's always-mounted polite region (driver errata #2: the region lives outside this step). */
  announce?: (message: string) => void;
  /** The trip total the Dates step showed, kept in view in the pinned bar. */
  total?: { amountCents?: number; pending: boolean };
  /** Renter accounts (2026-12-02): present where accounts are on. */
  emailStatus?: 'verified' | 'unverified';
}) {
  const setDriver = (patch: Partial<Driver>) => setCart({ ...cart, driver: { ...cart.driver, ...patch } });
  const days = cart.totals.days;
  const rangeLine = `${formatRangeLabel(cart.dates.start, cart.dates.end)} · ${days} ${days === 1 ? 'day' : 'days'}`;
  // Date of birth as a masked field (MP-12): a native picker opens on the
  // current month and needs thirty years of back-navigation. The mask keeps
  // the caret beside the digit that was edited, and an impossible or future
  // date says so under the field instead of silently disabling Continue.
  const [dobText, setDobText] = useState(() => displayFromIso(cart.driver.dob));
  const [dobError, setDobError] = useState('');
  // Bumped on every change, so the caret is re-placed even when the mask swallowed the keystroke and the display is unchanged.
  const [dobEdit, setDobEdit] = useState(0);
  const dobInput = useRef<HTMLInputElement>(null);
  const pendingCaret = useRef<number | null>(null);
  useLayoutEffect(() => {
    if (pendingCaret.current === null || !dobInput.current) return;
    const at = caretAfterDigits(dobText, pendingCaret.current);
    dobInput.current.setSelectionRange(at, at);
    pendingCaret.current = null;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [dobEdit]);
  const dobDigits = dobText.replace(/\D/g, '').length;

  // Drive Exotiq's own floor (21) or the operator's, whichever is higher. The operator's rule
  // is named only when it is the operator's: the old `?? 25` fallback fabricated a
  // "{operator} requires 25+" rule in their name (T-5).
  const operatorMin = cart.operator.policies?.minimumDriverAge;
  const minAge = minimumDriverAge(operatorMin);
  const operatorSetsIt = operatorMin != null && operatorMin > PLATFORM_MIN_DRIVER_AGE;
  const driverAge = cart.driver.dob ? ageOn(cart.driver.dob, cart.dates.start) : 0;
  const tooYoung = Boolean(cart.driver.dob) && driverAge < minAge;
  // ID verification runs through Stripe Identity once the booking request
  // exists (the confirmation page offers it from then on); insurance is
  // handled with the operator before pickup, not collected here.
  // MP-18: an incomplete form explains itself. Continue stays tappable (aria-disabled), and an
  // attempt with gaps shows a line under each incomplete field, focuses the first and announces a
  // summary. The four rules are driverValidation's (unchanged); the age floor, which used to ride
  // on the disabled button, joins the blockers there. Nothing shows before the first attempt.
  const ageMessage = tooYoung
    ? operatorSetsIt
      ? `${cart.operator.name} requires drivers to be ${minAge}+ on the pickup date for this rental.`
      : `Drivers must be ${minAge} or older on the pickup date to book online.`
    : null;
  const fieldGaps = driverMissing(cart.driver);
  const blockers = withAgeBlock(fieldGaps, ageMessage);
  const [attempted, setAttempted] = useState(false);
  const msgs = fieldMessages(fieldGaps, attempted);
  const dobMessage = dobError || msgs.dob || '';
  const nameInput = useRef<HTMLInputElement>(null);
  const phoneInput = useRef<HTMLInputElement>(null);
  const emailInput = useRef<HTMLInputElement>(null);
  const done = attempted && blockers.length === 0;
  // Once every gap is filled the summary has nothing left to say.
  useEffect(() => {
    if (done) announce?.('');
  }, [done, announce]);
  const onContinue = () =>
    attemptContinue(blockers, next, (missing) => {
      setAttempted(true);
      announce?.(missingSummary(fieldGaps, ageMessage));
      ({ name: nameInput, dob: dobInput, phone: phoneInput, email: emailInput })[missing[0].field].current?.focus();
    });

  // GOLD MOCK: the Figma "Create account" field (52px, card grey, gold edge on focus) and its
  // sentence-case label above. The four fields stack, as in that frame, so each error line sits
  // directly under its own field.
  const fieldClass = goldFieldClassName;
  const label = 'text-body-sm text-faint';

  return (
    <>
      <ScreenShell>
        <GoldTitle eyebrow={stepEyebrow(2)} title="Who's driving?" sub="Takes about a minute." />
        <div className="space-y-4">
          <div>
          <label className="block">
            <span className={label}>Full name</span>
            <input ref={nameInput} type="text" value={cart.driver.name} onChange={(event) => setDriver({ name: event.target.value })} placeholder="Name as it appears on your license" autoComplete="name" aria-invalid={msgs.name ? true : undefined} aria-describedby={msgs.name ? 'driver-name-error' : undefined} className={fieldClass} />
          </label>
          {msgs.name && <p id="driver-name-error" className="mt-1.5 text-body-sm leading-5 text-danger">{msgs.name}</p>}
          </div>
          <div>
            <label className="block">
              <span className={label}>Date of birth</span>
              <input
                ref={dobInput}
                type="text"
                inputMode="numeric"
                autoComplete="bday"
                placeholder="MM/DD/YYYY"
                value={dobText}
                onChange={(event) => {
                  const raw = event.target.value;
                  pendingCaret.current = digitsBefore(raw, event.target.selectionStart ?? raw.length);
                  const { display, iso, error } = maskDob(raw);
                  setDobText(display);
                  setDobError(error);
                  setDobEdit((n) => n + 1);
                  setDriver({ dob: iso });
                }}
                onBlur={() => {
                  if (dobDigits > 0 && dobDigits < 8) setDobError('Finish the date as MM / DD / YYYY.');
                }}
                aria-invalid={dobMessage ? true : undefined}
                aria-describedby="dob-hint dob-error"
                className={fieldClass}
              />
            </label>
            <p id="dob-hint" className="sr-only">Type the digits of your date of birth: month, day, year.</p>
            {/* Always mounted and polite: a live region that appears already populated is skipped by VoiceOver, and an assertive alert mid-typing talks over the digit just pressed. */}
            <p id="dob-error" role="status" aria-live="polite" className={dobMessage ? 'mt-1.5 text-body-sm leading-5 text-danger' : 'sr-only'}>{dobMessage}</p>
          </div>
          <div>
            <label className="block">
              <span className={label}>Phone</span>
              <input ref={phoneInput} type="tel" value={cart.driver.phone} onChange={(event) => setDriver({ phone: event.target.value })} placeholder="555-555-0100" autoComplete="tel" aria-invalid={msgs.phone ? true : undefined} aria-describedby={msgs.phone ? 'driver-phone-error' : undefined} className={fieldClass} />
            </label>
            {msgs.phone && <p id="driver-phone-error" className="mt-1.5 text-body-sm leading-5 text-danger">{msgs.phone}</p>}
          </div>
          <div>
          <label className="block">
            <span className={label}>Email</span>
            <input ref={emailInput} type="email" value={cart.driver.email ?? ''} onChange={(event) => setDriver({ email: event.target.value })} placeholder="Where we send your confirmation" autoComplete="email" aria-invalid={msgs.email ? true : undefined} aria-describedby={msgs.email ? 'driver-email-error' : undefined} className={fieldClass} />
          </label>
          {msgs.email && <p id="driver-email-error" className="mt-1.5 text-body-sm leading-5 text-danger">{msgs.email}</p>}
          {!msgs.email && emailStatus === 'verified' && <p className="mt-1.5 flex items-center gap-1.5 text-body-sm text-gold"><BadgeCheck size={15} aria-hidden />Confirmed. You are signed in with this address.</p>}
          {!msgs.email && emailStatus === 'unverified' && <p className="mt-1.5 text-body-sm leading-5 text-faint">We send a six-digit code to confirm it.</p>}
          </div>
        </div>
        <div className="mt-6 space-y-5">
          {tooYoung ? (
            <div className="rounded-3xl border border-danger/45 bg-danger/10 p-4 text-body-sm leading-5 text-ink">
              <p>{ageMessage}</p>
              <p className="mt-2 text-muted">
                Younger driver? Email Drive Exotiq at{' '}
                <a href={`mailto:${SUPPORT_EMAIL}?subject=${encodeURIComponent(`Booking request: ${cart.vehicle.name}`)}`} className="text-ink underline decoration-faint underline-offset-2">{SUPPORT_EMAIL}</a>{' '}
                and we&apos;ll talk it through.
              </p>
            </div>
          ) : (
            <DetailRow
              icon={UserCheck}
              top
              label={<span className="text-body text-ink">Drivers must be {minAge}+ on the pickup date.</span>}
              value={<span className="mt-1 block text-body-sm leading-5 text-faint">{cart.operator.name} confirms license requirements before pickup.</span>}
            />
          )}
          <DetailRow
            icon={IdCard}
            top
            label={<span className="text-body text-ink">ID check comes after booking</span>}
            value={<span className="mt-1 block text-body-sm leading-5 text-faint">You&apos;ll verify your identity right after you request the booking — takes about two minutes, have your license ready.</span>}
          />
        </div>
      </ScreenShell>
      <Sticky>
        <PinnedRow summary={<BarSummary amountCents={total?.amountCents} pending={total?.pending} title={rangeLine} caption={total?.amountCents != null || total?.pending ? rangeLine : undefined} />}>
          <GoldPill onClick={onContinue} softDisabled={blockers.length > 0}>Continue</GoldPill>
        </PinnedRow>
      </Sticky>
    </>
  );
}
