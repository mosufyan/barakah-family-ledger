-- Server-owned live speech-to-speech sessions so minute refunds cannot be
-- driven by client-supplied elapsed time or granted minutes.

create table if not exists assistant_s2s_sessions (
  id text primary key,
  member_id text not null,
  granted_minutes int not null,
  started_at timestamptz not null default now(),
  ended_at timestamptz
);

create index if not exists assistant_s2s_sessions_member_open_idx
  on assistant_s2s_sessions (member_id)
  where ended_at is null;
