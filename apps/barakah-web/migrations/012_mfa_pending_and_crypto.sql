-- Pending MFA enrollment (server-bound secret) — enable must match this row, not a client-supplied secret.

alter table household_members
  add column if not exists totp_pending_cipher text;

alter table household_members
  add column if not exists totp_pending_expires_at timestamptz;
