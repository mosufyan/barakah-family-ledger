-- More tables whose rows belong to one household get the same rule as the money tables:
-- a query only sees and writes its own household's rows. These hold a household's settings
-- and assistant limits, the App owner's time-limited access to it, its live chats with the
-- owner, an ownership handover, and its wrapped recovery key.
-- Tables that are read before anyone has signed in (invites and private files opened by a
-- link, access requests, sign-in events) keep their filters in the app: nobody is in a
-- household yet at that point.

do $$
declare
  t text;
begin
  foreach t in array array['household_settings', 'household_grants', 'assistant_live_sessions', 'ownership_handovers', 'data_recovery'] loop
    execute format('alter table %I enable row level security', t);
    execute format('alter table %I force row level security', t);
    execute format('drop policy if exists household_rows on %I', t);
    execute format(
      'create policy household_rows on %I using (household_id = current_setting(''app.household'', true) or current_setting(''app.household'', true) = ''*'') '
      'with check (household_id = current_setting(''app.household'', true) or current_setting(''app.household'', true) = ''*'')',
      t
    );
  end loop;
end;
$$;
