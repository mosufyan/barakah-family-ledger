-- One-time household bootstrap tokens (emailed proof of owner inbox control).

create table if not exists household_bootstrap_tokens (
  id text primary key,
  email text not null,
  token_hash text not null unique,
  expires_at timestamptz not null,
  used_at timestamptz,
  created_at timestamptz not null default now()
);

create index if not exists household_bootstrap_tokens_email_idx
  on household_bootstrap_tokens (lower(email));
