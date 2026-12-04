import { notFound } from 'next/navigation';
import { Check, ChevronDown, LockKeyhole, Mail, Phone } from 'lucide-react';
import { getBookingConfirmation, createBookingCart } from '@/domain/booking/service';
import { formatWeekdayDate, tzDate, tzTimeLabel } from '@/domain/booking/dates';
import { formatMoney } from '@/domain/booking/totals';
import { HTitle, Money, PhoneViewport } from './BookingChrome';
import { CancelBookingCard } from './CancelBookingCard';
import { ConfirmationActions } from './ConfirmationActions';
import { IdentityVerificationCard } from './IdentityVerificationCard';
import { FadeImage } from '@/components/browse/FadeImage';
import { recomputeBookingCart } from './flow/state';
import { PaymentCard } from './PaymentCard';
import { ChargeLines } from './ChargeLines';
import { ctaClassName, displaySerifStyle, microLabelClassName, serifStyle } from '@/components/browse/tokens';
import { daysBetween } from '@/domain/booking/marketplaceQuery';
// TODO(PROTECT_ENABLED): see domain/booking/protect.ts. The requested note and the cancel card name protection only when the flag is on or the booking carries a Protect charge; the receipt and the demo price details show a Protect line and say "and protection" only when there is a Protect charge.
import { mentionProtect } from '@/domain/booking/protect';
import { SiteFooter } from '@/components/browse/SiteFooter';

// Operator avatar initials — was a hardcoded "DE" (Drive Exotiq) for every
// tenant (T-8). Two significant words max, so "Exotics By The Bay" → "EB".
function initialsOf(name: string): string {
  const words = name.split(/\s+/).filter((w) => /^[a-z0-9]/i.test(w));
  return words.slice(0, 2).map((w) => w[0]!.toUpperCase()).join('') || '•';
}

// Held sideways (`sideways:` in tailwind.config.ts) the confirmation scrolls with the window, as
// the storefront and the car page do there: the lockup's row scrolls away with the page and the
// browser can tuck its own bars away, which it never does while the page scrolls inside a box.
// The frame holds the side gutters then (PhoneViewport), so the page's own are dropped.
const confirmationSidewaysFrameClassName = [
  'sideways:h-auto sideways:min-h-dvh sideways:overflow-visible',
  'sideways:[&>div:last-child>section]:overflow-visible sideways:[&>div:last-child>section]:px-0',
].join(' ');

export async function ConfirmationScreen({
  bookingRef,
  accessToken,
  payment,
  demo,
}: {
  bookingRef: string;
  accessToken?: string;
  /** `?payment=` from rent-checkout's success/cancel URLs. */
  payment?: string;
  /** Mock mode only: the car, dates and pickup time the demo request was sent with. */
  demo?: string;
}) {
  const lookup = await getBookingConfirmation(bookingRef, accessToken, demo);
  if (!lookup) notFound();

  // D4: a booking ref without its access token shows existence + status only.
  if ('restricted' in lookup) {
    return (
      <PhoneViewport className="font-[family-name:var(--font-drive-inter),system-ui,-apple-system,sans-serif]" layout="panel">
        <section className="flex flex-1 flex-col items-center justify-center px-6 text-center">
          <div className="grid h-14 w-14 place-items-center rounded-full border border-line bg-surface text-muted"><LockKeyhole size={24} /></div>
          <HTitle className="mt-5 text-title">Booking {lookup.bookingRef}</HTitle>
          <p className="mt-3 text-body leading-6 text-muted">Status: {lookup.status.replace(/_/g, ' ')}. To view the full confirmation, use the secure link from your booking — it carries your access key.</p>
        </section>
      </PhoneViewport>
    );
  }

  const confirmation = lookup;
  const live = confirmation.live;
  // Demo 2026-12-02, mock mode only: the demo has no access key, so its cards get a stand-in one
  // (the mock services accept any), and its actions move between demo stages instead of calling
  // Stripe or the cancel function.
  const demoInfo = confirmation.demo;
  const token = accessToken ?? (demoInfo ? 'demo' : undefined);
  const demoHref = (state: string) =>
    demoInfo ? `/booking/${encodeURIComponent(confirmation.bookingRef)}?demo=${encodeURIComponent(JSON.stringify({ v: confirmation.vehicle.slug, s: demoInfo.start, e: demoInfo.end, p: demoInfo.pickupTime, st: state }))}` : undefined;
  // Demo 2026-12-02: the mock confirmation carries the request's own dates and pickup time (it
  // used to fall back to today's default range, so the demo showed other dates than were picked).
  const baseCart = createBookingCart({ operator: confirmation.team, vehicle: confirmation.vehicle });
  const cart = !live && confirmation.demo
    ? recomputeBookingCart({ ...baseCart, dates: { start: confirmation.demo.start, end: confirmation.demo.end }, pickupTime: confirmation.demo.pickupTime })
    : baseCart;
  // T-3: booking instants render in the TEAM's timezone — `.slice(0, 10)` read
  // the UTC date and shifted evening pickups a day for eastern tenants; the
  // "10:00 AM" pickup tile was mock-cart bleed while the renter's real chosen
  // time (inside start_at) was discarded.
  const tz = live?.timezone ?? cart.operator.timezone ?? 'UTC';
  const pickupLabel = live ? (tzTimeLabel(live.startAt, tz) || cart.pickupTime) : cart.pickupTime;
  // totalLabel is defined below, after exotiqLegCents — the headline "Total"
  // must be the renter's FULL total, and live.totalCents alone is only the
  // operator leg (T-7).

  // M6c: terminal marketplace states get a banner, not the reservation UI.
  const TERMINAL: Record<string, { badge: string; title: string; note: string }> = {
    cancelled: { badge: 'Cancelled', title: 'This booking was cancelled.', note: 'The dates have been released. Book again any time.' },
    refunded: { badge: 'Refunded', title: 'Cancelled & refunded in full.', note: 'Both charges were refunded — allow 5–10 business days to appear on your statement.' },
    declined: { badge: 'Declined', title: 'The operator declined this booking.', note: 'Any captured payment is refunded in full automatically.' },
    payment_expired: { badge: 'Expired', title: 'The payment window closed.', note: 'The dates were released. Book again any time — approval is usually faster the second time.' },
  };
  const terminal = live ? TERMINAL[live.status] : undefined;
  // Demo 2026-12-02: the heading says what has actually happened. A request is not a reservation:
  // until the operator approves and the renter pays, nothing is held or charged. (It used to read
  // "Reserved" / "Your <make> is reserved." for every state that was not declined or expired.)
  const paid = Boolean(live?.paidAt) || live?.status === 'confirmed';
  const approved = live?.status === 'pending_payment';
  const state = paid
    ? { badge: 'Confirmed', title: `Your ${cart.vehicle.make} is booked.`, sub: 'Paid in full.' }
    : approved
      ? { badge: 'Approved', title: 'Approved. Pay to confirm.', sub: 'Pay before the deadline to confirm your booking.' }
      : { badge: 'Request sent', title: 'Request sent', sub: `${cart.operator.name} is reviewing your request. Nothing has been charged yet.` };
  // The operator's email and phone appear once the booking is paid (owner decision, 2026-12-01):
  // before that the operator reaches the renter, and questions go through the confirmation email.
  const contactShared = Boolean(live?.paidAt);
  const returnNotice = resolveReturnNotice({ payment });
  // Computed ONCE. This sum was open-coded in three places and every one of them
  // summed only platform + protection, so the payment screen quoted $1,224 on a
  // booking that charged $1,258.70. Four components, one definition.
  const exotiqLegCents = live
    ? (live.platformFeeCents ?? 0) + (live.protectionTotalCents ?? 0) + (live.stateFeeCents ?? 0) + (live.processingFeeCents ?? 0)
    : 0;
  // Under a tile that says "Total", live.totalCents alone understated the
  // renter's real number by the entire Exotiq leg — on the same screen that
  // then charges the full amount (T-7, audit-confirmed blocker).
  const totalLabel = live
    ? formatMoney(live.totalCents + exotiqLegCents)
    : formatMoney(cart.totals.grandTotalCents);
  const cancellable = Boolean(
    live && token && !terminal && live.platformFeeCents !== undefined &&
    ['requested', 'pending_documents', 'pending_payment', 'confirmed'].includes(live.status),
  );

  // Demo 2026-12-02 (owner: "make it super luxury and impressive"): the car full width, the trip
  // at a glance, and where the booking stands as a timeline of the real steps in their real order.
  const startIso = live ? tzDate(live.startAt, tz) : cart.dates.start;
  const endIso = live ? tzDate(live.endAt, tz) : cart.dates.end;
  const tripDays = Math.max(1, daysBetween(startIso, endIso));
  const place = `${cart.operator.city}, ${cart.operator.state}`;
  const idVerified = Boolean(live?.identityVerified);
  const timeline: TimelineStep[] = [
    { key: 'request', title: 'Request sent', note: paid ? 'Your request reached the rental company.' : 'Nothing has been charged.', stage: 'done' },
    {
      key: 'approve',
      title: approved || paid ? `Approved by ${cart.operator.name}` : `${cart.operator.name} reviews it`,
      note: approved || paid ? 'Your dates are held for you.' : 'They check the dates and your details now.',
      stage: approved || paid ? 'done' : 'now',
    },
    {
      key: 'pay',
      title: paid ? 'Paid' : 'Pay from your secure link',
      note: paid ? 'Paid in full.' : approved ? 'Pay before the deadline on the payment card.' : 'We email the link once approved. Nothing is charged before.',
      stage: paid ? 'done' : approved ? 'now' : 'next',
    },
    {
      key: 'verify',
      title: idVerified ? 'ID verified' : 'Verify your ID',
      note: idVerified ? 'The rental company has been told.' : 'About 2 minutes with your driver\u2019s license. You can do it now.',
      stage: idVerified ? 'done' : 'next',
      action: idVerified ? undefined : 'verify',
    },
    {
      key: 'pickup',
      title: 'Pick up your car',
      note: `${formatWeekdayDate(startIso)} at ${pickupLabel}, ${place}. The rental company collects a refundable deposit at pickup.`,
      stage: 'next',
    },
  ];

  return (
    <PhoneViewport className="font-[family-name:var(--font-drive-inter),system-ui,-apple-system,sans-serif]" closeHref={`/${cart.operator.slug}`} layout="page" roomy frameClassName={confirmationSidewaysFrameClassName}>
      {/* A page, not a step: on a laptop it opens into two columns, the car and the trip on the
          left and where the booking stands on the right. On a phone the same order stacks. A screen
          held sideways (`sideways:`) gets the two columns too: there the photo ran edge to edge
          at 4:3 and was taller than the screen, with the heading under the fold. Sideways the
          heading also comes before the photo (in the markup it stays after it): a phone held
          that way shows about 275px of page under its browser's bars, and with the photo first
          "Request sent" was below that (Safari, iPhone 16e, 2026-12-03). */}
      <section className="min-h-0 flex-1 overflow-y-auto px-4 pb-10 pt-0 [scrollbar-width:none] overscroll-y-contain lg:overflow-visible lg:px-8 lg:pb-20 lg:pt-10">
        <div className="mx-auto w-full max-w-[1120px] sideways:grid sideways:grid-cols-2 sideways:items-start sideways:gap-x-6 lg:grid lg:grid-cols-[minmax(0,1fr)_minmax(0,440px)] lg:items-start lg:gap-14">
        <div className="min-w-0 sideways:flex sideways:flex-col">
        {demoInfo && (
          // Demo only: lets reviewers see every stage of the same booking. Never rendered with live data.
          <nav aria-label="Demo booking stages" className="-mx-4 flex items-center gap-2 overflow-x-auto px-4 py-3 [scrollbar-width:none] sideways:-order-2 lg:mx-0 lg:px-0 lg:pt-0">
            <span className="shrink-0 text-body-sm text-faint">Demo view</span>
            {([['requested', 'Request sent'], ['approved', 'Approved'], ['paid', 'Paid'], ['cancelled', 'Cancelled']] as const).map(([state, label]) => (
              <a key={state} href={demoHref(state)} aria-current={demoInfo.state === state ? 'page' : undefined} className={`shrink-0 rounded-full border px-3 py-1.5 text-body-sm transition ${demoInfo.state === state ? 'border-gold/60 bg-gold/10 text-ink' : 'border-line2 text-muted hover:border-faint hover:text-ink'}`}>
                {label}
              </a>
            ))}
          </nav>
        )}
        {returnNotice && <div className="pt-3 sideways:-order-2 lg:pt-0"><ReturnNotice {...returnNotice} /></div>}
        {/* The car, edge to edge. Nothing sits on the photo but a pill with its own backdrop; the
            gradient settles into the page colour so the heading below reads on solid ground. */}
        <div className="relative -mx-4 aspect-[4/3] overflow-hidden bg-surface sideways:mx-0 sideways:mt-4 sideways:aspect-[16/9] sideways:rounded-2xl lg:mx-0 lg:aspect-[16/10] lg:rounded-3xl">
          {cart.vehicle.heroImage
            ? <div className={`absolute inset-0 animate-hero-settle ${terminal ? 'grayscale-[.85]' : ''}`}><FadeImage src={cart.vehicle.heroImage} alt={cart.vehicle.name} fill priority sizes="(min-width: 1024px) 640px, 100vw" className="object-cover object-[50%_55%]" /></div>
            : <div className="absolute inset-0 bg-gradient-to-br from-surface2 to-panel" />}
          <div aria-hidden className="absolute inset-0 bg-gradient-to-b from-transparent via-transparent to-panel sideways:to-black/30 lg:via-transparent lg:to-black/30" />
          {/* One-time celebration: a single champagne-gold sheen across the car. */}
          <div aria-hidden className="animate-gold-sheen pointer-events-none absolute inset-y-0 w-1/3" />
          <div className={`animate-reserve-pop absolute left-4 top-4 inline-flex items-center gap-2 rounded-full border px-3 py-1.5 text-body-sm backdrop-blur ${terminal ? 'border-line2 bg-panel/80 text-muted' : 'border-gold/40 bg-panel/75 text-ink'}`}>
            {!terminal && <span aria-hidden className="h-2 w-2 animate-pulse rounded-full bg-gold" />}
            Booking {confirmation.bookingRef}
          </div>
        </div>

        <div className="relative -mt-6 animate-rise-in [animation-delay:180ms] sideways:-order-1 sideways:mt-1 lg:mt-8">
          <h1 className="text-display leading-[1.1] text-ink" style={displaySerifStyle}>{terminal ? terminal.title : state.title}</h1>
          {!terminal && <p className="mt-2 text-body-lg leading-7 text-muted">{state.sub}</p>}
          {terminal && <p className="mt-2 text-body leading-6 text-muted">{terminal.note}</p>}
        </div>

        {/* The trip at a glance. */}
        <div className="mt-6 animate-rise-in overflow-hidden rounded-3xl border border-line bg-surface [animation-delay:320ms]">
          <div className="flex items-center gap-4 p-5">
            <div className="min-w-0 flex-1">
              <div className="text-title-sm leading-6 text-ink" style={serifStyle}>{cart.vehicle.name}</div>
              <div className="mt-1 text-body-sm text-muted">{cart.operator.name} · {place}</div>
            </div>
          </div>
          <div className="grid grid-cols-2 border-t border-line">
            <div className="p-5">
              <div className="text-body-sm text-faint">Pickup</div>
              <div className="mt-1 text-body-lg text-ink">{formatWeekdayDate(startIso)}</div>
              <div className="text-body text-muted">{pickupLabel}</div>
            </div>
            <div className="border-l border-line p-5">
              <div className="text-body-sm text-faint">Return</div>
              <div className="mt-1 text-body-lg text-ink">{formatWeekdayDate(endIso)}</div>
              <div className="text-body text-muted">{tripDays} {tripDays === 1 ? 'day' : 'days'}</div>
            </div>
          </div>
          <div data-money="trip-total" className="flex items-end justify-between gap-4 border-t border-line bg-surface2/60 px-5 py-4">
            <div>
              <div className="text-body text-ink">Total</div>
              <div className="text-body-sm text-faint">Includes all fees</div>
            </div>
            <div className="text-title font-semibold tabular-nums text-gold">{totalLabel}</div>
          </div>
          {!live && (
            /* Native disclosure: this screen renders on the server and works without JavaScript. */
            <details data-money="card" className="group border-t border-line">
              <summary className="flex min-h-12 cursor-pointer list-none items-center justify-between px-5 text-body-sm font-semibold text-gold [&::-webkit-details-marker]:hidden">
                Price details
                <ChevronDown size={16} aria-hidden className="transition-transform group-open:rotate-180 motion-reduce:transition-none" />
              </summary>
              <div className="space-y-2.5 px-5 pb-5 text-body">
                <ChargeLines
                  rentalLabel={<>Rental <span className="ml-1 text-body-sm text-faint">{cart.totals.days} × <Money cents={cart.vehicle.dailyRateCents} /></span></>}
                  rentalCents={cart.totals.operatorTotalCents}
                  protectionCents={cart.totals.protectionTotalCents}
                  serviceFeeCents={cart.totals.exotiqTotalCents - cart.totals.protectionTotalCents}
                />
                <p className="pt-1 text-body-sm leading-5 text-faint">Your card shows two charges once you pay: {cart.operator.name} for the rental and EXOTIQ RENT for the service fee{cart.totals.protectionTotalCents > 0 && ' and protection'}.</p>
              </div>
            </details>
          )}
        </div>

        {/* Booking-time snapshots (T-15): instructions are operator free text —
            plain text only, never interpreted as HTML or links. */}
        {live?.pickupInstructions && (
          <div className="mt-3 border-t border-line pt-3"><div className={`${microLabelClassName} text-faint`}>Pickup instructions</div><p className="mt-2 whitespace-pre-line text-body leading-6 text-muted">{live.pickupInstructions}</p></div>
        )}
        {live?.mileageLimitPerDay != null && live.mileageLimitPerDay > 0 && (
          <p className="mt-3 px-1 text-body-sm leading-5 text-faint">
            {live.mileageLimitPerDay} miles/day included{live.mileageOverageRate ? ` · then $${live.mileageOverageRate.toFixed(2)}/mile` : ''} — terms locked at booking.
          </p>
        )}

        </div>
        <div className="min-w-0 sideways:[&>*:first-child]:mt-0 lg:sticky lg:top-24">
        {terminal && (
          // A closed booking ends on a way forward, not a dead end.
          <div className="mt-8 rounded-3xl border border-line bg-surface p-5 lg:mt-0">
            <div className="text-title-sm text-ink" style={serifStyle}>Still want the {cart.vehicle.make}?</div>
            <p className="mt-1 text-body leading-6 text-muted">Pick new dates and send a fresh request.</p>
            <a href={`/${cart.operator.slug}/${cart.vehicle.slug}`} className={`mt-4 flex w-full items-center justify-center rounded-full px-5 py-4 text-body-lg font-semibold ${ctaClassName}`}>Book again</a>
          </div>
        )}
        {approved && <div className="mt-8 lg:mt-0">
          <div className="mb-8">
        {live && live.status === 'pending_payment' && live.paymentDueAt && token && (
          <PaymentCard
            bookingRef={confirmation.bookingRef}
            accessToken={token}
            dueAtIso={live.paymentDueAt}
            rentalCents={live.totalCents}
            platformFeeCents={live.platformFeeCents ?? 0}
            protectionTotalCents={live.protectionTotalCents ?? 0}
            stateFeeCents={live.stateFeeCents ?? 0}
            processingFeeCents={live.processingFeeCents ?? 0}
            operatorTaxCents={live.operatorTaxCents ?? 0}
            operatorTaxLabel={live.operatorTaxLabel}
            operatorName={cart.operator.name}
            demoPaidHref={demoHref('paid')}
          />
        )}
          </div>
        </div>}
        {!terminal && (
          <section aria-labelledby="booking-progress" className="mt-8 lg:mt-0">
            <h2 id="booking-progress" className="animate-rise-in text-title-sm text-ink [animation-delay:460ms]" style={serifStyle}>Where your booking stands</h2>
            <ol className="mt-5">
              {timeline.map((step, index) => (
                <li key={step.key} className="relative flex animate-rise-in gap-4 pb-7 last:pb-0" style={{ animationDelay: `${560 + index * 120}ms` }}>
                  {index < timeline.length - 1 && (
                    <span
                      aria-hidden
                      className={`absolute bottom-0 left-[15px] top-8 w-px ${step.stage === 'done' ? 'animate-line-draw bg-gold/60' : 'bg-line'}`}
                      style={step.stage === 'done' ? { animationDelay: `${760 + index * 120}ms` } : undefined}
                    />
                  )}
                  <TimelineDot stage={step.stage} delayMs={600 + index * 120} />
                  <div className="min-w-0 flex-1 pt-1">
                    <div className={`text-body-lg leading-6 ${step.stage === 'next' ? 'text-muted' : 'text-ink'}`}>
                      {step.title}
                      {step.stage === 'now' && <span className="ml-2 align-middle text-body-sm text-gold">Now</span>}
                    </div>
                    <p className="mt-1 text-body leading-6 text-faint">{step.note}</p>
                    {step.action === 'verify' && (
                      // Identity state is NOT inferable from booking status (an operator approving or
                      // editing a booking moves it on without any verification); the card resolves
                      // the truth from the identity endpoints.
                      <IdentityVerificationCard bare bookingRef={confirmation.bookingRef} confirmationToken={token} primary={!approved} />
                    )}
                  </div>
                </li>
              ))}
            </ol>
          </section>
        )}

        {live && live.paidAt && !terminal && (
          // Demo 2026-12-02: the receipt in the new look. Tax is INSIDE totalCents (operator leg
          // snapshot, T-11): it is named on the rental line, never added to a total again.
          <div data-money="card" className="mt-8 overflow-hidden rounded-3xl border border-line bg-surface">
            <div className="p-5">
              <div className="text-title-sm text-ink" style={serifStyle}>Receipt</div>
              <div className="mt-4 space-y-2.5 text-body">
                <ChargeLines
                  rentalLabel={<>Rental{(live.operatorTaxCents ?? 0) > 0 ? <span className="ml-1.5 text-body-sm text-faint">incl. {live.operatorTaxLabel ?? 'tax'}</span> : null}</>}
                  rentalCents={live.totalCents}
                  protectionCents={live.protectionTotalCents ?? 0}
                  serviceFeeCents={exotiqLegCents - (live.protectionTotalCents ?? 0)}
                />
              </div>
            </div>
            <div data-money="total" className="flex items-end justify-between gap-4 border-t border-line bg-surface2/60 px-5 py-4">
              <div className="text-body text-ink">Total paid</div>
              <div className="text-title font-semibold tabular-nums text-gold"><Money cents={live.totalCents + exotiqLegCents} /></div>
            </div>
            <p className="px-5 pb-5 pt-3 text-body-sm leading-5 text-faint">On your statement: {cart.operator.name} for the rental and EXOTIQ RENT for the service fee{(live.protectionTotalCents ?? 0) > 0 && ' and protection'}.</p>
          </div>
        )}
        {live && !terminal && !live.paidAt && live.status !== 'pending_payment' && (
          <div className="mt-4 border-t border-line pt-4">
            <div className="mb-1 text-body font-medium">Operator rental total</div>
            <div className="flex justify-between border-t border-line py-3 text-body"><span className="text-muted">Charged by {cart.operator.name}</span><Money cents={live.totalCents} /></div>
            <p className="text-body-sm leading-5 text-faint">{mentionProtect(live.protectionTotalCents) ? 'The service fee and protection are itemized at payment, once the operator approves.' : 'The service fee is itemized at payment, once the operator approves.'}</p>
          </div>
        )}

        <div className="mt-8 rounded-3xl border border-line bg-surface p-5"><div className="flex items-center gap-3"><div className="flex h-10 w-10 items-center justify-center rounded-full bg-surface2 text-ink">{initialsOf(cart.operator.name)}</div><div className="flex-1"><div className="text-body font-medium">{cart.operator.name}</div><div className="text-body-sm text-muted">{terminal ? (contactShared && cart.operator.phone ? 'Questions about this booking? Call any time.' : 'Questions about this booking? Reply to your confirmation email.') : contactShared ? 'Reach out any time before pickup' : 'Your rental company. They contact you before pickup.'}</div></div>{contactShared && (live?.supportEmail ?? cart.operator.supportEmail) && <a href={`mailto:${live?.supportEmail ?? cart.operator.supportEmail}`} className="rounded-full border border-line2 p-2 text-muted transition hover:text-ink" aria-label="Email operator"><Mail size={16} /></a>}{contactShared && (live?.supportPhone ?? cart.operator.phone) && <a href={`tel:${live?.supportPhone ?? cart.operator.phone}`} className="rounded-full border border-line2 p-2 text-muted transition hover:text-ink" aria-label="Call operator"><Phone size={16} /></a>}</div></div>
        {!terminal && (
          <ConfirmationActions
              bookingRef={confirmation.bookingRef}
              vehicleName={cart.vehicle.name}
              operatorName={cart.operator.name}
              teamSlug={cart.operator.slug}
              vehicleSlug={cart.vehicle.slug}
              startDate={live ? tzDate(live.startAt, tz) : cart.dates.start}
              endDate={live ? tzDate(live.endAt, tz) : cart.dates.end}
              pickupTime={pickupLabel}
              location={live ? (live.pickupAddress ?? `${cart.operator.city}, ${cart.operator.state}`) : cart.vehicle.pickupLocation.address}
            />
        )}
        {cancellable && live && token && (
          <CancelBookingCard
            bookingRef={confirmation.bookingRef}
            accessToken={token}
            pickupAtIso={live.startAt}
            paid={Boolean(live.paidAt)}
            timezone={tz}
            protectionCharged={(live.protectionTotalCents ?? 0) > 0}
            demoCancelledHref={demoHref('cancelled')}
          />
        )}
        </div>
        </div>
        <div className="mx-auto mt-12 w-full max-w-[1120px]"><SiteFooter /></div>
      </section>
    </PhoneViewport>
  );
}

type TimelineStep = { key: string; title: string; note: string; stage: 'done' | 'now' | 'next'; action?: 'verify' };

/** Done: a filled gold disc with a check. Now: a gold ring with a pulsing centre. Next: a quiet ring. */
function TimelineDot({ stage, delayMs = 0 }: { stage: TimelineStep['stage']; delayMs?: number }) {
  const pop = { animationDelay: `${delayMs}ms` };
  if (stage === 'done') {
    return <span aria-hidden style={pop} className="relative z-10 grid h-8 w-8 shrink-0 animate-dot-pop place-items-center rounded-full bg-gold text-goldInk ring-[6px] ring-gold/[.12]"><Check size={16} strokeWidth={2.5} /></span>;
  }
  if (stage === 'now') {
    return (
      <span aria-hidden style={pop} className="relative z-10 grid h-8 w-8 shrink-0 animate-dot-pop place-items-center rounded-full border-2 border-gold bg-panel">
        <span className="h-2.5 w-2.5 animate-pulse rounded-full bg-gold motion-reduce:animate-none" />
      </span>
    );
  }
  return <span aria-hidden style={pop} className="relative z-10 h-8 w-8 shrink-0 animate-dot-pop rounded-full border-2 border-line2 bg-panel" />;
}


type ReturnNoticeProps = { tone: 'good' | 'warn'; title: string; body: string };

/**
 * Acknowledges a renter coming back from Stripe Checkout. Without it the renter
 * completes a Stripe screen, returns to a visually identical page, and has no
 * idea whether it worked — which generates support contacts.
 *
 * `payment=success` deliberately does NOT claim the booking is confirmed:
 * Stripe redirects on its own schedule and the webhook that promotes the
 * booking may not have landed yet, so a "confirmed!" banner would contradict a
 * status still showing pending_payment two inches below it.
 *
 * The `?deposit=` branches are gone with the 2026-07-26 decision — Exotiq no
 * longer sends renters to any deposit-related Stripe page, so there is no such
 * return to acknowledge.
 */
function resolveReturnNotice({ payment }: { payment?: string }): ReturnNoticeProps | null {
  if (payment === 'success') {
    return {
      tone: 'good',
      title: 'Payment received',
      body: "We're confirming it with your bank. This page updates on its own — no need to pay again.",
    };
  }
  if (payment === 'cancelled') {
    return {
      tone: 'warn',
      title: 'Payment not completed',
      body: 'Your dates are still held. You can pay from this page any time before the deadline below.',
    };
  }
  return null;
}

function ReturnNotice({ tone, title, body }: ReturnNoticeProps) {
  const good = tone === 'good';
  return (
    <div
      role="status"
      className={`mb-3 rounded-xl border p-4 ${good ? 'border-line bg-surface' : 'border-warn/45 bg-warn/10'}`}
    >
      <div className={`text-body font-medium ${good ? 'text-ink' : 'text-warn'}`}>{title}</div>
      <p className="mt-1 text-body-sm leading-5 text-ink">{body}</p>
    </div>
  );
}
