-- Last TOTP time step used to sign in, so the same code cannot be replayed within its window.

alter table household_members
  add column if not exists totp_last_step bigint;
