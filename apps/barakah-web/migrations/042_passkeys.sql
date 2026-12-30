-- Passkeys: signing in with Face ID, a fingerprint or a device's screen lock instead of a password.
--
-- passkeys             one row for each passkey a member added. What identifies it (its name, its
--                      credential id, its public key) is sealed in `sealed` (lib/vault.js). It is found
--                      by the SHA-256 of its credential id, which is random, so nothing readable is kept.
--                      `counter` only ever goes up; a copy of a passkey that falls behind is refused.
-- passkey_challenges   the one-time question a device signs. Kept for 5 minutes, only as hashes, for one
--                      purpose: 'add' a passkey, 'sign-in' on the website, or 'app' to sign in on the
--                      iPhone app. The first and last are for one member. Using it deletes it.
--
-- Safe on a live database: two new, empty tables. Nothing existing is read, changed or locked beyond
-- the brief lock on household_members that adding a reference takes. Safe to run twice. The release
-- before this one never looks at them, so going back to it needs no change here.
-- To undo: drop table if exists passkey_challenges, passkeys;  (every passkey stops working;
-- passwords, codes and the other ways in are not affected)
--
-- 041 is not missing: it waits in migrations/later, to be run by hand.

create table if not exists passkeys (
  id text primary key,
  member_id text not null references household_members (id) on delete cascade,
  credential_hash text not null unique,
  sealed text not null check (sealed like 'pq1:%'),
  counter bigint not null default 0 check (counter >= 0),
  created_at timestamptz not null default now(),
  last_used_at timestamptz
);
create index if not exists passkeys_member_idx on passkeys (member_id);

create table if not exists passkey_challenges (
  id text primary key,
  purpose text not null check (purpose in ('add', 'sign-in', 'app')),
  member_id text references household_members (id) on delete cascade,
  token_hash text not null unique,
  challenge_hash text not null,
  expires_at timestamptz not null,
  -- Adding, and signing in on the app, is always for one member; signing in on the website is for nobody yet.
  check ((purpose = 'sign-in') = (member_id is null))
);
create index if not exists passkey_challenges_expires_idx on passkey_challenges (expires_at);
create index if not exists passkey_challenges_member_idx on passkey_challenges (member_id);

-- The signed-in rule of 033: read before anyone is in a household, as sign-in must; from the moment a
-- request belongs to a household it sees and writes only that household's rows.
do $$
declare
  t text;
  rule text := 'coalesce(current_setting(''app.household'', true), '''') in ('''', ''*'') or exists (select 1 from household_members m where m.id = member_id and m.household_id = current_setting(''app.household'', true))';
begin
  foreach t in array array['passkeys', 'passkey_challenges'] loop
    execute format('alter table %I enable row level security', t);
    execute format('alter table %I force row level security', t);
    execute format('drop policy if exists household_rows_signed_in on %I', t);
    execute format('create policy household_rows_signed_in on %I using (%s) with check (%s)', t, rule, rule);
  end loop;
end;
$$;

do $$
begin
  if exists (select 1 from pg_roles where rolname = 'barakah_app') then
    grant select, insert, update, delete on passkeys to barakah_app;
    grant select, insert, delete on passkey_challenges to barakah_app;
    -- A challenge is made and used up, never edited.
    revoke update, truncate on passkey_challenges from barakah_app;
  end if;
exception when insufficient_privilege then
  raise notice 'passkey grants skipped';
end;
$$;
