-- Many households. Today's household becomes 'home-1'; its rows and encryption stay as they are.
-- New columns default to 'home-1' only until every insert names its household (removed in 027).

create table if not exists households (
  id text primary key,
  name text not null default '',
  status text not null default 'active' check (status in ('active', 'paused')),
  paused_at timestamptz,
  paused_reason text not null default '',
  created_at timestamptz not null default now()
);

insert into households (id, name) values ('home-1', 'Our household') on conflict (id) do nothing;

-- Members, and what belongs to them.
alter table household_members add column if not exists household_id text not null default 'home-1' references households(id);
alter table household_members add column if not exists status text not null default 'active' check (status in ('active', 'paused'));
create index if not exists household_members_household_idx on household_members (household_id);
drop index if exists household_members_one_owner_idx;
create unique index if not exists household_members_one_owner_idx on household_members (household_id) where role = 'owner';

alter table household_invites add column if not exists household_id text not null default 'home-1' references households(id);
create index if not exists household_invites_household_idx on household_invites (household_id);

-- Requests from the public page go to the App owner: no household.
alter table access_requests add column if not exists household_id text references households(id);
update access_requests set household_id = 'home-1' where household_id is null;

alter table security_events add column if not exists household_id text references households(id);
update security_events e set household_id = coalesce((select m.household_id from household_members m where m.id = e.member_id), 'home-1')
  where household_id is null;
create index if not exists security_events_household_idx on security_events (household_id, created_at desc);

-- One ledger per household.
alter table household_ledger drop constraint if exists household_ledger_id_check;
create sequence if not exists household_ledger_id_seq start 2;
alter table household_ledger alter column id set default nextval('household_ledger_id_seq');
alter table household_ledger add column if not exists household_id text not null default 'home-1' references households(id);
create unique index if not exists household_ledger_household_idx on household_ledger (household_id);

-- Settings per household.
alter table household_settings add column if not exists household_id text not null default 'home-1' references households(id);
alter table household_settings drop constraint if exists household_settings_pkey;
alter table household_settings add primary key (household_id, key);

-- One recovery key per household.
alter table data_recovery drop constraint if exists data_recovery_id_check;
create sequence if not exists data_recovery_id_seq start 2;
alter table data_recovery alter column id set default nextval('data_recovery_id_seq');
alter table data_recovery add column if not exists household_id text not null default 'home-1' references households(id);
create unique index if not exists data_recovery_household_idx on data_recovery (household_id);

-- Money and conversations.
alter table daily_books add column if not exists household_id text not null default 'home-1' references households(id);
alter table secure_shares add column if not exists household_id text not null default 'home-1' references households(id);
alter table assistant_audit add column if not exists household_id text not null default 'home-1' references households(id);
alter table assistant_drafts add column if not exists household_id text not null default 'home-1' references households(id);
alter table assistant_live_sessions add column if not exists household_id text not null default 'home-1' references households(id);
alter table assistant_live_messages add column if not exists household_id text not null default 'home-1' references households(id);
create index if not exists daily_books_household_idx on daily_books (household_id);
create index if not exists secure_shares_household_idx on secure_shares (household_id);

-- Help with money, only while the household's owner allows it.
create table if not exists household_grants (
  id text primary key,
  household_id text not null references households(id) on delete cascade,
  granted_by text references household_members(id) on delete set null,
  expires_at timestamptz not null,
  revoked_at timestamptz,
  created_at timestamptz not null default now()
);
create index if not exists household_grants_household_idx on household_grants (household_id, expires_at desc);

-- The App owner: one person, outside every household.
create table if not exists app_owners (
  id int primary key check (id = 1),
  email text not null,
  password_hash text not null,
  totp_secret text not null,
  totp_last_step bigint,
  created_at timestamptz not null default now()
);

create table if not exists app_owner_sessions (
  id text primary key,
  token_hash text not null unique,
  expires_at timestamptz not null,
  created_at timestamptz not null default now()
);

-- Private links that start a new household.
create table if not exists app_starts (
  id text primary key,
  token_hash text not null unique,
  email text not null,
  household_name text not null default '',
  expires_at timestamptz not null,
  used_at timestamptz,
  used_by_household text references households(id) on delete set null,
  withdrawn_at timestamptz,
  created_at timestamptz not null default now()
);

create table if not exists ownership_handovers (
  id text primary key,
  household_id text not null references households(id) on delete cascade,
  from_member text references household_members(id) on delete set null,
  to_member text references household_members(id) on delete set null,
  confirmed_at timestamptz not null default now(),
  due_at timestamptz not null,
  done_at timestamptz,
  stopped_at timestamptz
);
create unique index if not exists ownership_handovers_open_idx on ownership_handovers (household_id) where done_at is null and stopped_at is null;

-- Everything the App owner does. Rows can be added, never changed or removed.
create table if not exists app_console_log (
  id text primary key,
  at timestamptz not null default now(),
  action text not null,
  household_id text references households(id) on delete set null,
  member_id text,
  detail jsonb not null default '{}'::jsonb
);
create index if not exists app_console_log_at_idx on app_console_log (at desc);

create or replace function app_console_log_fixed() returns trigger language plpgsql as $$
begin
  raise exception 'The console log cannot be changed';
end;
$$;
drop trigger if exists app_console_log_fixed on app_console_log;
create trigger app_console_log_fixed before update or delete on app_console_log
  for each row execute function app_console_log_fixed();
drop trigger if exists app_console_log_no_truncate on app_console_log;
create trigger app_console_log_no_truncate before truncate on app_console_log
  for each statement execute function app_console_log_fixed();
