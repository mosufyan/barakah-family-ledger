-- One-time public form challenges (access request CSRF + human check).

create table if not exists form_challenges (
  id text primary key,
  purpose text not null default 'access-request',
  csrf_hash text not null,
  answer_hash text not null,
  expires_at timestamptz not null,
  consumed_at timestamptz,
  created_at timestamptz not null default now()
);

create index if not exists form_challenges_expires_idx
  on form_challenges (expires_at);
