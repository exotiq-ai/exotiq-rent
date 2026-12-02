-- Renter accounts, step 1 (2026-12-02, owner: "build renter accounts now with simple email verify").
-- Lives in the Exotiq-owned renter store `exotiq-renters`, apart from every operator login in the
-- Command Center. A renter signs in with their e-mail and a six-digit code; there are no passwords.
-- Server-only like the rest of this project: anon/authenticated revoked, RLS on with no policies.
-- NOT APPLIED: applying this to any project needs the owner's word.

create table public.renter_login_codes (
  id uuid primary key default gen_random_uuid(),
  email citext not null,
  -- HMAC-SHA256(secret, email:code); the code itself is never stored.
  code_hash text not null,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null,
  attempts smallint not null default 0,
  consumed_at timestamptz,
  ip_hash text
);
create index renter_login_codes_email_recent_idx on public.renter_login_codes (email, created_at desc);
create index renter_login_codes_ip_recent_idx on public.renter_login_codes (ip_hash, created_at desc);

create table public.renter_sessions (
  id uuid primary key default gen_random_uuid(),
  renter_id uuid not null references public.renters (id) on delete cascade,
  -- SHA-256 of the cookie's random token; the token itself is never stored.
  token_hash text not null unique,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null,
  last_seen_at timestamptz not null default now(),
  user_agent text
);
create index renter_sessions_renter_idx on public.renter_sessions (renter_id);

alter table public.renter_login_codes enable row level security;
alter table public.renter_sessions enable row level security;
revoke all on public.renter_login_codes from anon, authenticated;
revoke all on public.renter_sessions from anon, authenticated;
