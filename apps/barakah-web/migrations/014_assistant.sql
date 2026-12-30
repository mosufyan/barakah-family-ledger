-- migrations/014_assistant.sql
create table if not exists household_settings (
  key text primary key,
  value jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now(),
  updated_by text
);

insert into household_settings (key, value)
values ('assistant_policy', '{}'::jsonb)
on conflict (key) do nothing;

create table if not exists assistant_drafts (
  id text primary key,
  member_id text not null,
  checksum text not null,
  intent jsonb not null,
  expires_at timestamptz not null,
  created_at timestamptz not null default now()
);

create table if not exists assistant_quota_buckets (
  bucket_key text primary key,
  count int not null default 0,
  window_start timestamptz not null,
  updated_at timestamptz not null default now()
);

create table if not exists assistant_audit (
  id bigserial primary key,
  member_id text not null,
  action text not null,
  summary text not null,
  meta jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create table if not exists assistant_live_sessions (
  id text primary key,
  member_id text not null,
  status text not null default 'open',
  locale text not null default 'en-US',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists assistant_live_messages (
  id bigserial primary key,
  session_id text not null references assistant_live_sessions(id) on delete cascade,
  sender text not null,
  body text not null,
  created_at timestamptz not null default now()
);