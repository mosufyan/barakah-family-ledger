-- The App owner console gets an authenticator of its own. Until now it held a copy of the founding
-- household owner's secret, so one leaked secret opened both the household and the console.
-- The console's secret is sealed the same way members' are (AES-256-GCM, TOTP_ENCRYPTION_KEY); its
-- recovery codes are kept as hashes only. Once the console's own authenticator is confirmed, the
-- copied secret in totp_secret is erased, which is why that column may now be empty.
-- Until then nothing changes: the console keeps taking the founding owner's codes.
--
-- Safe on a live database: app_owners has at most one row; these are catalogue-only changes
-- (new empty columns, one with a constant default, and one dropped NOT NULL) under a brief lock.
-- Safe to run twice.
-- To undo before anyone has enrolled: drop the console_* columns. After enrolment the copied
-- secret is gone on purpose; to go back, delete the app_owners row and let the founding owner
-- become the App owner again (/api/console/become).

alter table app_owners
  add column if not exists console_totp_secret text,
  add column if not exists console_totp_last_step bigint,
  add column if not exists console_totp_enabled_at timestamptz,
  add column if not exists console_totp_pending_cipher text,
  add column if not exists console_totp_pending_expires_at timestamptz,
  add column if not exists console_recovery_hashes jsonb not null default '[]'::jsonb;

alter table app_owners alter column totp_secret drop not null;
