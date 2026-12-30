-- People's own details are sealed before they get here (lib/personal.js): emails, names, and
-- why someone asked to join. Phase A of two.
--
-- Phase A (this file) only adds. Each table gets `personal`, the sealed record, and where an
-- email is looked up, `email_index`, a keyed hash of it. The old columns stay exactly as they
-- are, so nothing can be lost; they only stop being required, because new rows no longer fill
-- them. `node scripts/personal.mjs backfill` then seals the rows that were here before.
--
-- Phase B, migrations/later/041_personal_plain_dropped.sql, removes the old columns. It is not
-- run with the others: only by hand, after phase A is verified on live.

alter table household_members add column if not exists personal text;
alter table household_members add column if not exists email_index text;
alter table household_members alter column email drop not null;
-- One person per email, across every household: the rule moves to the index.
create unique index if not exists household_members_email_index on household_members (email_index);

alter table household_invites add column if not exists personal text;
alter table household_invites add column if not exists email_index text;
alter table household_invites alter column email drop not null;
create index if not exists household_invites_email_index on household_invites (email_index);

alter table access_requests add column if not exists personal text;
alter table access_requests add column if not exists email_index text;
alter table access_requests alter column first_name drop not null;
alter table access_requests alter column last_name drop not null;
alter table access_requests alter column email drop not null;
alter table access_requests alter column reason drop not null;
create index if not exists access_requests_email_index on access_requests (email_index);

alter table household_bootstrap_tokens add column if not exists personal text;
alter table household_bootstrap_tokens add column if not exists email_index text;
alter table household_bootstrap_tokens alter column email drop not null;
create index if not exists household_bootstrap_tokens_email_index on household_bootstrap_tokens (email_index);

alter table household_oauth add column if not exists personal text;
alter table app_owners add column if not exists personal text;
alter table app_owners alter column email drop not null;
alter table app_starts add column if not exists personal text;
alter table app_starts alter column email drop not null;

-- Only a sealed record may be stored there, never readable text.
do $$
declare
  t text;
begin
  foreach t in array array['household_members', 'household_invites', 'access_requests', 'household_bootstrap_tokens', 'household_oauth', 'app_owners', 'app_starts'] loop
    execute format('alter table %I drop constraint if exists %I', t, t || '_personal_sealed');
    execute format('alter table %I add constraint %I check (personal is null or personal like ''pq1:%%'')', t, t || '_personal_sealed');
  end loop;
end;
$$;
