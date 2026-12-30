-- Durable auth/security events. Emails and tokens are stored only as hashes.

create table if not exists security_events (
  id text primary key,
  kind text not null,
  member_id text references household_members(id) on delete set null,
  subject_hash text not null default '',
  created_at timestamptz not null default now()
);

create index if not exists security_events_kind_created_idx
  on security_events (kind, created_at desc);

create index if not exists security_events_subject_idx
  on security_events (kind, subject_hash, created_at desc);
