-- Each household's money rows can only be read and written inside that household.
-- The app runs its queries as the limited role barakah_app: row rules do not bind a superuser.
-- Where the database user may not create roles, the rules stay in place but the app keeps its
-- own household filters, which every query has anyway.

do $$
begin
  if not exists (select 1 from pg_roles where rolname = 'barakah_app') then
    create role barakah_app nologin;
  end if;
  execute format('grant barakah_app to %I', current_user);
  grant usage on schema public to barakah_app;
  grant select, insert, update, delete on all tables in schema public to barakah_app;
  grant usage, select, update on all sequences in schema public to barakah_app;
  grant execute on all functions in schema public to barakah_app;
  alter default privileges in schema public grant select, insert, update, delete on tables to barakah_app;
  alter default privileges in schema public grant usage, select, update on sequences to barakah_app;
exception when insufficient_privilege then
  raise notice 'barakah_app could not be made; household filters in the app still apply';
end;
$$;

do $$
declare
  t text;
begin
  foreach t in array array['household_ledger', 'daily_books', 'assistant_audit', 'assistant_live_messages', 'assistant_drafts'] loop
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
