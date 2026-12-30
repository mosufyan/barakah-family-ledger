-- TOTP MFA + short-lived MFA login challenges.

alter table household_members
  add column if not exists totp_secret text;

alter table household_members
  add column if not exists totp_enabled_at timestamptz;

alter table household_members
  add column if not exists totp_recovery_hashes jsonb not null default '[]'::jsonb;

create table if not exists mfa_challenges (
  id text primary key,
  member_id text not null references household_members(id) on delete cascade,
  token_hash text not null unique,
  expires_at timestamptz not null,
  consumed_at timestamptz,
  created_at timestamptz not null default now()
);

create index if not exists mfa_challenges_member_idx on mfa_challenges (member_id);
create index if not exists mfa_challenges_expires_idx on mfa_challenges (expires_at);
