-- Owner-visible ops marks and short-lived failure streaks. No secrets or emails.

create table if not exists ops_marks (
  key text primary key,
  updated_at timestamptz not null default now()
);

create table if not exists ops_failures (
  id text primary key,
  kind text not null,
  path text not null default '',
  status integer not null default 500,
  created_at timestamptz not null default now()
);

create index if not exists ops_failures_kind_created_idx
  on ops_failures (kind, created_at desc);
