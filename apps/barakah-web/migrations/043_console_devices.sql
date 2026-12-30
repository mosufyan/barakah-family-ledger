-- A device that has fully signed in to the App console (email, password and a code) is remembered,
-- so that a stranger who uses up the sign-in limit all callers share cannot keep the App owner out.
-- The same idea as 031 for members, kept apart from it: a household's device counts for nothing here.
-- The device holds a random token in a cookie; only the token's hash is kept, for 90 days.
--
-- owner_id ties each row to the one app_owners row. The console password is only ever chosen when
-- that row is made (/api/console/become), so choosing a new one means the old row was removed, and
-- its remembered devices go with it. Setting up or replacing the authenticator removes them as well.
--
-- No household row rule: like the App owner's other tables, it is outside every household.
--
-- Safe on a live database: a new, empty table; nothing existing is touched beyond the brief lock on
-- app_owners (one row) that adding the reference takes. Safe to run twice.
-- To undo: drop table if exists console_devices;  (put back the code from before it first, or
-- confirming a new console authenticator fails)

create table if not exists console_devices (
  id text primary key,
  owner_id int not null default 1 references app_owners (id) on delete cascade,
  token_hash text not null unique,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null
);

do $$
begin
  if exists (select 1 from pg_roles where rolname = 'barakah_app') then
    grant select, insert, delete on console_devices to barakah_app;
    -- A remembered device is made and removed, never edited.
    revoke update, truncate on console_devices from barakah_app;
  end if;
exception when insufficient_privilege then
  raise notice 'console_devices grants skipped';
end;
$$;
