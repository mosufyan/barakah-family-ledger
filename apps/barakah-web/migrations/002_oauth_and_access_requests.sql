-- OAuth identities + invite-only access requests (emailed to owner).

alter table household_members
  alter column password_hash drop not null;

alter table household_members
  add column if not exists auth_provider text not null default 'password';

create table if not exists household_oauth (
  id text primary key,
  member_id text not null references household_members(id) on delete cascade,
  provider text not null check (provider in ('google', 'apple')),
  subject text not null,
  email text not null default '',
  created_at timestamptz not null default now(),
  unique (provider, subject)
);

create index if not exists household_oauth_member_idx on household_oauth (member_id);

create table if not exists access_requests (
  id text primary key,
  first_name text not null,
  last_name text not null,
  email text not null,
  reason text not null,
  status text not null default 'pending' check (status in ('pending', 'invited', 'dismissed')),
  created_at timestamptz not null default now(),
  reviewed_at timestamptz,
  reviewed_by text references household_members(id) on delete set null
);

create index if not exists access_requests_email_idx on access_requests (lower(email));
create index if not exists access_requests_status_idx on access_requests (status);
