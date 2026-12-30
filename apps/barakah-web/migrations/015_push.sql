-- Web push: this server's signing keys, and the devices that asked for alerts.

create table if not exists push_keys (
  id int primary key check (id = 1),
  public_key text not null,
  private_key text not null,
  created_at timestamptz not null default now()
);

-- Tied to the sign-in on that device: signing out, "sign out all devices", a
-- password reset or removing the member deletes the row and stops its alerts.
create table if not exists push_subscriptions (
  id text primary key,
  member_id text not null references household_members(id) on delete cascade,
  session_id text not null references household_sessions(id) on delete cascade,
  endpoint text not null unique,
  p256dh text not null,
  auth text not null,
  topic_ledger boolean not null default true,
  topic_access boolean not null default true,
  topic_chat boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists push_subscriptions_member_idx on push_subscriptions (member_id);
create index if not exists push_subscriptions_session_idx on push_subscriptions (session_id);
