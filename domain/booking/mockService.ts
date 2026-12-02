import { mockOperators, mockVehicles } from './mockData';
import { calculateBookingTotals } from './totals';
import type {
  IdentityVerificationStart,
  IdentityVerificationState,
  DemoBookingState,
  PublicBookingConfirmation,
  PublicTeamStorefront,
  PublicVehicleContext,
} from './publicContracts';

export async function getMockPublicTeamStorefront(teamSlug: string): Promise<PublicTeamStorefront | null> {
  const team = mockOperators.find((operator) => operator.slug === teamSlug);
  if (!team) return null;
  // Hidden vehicles are excluded here, not in the UI — mirrors server-side
  // marketplace visibility (the future RPCs never return non-visible rows).
  const vehicles = mockVehicles.filter((vehicle) => vehicle.operatorId === team.id && !vehicle.hidden);
  return { team, vehicles };
}

export async function getMockPublicVehicleContext(teamSlug: string, vehicleSlug: string): Promise<PublicVehicleContext | null> {
  const storefront = await getMockPublicTeamStorefront(teamSlug);
  if (!storefront) return null;
  const vehicle = storefront.vehicles.find((candidate) => candidate.slug === vehicleSlug);
  if (!vehicle) return null;
  return { team: storefront.team, vehicle };
}

export async function getMockBookingConfirmation(bookingRef: string, demo?: string): Promise<PublicBookingConfirmation | null> {
  if (!bookingRef.startsWith('BK-') && !bookingRef.startsWith('EXQ-')) return null;
  // Demo 2026-12-02: the demo request passes its car, dates and pickup time along (BookingFlow,
  // mock mode only), so the confirmation shows what was requested instead of a fixed car on
  // today's dates. Anything malformed falls back to the old fixed demo.
  const sent = parseDemoRequest(demo);
  const vehicle = (sent && mockVehicles.find((candidate) => candidate.slug === sent.vehicle)) || mockVehicles[0];
  const team = mockOperators.find((operator) => operator.id === vehicle.operatorId) ?? mockOperators[0];
  if (!sent || vehicle.slug !== sent.vehicle) return { bookingRef, team, vehicle };
  const demoInfo = { start: sent.start, end: sent.end, pickupTime: sent.pickupTime, state: sent.state };
  if (sent.state === 'requested') return { bookingRef, team, vehicle, demo: demoInfo };
  // Approved, paid and cancelled are shown the way a real booking shows them: through a `live`
  // record, so the demo exercises the same screen code as production. Figures come from the demo
  // engine for the requested dates; nothing here touches a backend.
  const timezone = team.timezone ?? 'America/Phoenix';
  const totals = calculateBookingTotals({
    dailyRateCents: vehicle.dailyRateCents,
    startDate: sent.start,
    endDate: sent.end,
    extras: [],
    protection: 'decline',
    operatorTaxRate: 0,
    platformFeeRate: (team.platformFeePercent ?? 10) / 100,
    depositHoldCents: vehicle.securityDepositCents,
  });
  const now = Date.now();
  const status = sent.state === 'approved' ? 'pending_payment' : sent.state === 'paid' ? 'confirmed' : 'cancelled';
  return {
    bookingRef,
    team,
    vehicle,
    demo: demoInfo,
    live: {
      status,
      startAt: zonedInstant(sent.start, sent.pickupTime, timezone),
      endAt: zonedInstant(sent.end, sent.pickupTime, timezone),
      totalCents: totals.operatorTotalCents,
      paymentDueAt: sent.state === 'approved' ? new Date(now + 47 * 3600_000).toISOString() : undefined,
      paidAt: sent.state === 'paid' ? new Date(now - 5 * 60_000).toISOString() : undefined,
      protectionTier: 'decline',
      platformFeeCents: totals.platformFeeCents,
      protectionTotalCents: 0,
      stateFeeCents: 0,
      processingFeeCents: 0,
      operatorTaxCents: 0,
      timezone,
      identityVerified: sent.state === 'paid',
      supportEmail: team.supportEmail,
      supportPhone: team.phone,
      pickupAddress: [vehicle.pickupLocation.address, vehicle.pickupLocation.city, vehicle.pickupLocation.state].filter(Boolean).join(', '),
    },
  };
}

/** The UTC instant of a wall-clock pickup ("10:00 AM") on a calendar day in a time zone. */
function zonedInstant(dateIso: string, timeLabel: string, timeZone: string): string {
  const match = /(\d{1,2}):(\d{2})\s*(AM|PM)/i.exec(timeLabel);
  const hours = match ? (Number(match[1]) % 12) + (match[3].toUpperCase() === 'PM' ? 12 : 0) : 10;
  const minutes = match ? Number(match[2]) : 0;
  const [year, month, day] = dateIso.split('-').map(Number);
  const guess = Date.UTC(year, month - 1, day, hours, minutes);
  const parts = new Intl.DateTimeFormat('en-US', { timeZone, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' }).formatToParts(new Date(guess));
  const part = (type: string) => Number(parts.find((p) => p.type === type)?.value ?? 0);
  const shown = Date.UTC(part('year'), part('month') - 1, part('day'), part('hour') % 24, part('minute'));
  return new Date(guess - (shown - guess)).toISOString();
}

const ISO_DAY = /^\d{4}-\d{2}-\d{2}$/;

const DEMO_STATES: DemoBookingState[] = ['requested', 'approved', 'paid', 'cancelled'];

function parseDemoRequest(raw?: string): { vehicle: string; start: string; end: string; pickupTime: string; state: DemoBookingState } | null {
  if (!raw) return null;
  try {
    const value = JSON.parse(raw) as Record<string, unknown>;
    const { v, s, e, p } = value;
    if (typeof v !== 'string' || typeof s !== 'string' || typeof e !== 'string' || typeof p !== 'string') return null;
    if (!ISO_DAY.test(s) || !ISO_DAY.test(e) || e <= s || p.length > 20) return null;
    const state = DEMO_STATES.includes(value.st as DemoBookingState) ? (value.st as DemoBookingState) : 'requested';
    return { vehicle: v, start: s, end: e, pickupTime: p, state };
  } catch {
    return null;
  }
}

// --- Identity verification (mock) ------------------------------------------
// Simulates the Stripe Identity flow shape (ID plan V1/V3): a session is
// started post-payment and the webhook-backed status endpoint flips it to
// verified. The mock verifies ~1.5s after start; live mode swaps this facade
// for the identity-create-session / identity-session-status edge functions.

const mockIdentitySessions = new Map<string, number>();

export async function startMockIdentityVerification(bookingRef: string): Promise<IdentityVerificationStart> {
  const sessionId = `vs_mock_${bookingRef}`;
  if (!mockIdentitySessions.has(sessionId)) {
    mockIdentitySessions.set(sessionId, Date.now());
  }
  return { sessionId, status: 'processing' };
}

export async function getMockIdentityVerificationState(sessionId: string): Promise<IdentityVerificationState> {
  const startedAt = mockIdentitySessions.get(sessionId);
  if (!startedAt) return { status: 'created', attemptsRemaining: 3 };
  const verified = Date.now() - startedAt > 1500;
  return { status: verified ? 'verified' : 'processing', attemptsRemaining: 3 };
}
