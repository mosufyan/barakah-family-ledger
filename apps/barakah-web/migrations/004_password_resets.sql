-- One-time password reset tokens (hashed). Short-lived; single use.

create table if not exists household_password_resets (
  id text primary key,
  member_id text not null references household_members(id) on delete cascade,
  token_hash text not null unique,
  expires_at timestamptz not null,
  used_at timestamptz,
  created_at timestamptz not null default now()
);

create index if not exists household_password_resets_member_idx
  on household_password_resets (member_id);
