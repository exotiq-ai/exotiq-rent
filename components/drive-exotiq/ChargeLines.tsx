import type { ReactNode } from 'react';
import { Money } from './BookingChrome';
// TODO(PROTECT_ENABLED): see domain/booking/protect.ts. The Protect line shows only when the booking carries a Protect charge.

/**
 * The charge lines of the pay card, the paid receipt and the demo price details (2026-12-02 look):
 * the operator's rental, then what Drive Exotiq charges. Exotiq Protect is an optional product, not
 * part of the service fee (Terms 8.1), so a booking that carries a Protect charge shows it on its
 * own line (MP-30: a charge that will be collected is never hidden) and the service fee is the
 * platform fee, any state rental fee and card processing. Each line is tagged for the money checks.
 */
export function ChargeLines({ rentalLabel, rentalCents, protectionCents, serviceFeeCents }: {
  /** "Rental" with the surface's own note (the tax it includes, or days × the daily rate). */
  rentalLabel: ReactNode;
  rentalCents: number;
  protectionCents: number;
  serviceFeeCents: number;
}) {
  return (
    <>
      <div data-money-line="rental" className="flex justify-between gap-3"><span className="text-ink">{rentalLabel}</span><span className="tabular-nums text-ink"><Money cents={rentalCents} /></span></div>
      {protectionCents > 0 && (
        <div data-money-line="protect" className="flex justify-between gap-3"><span className="text-ink">Exotiq Protect</span><span className="tabular-nums text-ink"><Money cents={protectionCents} /></span></div>
      )}
      <div data-money-line="service-fee" className="flex justify-between gap-3"><span className="text-ink">Service fee</span><span className="tabular-nums text-ink"><Money cents={serviceFeeCents} /></span></div>
    </>
  );
}
