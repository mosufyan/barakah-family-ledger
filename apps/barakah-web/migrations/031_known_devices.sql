-- A device that has fully signed in to an account (password, and the code where there is one) is
-- remembered, so that a stranger who uses up the account's sign-in tries cannot lock its owner out.
-- The device holds a random token in a cookie; only the token's hash is kept here, for one member,
-- until it runs out. A new password, a reset or "sign out everywhere" removes the member's rows.
--
-- Safe on a live database: a new, empty table and its index; nothing existing is touched or locked
-- beyond the brief lock on household_members that adding the reference takes.
-- To undo: drop table if exists known_devices;  (sign-in then works exactly as before)

create table if not exists known_devices (
  id text primary key,
  member_id text not null references household_members (id) on delete cascade,
  token_hash text not null unique,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null
);

create index if not exists known_devices_member_idx on known_devices (member_id);
