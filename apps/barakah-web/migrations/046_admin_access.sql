-- What the Barakah admin may see or change, given by the person it belongs to, always for a stated time.
--
-- Safe on a live database and safe to run twice: it only adds. Every grant already given stays as it is and keeps
-- its end: it was given for the yearly totals only, so that is all it opens ('totals').
--   what     'family' is Family and Zakat, given by the household's owner. 'daily' is one person's own Daily.
--   can      'totals', 'view' or 'edit'. Editing always has an end.
--   person   whose Daily, and only that person can give it.
--   ends_at  when a grant to look or edit ends. None means until it is turned off.
--   told_at  when the monthly reminder last went out, for a grant without an end.
-- A server from before this file reads only expires_at, and would open the yearly totals to any grant it finds. So
-- expires_at stays the end of a 'totals' grant alone; every other grant has it already over, and is closed there.
-- Each grant is a row of its own and is never made longer: a new choice ends the old row. So a key made for the
-- Barakah admin can later belong to exactly one grant, and end with it.
-- To undo: delete from household_grants where can <> 'totals', then drop what this file adds.

alter table household_grants add column if not exists what text not null default 'family';
alter table household_grants add column if not exists can text not null default 'totals';
alter table household_grants add column if not exists person text references household_members(id) on delete cascade;
alter table household_grants add column if not exists told_at timestamptz;
alter table household_grants add column if not exists ends_at timestamptz;

alter table household_grants drop constraint if exists household_grants_shape;
alter table household_grants add constraint household_grants_shape check (
  what in ('family', 'daily') and can in ('totals', 'view', 'edit')
  and ((what = 'daily') = (person is not null))
  and (what = 'family' or can <> 'totals')
  and (case when can = 'totals' then ends_at is null else expires_at <= created_at end)
  and (ends_at is not null or can <> 'edit')
);
create index if not exists household_grants_open_idx on household_grants (household_id, what, person) where revoked_at is null;

-- The Barakah admin asking for access. It opens nothing: only the person asked can give a grant.
create table if not exists grant_requests (
  id text primary key,
  household_id text not null references households(id) on delete cascade,
  what text not null check (what in ('family', 'daily')),
  can text not null check (can in ('view', 'edit')),
  person text references household_members(id) on delete cascade,
  asked_at timestamptz not null default now(),
  answered_at timestamptz,
  answer text check (answer in ('given', 'no', 'late')),
  check ((what = 'daily') = (person is not null)),
  check ((answered_at is null) = (answer is null))
);
create unique index if not exists grant_requests_one_open_idx on grant_requests (household_id, what, coalesce(person, '')) where answered_at is null;

alter table grant_requests enable row level security;
alter table grant_requests force row level security;
drop policy if exists household_rows on grant_requests;
create policy household_rows on grant_requests
  using (household_id = current_setting('app.household', true) or current_setting('app.household', true) = '*')
  with check (household_id = current_setting('app.household', true) or current_setting('app.household', true) = '*');

do $$
begin
  if exists (select 1 from pg_roles where rolname = 'barakah_app') then
    grant select, insert, update, delete on grant_requests to barakah_app;
  end if;
exception when insufficient_privilege then
  raise notice 'grant_requests grants skipped';
end;
$$;
