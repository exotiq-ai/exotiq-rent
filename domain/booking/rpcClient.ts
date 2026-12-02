import { getFunctionsBaseUrl, getSupabaseAnonKey, getSupabaseUrl } from './config';

/**
 * Live (supabase-mode) client for the five M3 public read RPCs + signed
 * media. Row types mirror the RETURNS TABLE shapes in
 * exotiq-spark-mvp-flow/supabase/migrations/20260715220100_rent_public_read_rpcs.sql
 * exactly — adapters.ts converts them to domain types (cents, camelCase).
 */

export type RpcTeamRow = {
  slug: string;
  name: string;
  logo_url: string | null;
  city: string | null;
  state: string | null;
  timezone: string | null;
  /** Storefront-only fields. Optional because the marketplace teams RPC
   * (RpcMarketplaceTeamRow) omits them by contract and shares adaptTeam. */
  public_description?: string | null;
  currency?: string | null;
  /** Tenant carryover fields (2026-08-18) — CC Business Profile → "Renter
   * contact & pickup". Older responses omit them. */
  support_email?: string | null;
  support_phone?: string | null;
  pickup_address?: string | null;
  pickup_instructions?: string | null;
  /** Operator-chosen storefront hero image (CC team settings, 2026-11-16).
   * Null or absent: the storefront shows the first car's photo. */
  storefront_hero_url?: string | null;
};

export type RpcFleetVehicleRow = {
  vehicle_slug: string;
  name: string | null;
  make: string | null;
  model: string | null;
  year: number | null;
  color: string | null;
  daily_rate: number | string | null; // numeric dollars from Postgres
  hero_image_url: string | null;
  min_rental_days: number | null;
  /** MP-9 (2026-09-04): trailing column on all three fleet-shaped RPCs. Fixed
   * vocabulary (BODY_TYPES in marketplaceQuery.ts); null until a tenant sets
   * it in the Command Center. Optional so older responses still parse. */
  body_type?: string | null;
  /** Pending on public_team_fleet (Lovable handoff 2026-09-05); already on the marketplace fleet RPC. */
  photo_count?: number | null;
};

/**
 * M7f cross-tenant reads (exotiq-spark-mvp-flow migrations
 * 20260903234727_*.sql + 234839/234925). Zero arguments; both filter on
 * teams.marketplace_listed AND the storefront visibility predicates
 * (is_marketplace_team / is_marketplace_vehicle), fleet minus unlisted cars.
 * The teams row deliberately carries no contact, pickup, description or
 * currency fields — the grid needs none and the contract forbids PII.
 */
export type RpcMarketplaceTeamRow = Pick<RpcTeamRow, 'slug' | 'name' | 'logo_url' | 'city' | 'state' | 'timezone'> & {
  verified: boolean;
};

export type RpcMarketplaceFleetRow = RpcFleetVehicleRow & {
  team_slug: string;
  /** Visible, vehicle-confirmed gallery photos. 0 when the hero is the legacy image_url — the consumer floors it at 1. */
  photo_count: number | null;
  verified: boolean;
};

export type RpcVehiclePhoto = {
  url: string | null;
  thumbnail_url: string | null;
  display_order: number | null;
};

export type RpcVehicleDetailRow = RpcFleetVehicleRow & {
  team_slug: string;
  team_name: string;
  rate_3hr: number | string | null;
  rate_6hr: number | string | null;
  rate_multiday: number | string | null;
  default_mileage_limit: number | null;
  mileage_overage_rate: number | string | null;
  photos: RpcVehiclePhoto[] | null;
  pickup_city: string | null;
  pickup_state: string | null;
  timezone: string | null;
  currency: string | null;
};

export type RpcBusyRangeRow = {
  busy_start: string;
  busy_end: string;
};

export type RpcQuoteRow = {
  currency: string;
  rental_days: number;
  daily_rate_cents: number;
  rental_subtotal_cents: number;
  /** Added by the backend 2026-07-22 fee update; older responses omit it. */
  deposit_cents?: number;
  operator_total_cents: number;
  platform_fee_percent: number | string;
  platform_fee_cents: number;
  protection_tier: string;
  protection_daily_cents: number;
  protection_total_cents: number;
  /** 2% Exotiq take + Stripe's fee on the Exotiq leg. Added 2026-07-28. */
  processing_fee_cents?: number;
  /** Operator sales tax, inside the OPERATOR leg (operator_total_cents =
   * rental_subtotal + tax; fee base stays the untaxed rental). Set per team
   * in the Command Center. Added 2026-08-17; older responses omit all three. */
  operator_tax_rate?: number;
  operator_tax_label?: string;
  operator_tax_cents?: number;
  /** Per-day state vehicle-rental surcharge. Added 2026-07-28. */
  state_fee_cents?: number;
  /** Per-tenant state fee fields, added 2026-08-17 (verified live on the
   * exotics-by-the-bay quote): the server names the fee so the UI never
   * guesses a jurisdiction. Older responses omit all three. */
  state_code?: string;
  state_fee_label?: string;
  state_fee_daily_cents?: number;
  exotiq_total_cents: number;
  grand_total_cents: number;
};

export type SignedMediaResponse = {
  photos: Array<{ signedUrl: string; thumbnailUrl: string | null; displayOrder: number | null }>;
  expiresIn: number;
};

function headers(): Record<string, string> {
  return {
    'Content-Type': 'application/json',
    apikey: getSupabaseAnonKey(),
    Authorization: `Bearer ${getSupabaseAnonKey()}`,
  };
}

async function rpc<T>(name: string, args: Record<string, unknown>, options: { noStore?: boolean } = {}): Promise<T> {
  const response = await fetch(`${getSupabaseUrl()}/rest/v1/rpc/${name}`, {
    method: 'POST',
    headers: headers(),
    body: JSON.stringify(args),
    // Availability is booking-sensitive; catalog reads revalidate on a short
    // cycle so operator edits show up without redeploys.
    ...(options.noStore ? { cache: 'no-store' as const } : { next: { revalidate: 300 } }),
  });
  if (!response.ok) {
    throw new Error(`${name} failed (${response.status})`);
  }
  return response.json() as Promise<T>;
}

export async function fetchPublicTeam(teamSlug: string): Promise<RpcTeamRow | null> {
  const rows = await rpc<RpcTeamRow[]>('public_team_by_slug', { _team_slug: teamSlug });
  return rows[0] ?? null;
}

export async function fetchPublicTeamFleet(teamSlug: string): Promise<RpcFleetVehicleRow[]> {
  return rpc<RpcFleetVehicleRow[]>('public_team_fleet', { _team_slug: teamSlug });
}

export type RpcBusyVehicleRow = { team_slug: string; vehicle_slug: string };

/**
 * MP-10 (2026-09-04): cars out for any day of [_range_start, _range_end]
 * (both inclusive) on the same rule public_vehicle_availability applies —
 * blocking booking statuses with the team's pickup buffer, plus manual
 * blocks. Team-scoped calls are not gated on marketplace_listed, so a
 * storefront that opted out of the marketplace still filters correctly.
 * Uncached: availability is booking-sensitive.
 */
export async function fetchFleetBusy(rangeStart: string, rangeEnd: string, teamSlug?: string): Promise<RpcBusyVehicleRow[]> {
  return rpc<RpcBusyVehicleRow[]>(
    'public_fleet_busy',
    { _range_start: rangeStart, _range_end: rangeEnd, ...(teamSlug ? { _team_slug: teamSlug } : {}) },
    { noStore: true },
  );
}

export async function fetchMarketplaceTeams(): Promise<RpcMarketplaceTeamRow[]> {
  return rpc<RpcMarketplaceTeamRow[]>('public_marketplace_teams', {});
}

export async function fetchMarketplaceFleet(): Promise<RpcMarketplaceFleetRow[]> {
  return rpc<RpcMarketplaceFleetRow[]>('public_marketplace_fleet', {});
}

export async function fetchPublicVehicle(teamSlug: string, vehicleSlug: string): Promise<RpcVehicleDetailRow | null> {
  const rows = await rpc<RpcVehicleDetailRow[]>('public_vehicle_by_slug', {
    _team_slug: teamSlug,
    _vehicle_slug: vehicleSlug,
  });
  return rows[0] ?? null;
}

export async function fetchVehicleAvailability(
  teamSlug: string,
  vehicleSlug: string,
  rangeStart: string,
  rangeEnd: string,
): Promise<RpcBusyRangeRow[]> {
  return rpc<RpcBusyRangeRow[]>(
    'public_vehicle_availability',
    { _team_slug: teamSlug, _vehicle_slug: vehicleSlug, _range_start: rangeStart, _range_end: rangeEnd },
    { noStore: true },
  );
}

export async function fetchVehicleQuote(
  teamSlug: string,
  vehicleSlug: string,
  startDate: string,
  endDate: string,
  options: { protection?: 'premium' | 'standard' | 'decline' } = {},
): Promise<RpcQuoteRow | null> {
  const rows = await rpc<RpcQuoteRow[]>(
    'public_vehicle_quote',
    {
      _team_slug: teamSlug,
      _vehicle_slug: vehicleSlug,
      _start_date: startDate,
      _end_date: endDate,
      _options: options.protection ? { protection: options.protection } : {},
    },
    { noStore: true },
  );
  return rows[0] ?? null;
}

export type RpcBookingByRefRow = {
  booking_ref: string;
  status: string;
  team_slug: string | null;
  team_name: string | null;
  vehicle_slug: string | null;
  vehicle_name: string | null;
  start_at: string | null;
  end_at: string | null;
  total_cents: number | null;
  currency: string | null;
  authorized: boolean;
  /** MP-14 (handoff LOVABLE_HANDOFF_BOOKING_EMAIL_HASH_2026-09-04): sha256 hex of the booking's lowercased e-mail, only when authorized; absent until the backend ships it. */
  customer_email_hash?: string | null;
  /** M6b additions — undefined against a pre-M6b backend. */
  payment_due_at?: string | null;
  paid_at?: string | null;
  protection_tier?: string | null;
  platform_fee_cents?: number | null;
  protection_total_cents?: number | null;
  /** M6d fee columns. The Exotiq leg is these FOUR summed — reading only the
   * first two under-quotes the renter on the payment screen. */
  state_fee_cents?: number | null;
  processing_fee_cents?: number | null;
  /** Operator tax snapshot (inside total_cents). Added 2026-08-17. */
  operator_tax_cents?: number | null;
  operator_tax_label?: string | null;
  /** Carryover snapshots + team context (2026-08-18, verified on BK-03500).
   * pickup/mileage/cancellation are FROZEN at creation; contact + timezone
   * are live team reads the RPC joins in. */
  timezone?: string | null;
  identity_verified?: boolean | null;
  support_email?: string | null;
  support_phone?: string | null;
  pickup_address?: string | null;
  pickup_instructions?: string | null;
  mileage_limit_per_day?: number | null;
  mileage_overage_rate?: number | string | null;
  cancellation_policy?: string | null;
};

export async function fetchBookingByRef(bookingRef: string, token?: string): Promise<RpcBookingByRefRow | null> {
  const rows = await rpc<RpcBookingByRefRow[]>(
    'public_booking_by_ref',
    { _booking_ref: bookingRef, _token: token ?? null },
    { noStore: true },
  );
  return rows[0] ?? null;
}

export type CreateBookingRequest = {
  team_slug: string;
  vehicle_slug: string;
  start_date: string;
  end_date: string;
  pickup_time: string;
  protection: 'premium' | 'standard' | 'decline';
  driver: { name: string; email: string; phone: string };
  /** Renter accounts: proof that a signed-in renter verified driver.email (domain/accounts/proof.ts). Optional. */
  renter_proof?: string;
};

export type CreateBookingResponse = {
  booking_ref: string;
  confirmation_token: string;
  status: string;
  identity_verified: boolean;
  /** True when the backend accepted renter_proof for this address. Older backends leave it out. */
  renter_email_verified?: boolean;
};

export async function postCreateBooking(request: CreateBookingRequest): Promise<CreateBookingResponse> {
  const response = await fetch(`${getFunctionsBaseUrl()}/rent-create-booking`, {
    method: 'POST',
    headers: headers(),
    body: JSON.stringify(request),
    cache: 'no-store',
  });
  const body = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(body.error ?? `Booking could not be created (${response.status})`);
  }
  return body as CreateBookingResponse;
}

/**
 * M6b: start the hosted payment for an approved (pending_payment) booking.
 * Returns the Stripe Checkout URL. Distinguishes the partial-failure window
 * (rental captured, Exotiq leg settling) so the UI can show "finalizing"
 * instead of a dead pay button.
 */
export async function postRenterCheckout(bookingRef: string, token: string): Promise<{ url: string }> {
  const response = await fetch(`${getFunctionsBaseUrl()}/rent-checkout`, {
    method: 'POST',
    headers: headers(),
    body: JSON.stringify({ booking_ref: bookingRef, token }),
    cache: 'no-store',
  });
  const body = await response.json().catch(() => ({}));
  if (!response.ok) {
    const error = new Error(body.error ?? `Payment could not be started (${response.status})`);
    (error as Error & { code?: string }).code = body.code;
    throw error;
  }
  return body as { url: string };
}

/**
 * M6c: renter self-serve cancellation. Inside the forfeit window the server
 * demands acknowledge_forfeit=true on top of the UI warning.
 */
export async function postRenterCancel(
  bookingRef: string,
  token: string,
  acknowledgeForfeit = false,
): Promise<{ status: string; refunded: boolean }> {
  const response = await fetch(`${getFunctionsBaseUrl()}/rent-cancel-booking`, {
    method: 'POST',
    headers: headers(),
    body: JSON.stringify({ booking_ref: bookingRef, token, acknowledge_forfeit: acknowledgeForfeit }),
    cache: 'no-store',
  });
  const body = await response.json().catch(() => ({}));
  if (!response.ok) {
    const error = new Error(body.error ?? `Cancellation failed (${response.status})`);
    (error as Error & { code?: string }).code = body.code;
    throw error;
  }
  return body as { status: string; refunded: boolean };
}

export async function fetchSignedVehicleMedia(teamSlug: string, vehicleSlug: string): Promise<SignedMediaResponse> {
  const url = `${getFunctionsBaseUrl()}/rent-public-media?team=${encodeURIComponent(teamSlug)}&vehicle=${encodeURIComponent(vehicleSlug)}`;
  const response = await fetch(url, {
    headers: headers(),
    // Never cache this response: it contains 1-hour bearer-token URLs, and any
    // cache that outlives the token serves dead images. `revalidate: 300` was
    // not enough — Netlify's durable data cache served one build-time result
    // for six days (2026-08-19 → 08-25), so every EBTB detail page rendered
    // signed URLs that had expired an hour after the deploy.
    cache: 'no-store',
  });
  if (!response.ok) {
    // Media is progressive enhancement — a photo-less vehicle should not
    // take down the page. Callers fall back to RPC-provided URLs.
    return { photos: [], expiresIn: 0 };
  }
  return response.json() as Promise<SignedMediaResponse>;
}
