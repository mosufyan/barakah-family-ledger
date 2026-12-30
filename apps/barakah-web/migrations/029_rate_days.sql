-- One exchange rate per day, shared by every server copy, so reloading the app never changes the family's totals.
-- Public figures only: nothing about any household is kept here.
create table if not exists rate_days (
  day date primary key,
  rates jsonb not null
);
