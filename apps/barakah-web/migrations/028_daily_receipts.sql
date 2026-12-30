-- Receipts on Daily transactions, such as a donation's tax receipt.
-- The file and its name are sealed with the server's post-quantum key before they are
-- stored; only its member's own Daily can add, open or remove one, and it goes with them.
create table if not exists daily_receipts (
  id text primary key,
  household_id text not null default 'home-1' references households(id),
  member_id text not null references household_members(id) on delete cascade,
  entry_id text not null,
  kind text not null check (kind in ('image/jpeg', 'image/png', 'image/webp', 'application/pdf')),
  size int not null check (size > 0 and size <= 1400000),
  body jsonb not null,
  created_at timestamptz not null default now()
);
create index if not exists daily_receipts_entry on daily_receipts (household_id, member_id, entry_id);

alter table daily_receipts enable row level security;
alter table daily_receipts force row level security;
drop policy if exists household_rows on daily_receipts;
create policy household_rows on daily_receipts
  using (household_id = current_setting('app.household', true) or current_setting('app.household', true) = '*')
  with check (household_id = current_setting('app.household', true) or current_setting('app.household', true) = '*');
