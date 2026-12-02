import { getDataMode } from './config';

/**
 * Demo 2026-12-02 (owner: "price should be inclusive then from the start"): the daily figure a
 * renter sees while browsing includes Drive Exotiq's service fee, so the per-day price and the
 * trip total agree and nothing jumps at the dates step (the Turo approach; California's SB 478
 * also expects prices shown with mandatory fees, taxes aside).
 *
 * Demo data only. In mock mode the service fee is the operator's platform percentage, the same
 * arithmetic the demo total uses, so this figure times the days matches the total to within
 * rounding. With live data the figure stays the operator's rate: an all-in daily price there
 * has to come from the server (processing and state fees vary by booking), and the public read
 * functions do not return one yet. That is a Command Center change before this can ship.
 */
export function feesIncludedInDailyRate(): boolean {
  return getDataMode() !== 'supabase';
}

/** The daily rate to show while browsing, in cents, rounded to whole dollars when fees are in. */
export function displayDailyRateCents(dailyRateCents: number, operator?: { platformFeePercent?: number }): number {
  if (!feesIncludedInDailyRate()) return dailyRateCents;
  const feeRate = (operator?.platformFeePercent ?? 10) / 100;
  return Math.round((dailyRateCents * (1 + feeRate)) / 100) * 100;
}
