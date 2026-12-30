-- Each month's average exchange rate against one US dollar, so a past month's totals stay what they were.
-- Public figures only: nothing about any household is kept here.
create table if not exists rate_months (
  month text not null,
  code text not null,
  total double precision not null,
  days integer not null,
  source text not null check (source in ('ecb', 'live')),
  primary key (month, code)
);
