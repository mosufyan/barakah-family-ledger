-- Row rules for the tables that 026 and 030 left out, and narrower rights for the app's role.
--
-- 026 and 030 put the strict household rule on the tables that are only ever used inside a
-- household. This file goes through every other table, in three groups.
--
-- 1. Strict rule (same as 026: rows are seen and written inside their own household only)
--      assistant_s2s_sessions    a member's live voice sessions
--      assistant_quota_buckets   a member's assistant counts; the key starts with the member's id
--    Neither has a household column, so the rule finds the household through the member.
--
-- 2. Signed-in rule, for tables with a household (directly, or through a member or a shared file)
--    that must also be read BEFORE anyone is in a household: a session cookie, an invite link, a
--    reset link, a shared file's link and a sign-in try all arrive with no household yet, and the
--    row they name is how the household is found. These cannot take the strict rule. Instead:
--    a request with no household yet sees them as before, and from the moment a request belongs
--    to a household it sees and writes only that household's rows.
--      household_sessions, household_password_resets, mfa_challenges, household_oauth,
--      known_devices                                  (through the member)
--      household_invites, access_requests, secure_shares, security_events   (household_id)
--      secure_share_people                            (through the shared file)
--    Rows with no household (a request to join that went to the App owner, a failed sign-in at an
--    unknown email) are seen only where no household is chosen: the console and the sign-in pages.
--
-- 3. No row rule; the app role keeps only the rights its code uses (see the revokes below).
--      household_members    read by email to sign in; and an email is one person in the whole
--                           app, so a household must be able to ask "is this email taken?"
--      households           the list of households itself; read at every sign-in
--      push_subscriptions   one browser has one row; when another member signs in on it, that
--                           member takes the row over, whichever household the last one was in
--      app_owners, app_owner_sessions, app_console_log, app_starts, app_settings
--                           the App owner's own tables, outside every household
--      rate_limit_buckets, form_challenges, household_bootstrap_tokens
--                           counters and one-time tokens keyed by a hash, used before sign-in
--      rate_days, rate_months, push_keys, ops_failures, ops_marks
--                           app-wide facts with nothing of a household's in them
--
-- Safe on a live database with data: no row is read, written or rewritten. Each statement is a
-- catalogue change that needs the table for a moment (migrate.mjs gives up after 60 seconds
-- rather than queue behind a long query). Safe to run twice.
--
-- To undo, for each table in groups 1 and 2:
--   drop policy if exists household_rows on T;  drop policy if exists household_rows_signed_in on T;
--   alter table T no force row level security;  alter table T disable row level security;
-- and for group 3:
--   grant select, insert, update, delete on all tables in schema public to barakah_app;

-- 1. Strict rule, through the member.
do $$
declare
  t text;
  rule text;
  pairs text[][] := array[
    ['assistant_s2s_sessions', 'member_id'],
    ['assistant_quota_buckets', 'split_part(bucket_key, '':'', 1)']
  ];
begin
  for i in 1 .. array_length(pairs, 1) loop
    t := pairs[i][1];
    rule := format(
      'current_setting(''app.household'', true) = ''*'' or exists (select 1 from household_members m where m.id = %s and m.household_id = current_setting(''app.household'', true))',
      pairs[i][2]
    );
    execute format('alter table %I enable row level security', t);
    execute format('alter table %I force row level security', t);
    execute format('drop policy if exists household_rows on %I', t);
    execute format('create policy household_rows on %I using (%s) with check (%s)', t, rule, rule);
  end loop;
end;
$$;

-- 2. Signed-in rule. `home` is how a row's household is found.
do $$
declare
  t text;
  home text;
  rule text;
  pairs text[][] := array[
    ['access_requests', 'household_id = current_setting(''app.household'', true)'],
    ['household_invites', 'household_id = current_setting(''app.household'', true)'],
    ['secure_shares', 'household_id = current_setting(''app.household'', true)'],
    ['security_events', 'household_id = current_setting(''app.household'', true)'],
    ['household_oauth', 'exists (select 1 from household_members m where m.id = member_id and m.household_id = current_setting(''app.household'', true))'],
    ['household_password_resets', 'exists (select 1 from household_members m where m.id = member_id and m.household_id = current_setting(''app.household'', true))'],
    ['household_sessions', 'exists (select 1 from household_members m where m.id = member_id and m.household_id = current_setting(''app.household'', true))'],
    ['known_devices', 'exists (select 1 from household_members m where m.id = member_id and m.household_id = current_setting(''app.household'', true))'],
    ['mfa_challenges', 'exists (select 1 from household_members m where m.id = member_id and m.household_id = current_setting(''app.household'', true))'],
    ['secure_share_people', 'exists (select 1 from secure_shares s where s.id = share_id and s.household_id = current_setting(''app.household'', true))']
  ];
begin
  for i in 1 .. array_length(pairs, 1) loop
    t := pairs[i][1];
    home := pairs[i][2];
    -- No household chosen yet (or every household, for the vault and the console's counts): as before.
    rule := format('coalesce(current_setting(''app.household'', true), '''') in ('''', ''*'') or %s', home);
    execute format('alter table %I enable row level security', t);
    execute format('alter table %I force row level security', t);
    execute format('drop policy if exists household_rows_signed_in on %I', t);
    execute format('create policy household_rows_signed_in on %I using (%s) with check (%s)', t, rule, rule);
  end loop;
end;
$$;

-- 3. The app's role keeps only what the code uses. Deletes that follow a removed member or
--    household are done by the database itself and need no right of the app's.
do $$
begin
  if not exists (select 1 from pg_roles where rolname = 'barakah_app') then
    return;
  end if;
  -- The console's log can be added to and read, never changed or emptied.
  revoke update, delete, truncate on app_console_log from barakah_app;
  -- Security events are written, read and pruned by age; never edited.
  revoke update, truncate on security_events from barakah_app;
  revoke update on household_sessions, known_devices, ops_failures from barakah_app;
  -- Nothing in the app removes these. (A request to join is removed when the same person asks again,
  -- so no older copy of their details is kept: access_requests keeps its delete right.)
  revoke delete, truncate on app_owners, app_settings, app_starts, households, household_bootstrap_tokens,
    household_oauth, household_password_resets, secure_share_people,
    push_keys, ops_marks, rate_days, rate_months from barakah_app;
  revoke update on rate_days from barakah_app;
  -- The list of applied migrations is the migration runner's alone.
  if to_regclass('public.schema_migrations') is not null then
    revoke all on schema_migrations from barakah_app;
  end if;
exception when insufficient_privilege then
  raise notice 'barakah_app rights could not be narrowed; the row rules above still apply';
end;
$$;
