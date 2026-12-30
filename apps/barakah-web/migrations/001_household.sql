-- Shared household ledger: members, invites, sessions, one ledger document.

create table if not exists household_members (
  id text primary key,
  email text not null unique,
  name text not null default '',
  password_hash text not null,
  role text not null check (role in ('owner', 'editor', 'viewer')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists household_invites (
  id text primary key,
  email text not null,
  role text not null check (role in ('editor', 'viewer')),
  name text not null default '',
  token_hash text not null unique,
  invited_by text references household_members(id) on delete set null,
  expires_at timestamptz not null,
  accepted_at timestamptz,
  revoked_at timestamptz,
  created_at timestamptz not null default now()
);

create index if not exists household_invites_email_idx on household_invites (lower(email));

create table if not exists household_sessions (
  id text primary key,
  member_id text not null references household_members(id) on delete cascade,
  token_hash text not null unique,
  expires_at timestamptz not null,
  created_at timestamptz not null default now()
);

create index if not exists household_sessions_member_idx on household_sessions (member_id);

create table if not exists household_ledger (
  id int primary key check (id = 1),
  payload jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now(),
  updated_by text references household_members(id) on delete set null
);

insert into household_ledger (id, payload)
values (1, '{}'::jsonb)
on conflict (id) do nothing;
