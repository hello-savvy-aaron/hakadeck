-- Pete's admin (docs/ADMIN-PLAN.md). Idempotent: `pnpm db:migrate` runs the
-- whole file every time, so every statement must be safe to re-run.

-- Every lead the site emails Pete about, saved before the email goes out.
create table if not exists leads (
  id           bigserial primary key,
  created_at   timestamptz not null default now(),
  kind         text not null check (kind in ('contact', 'guide', 'call')),
  name         text,
  email        text,
  phone        text,
  city         text,                 -- approx., from Vercel's IP geo headers
  project      text,                 -- "New deck · ~400 sq ft · Railings, Stairs"
  message      text,
  their_source text,                 -- what they picked in "How did you find us?"
  source       text,                 -- what the tracking says (describeSource)
  page         text,                 -- landing page, or the page a call was tapped on
  attribution  jsonb,                -- the raw first-touch payload
  photo_count  int not null default 0,
  status       text not null default 'new'
               check (status in ('new', 'called', 'quoting', 'won', 'lost')),
  won_amount   int,
  lost_reason  text,
  emailed      boolean not null default false
);
create index if not exists leads_created_at on leads (created_at desc);

-- Six-digit sign-in codes. Only a hash is kept; a code dies after 10 minutes,
-- 5 wrong tries, or one use.
create table if not exists admin_codes (
  id         bigserial primary key,
  email      text not null,
  code_hash  text not null,
  link_hash  text not null,
  expires_at timestamptz not null,
  attempts   int not null default 0,
  used       boolean not null default false
);
create index if not exists admin_codes_email on admin_codes (email, expires_at desc);

-- Signed-in browsers. The cookie holds a random token; only its hash is here.
create table if not exists admin_sessions (
  token_hash text primary key,
  email      text not null,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null
);

-- Face ID / Touch ID passkeys, one row per device.
create table if not exists admin_passkeys (
  id          text primary key,      -- base64url credential id
  email       text not null,
  public_key  bytea not null,
  counter     bigint not null default 0,
  transports  text[],
  label       text,
  created_at  timestamptz not null default now(),
  last_used   timestamptz
);

-- WebAuthn challenges, alive for 5 minutes. Keyed by a random id held in a
-- short-lived cookie, so sign-in with Face ID needs no email.
create table if not exists admin_challenges (
  id         text primary key,
  challenge  text not null,
  email      text,                   -- set when registering a new passkey
  expires_at timestamptz not null
);

-- Supabase serves the public schema through its REST API to anyone holding
-- the project's public (anon) key. RLS with no policies shuts that door; our
-- server connects as the owner role, which bypasses RLS, so the app is unaffected.
alter table leads            enable row level security;
alter table admin_codes      enable row level security;
alter table admin_sessions   enable row level security;
alter table admin_passkeys   enable row level security;
alter table admin_challenges enable row level security;

-- Leads screen (30 Nov): hand-added leads (a phone call, a referral) and when
-- a lead's status last moved.
alter table leads add column if not exists updated_at timestamptz;
alter table leads add column if not exists note text;          -- Pete's own note
alter table leads drop constraint if exists leads_kind_check;
alter table leads add constraint leads_kind_check
  check (kind in ('contact', 'guide', 'call', 'manual'));
