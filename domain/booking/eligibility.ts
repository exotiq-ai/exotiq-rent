/**
 * Who may book, as far as the renter site can tell before the request.
 *
 * Drive Exotiq's own floor for the booking driver is 21 on the pickup date (owner decision,
 * 2026-12-01). An operator may set a higher one through its policies; never a lower one.
 * The site checks the date of birth the renter types; it is not yet checked on the server.
 */
export const PLATFORM_MIN_DRIVER_AGE = 21;

/** Where a renter the form turns away can ask Drive Exotiq directly (the address the Terms give for support). */
export const SUPPORT_EMAIL = 'support@exotiq.ai';

/** The age this booking requires: the platform floor, or the operator's own if it is higher. */
export function minimumDriverAge(operatorMinimum?: number | null): number {
  return Math.max(PLATFORM_MIN_DRIVER_AGE, operatorMinimum ?? 0);
}
