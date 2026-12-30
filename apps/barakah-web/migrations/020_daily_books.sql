-- Everyday money (the phone app's Daily space): one private book per member.
-- Only its owner can read it through the app, and it goes when they do.
create table if not exists daily_books (
  member_id text primary key references household_members(id) on delete cascade,
  payload jsonb not null,
  updated_at timestamptz not null default now()
);
