-- GOING BACK FROM PHASE A. Not run by any deploy.
--
-- Only for after the release from before this change is running again. Run it with
--   node scripts/personal.mjs undo --yes
-- which first writes every sealed row's details back into the old columns, and stops if any row
-- could not be written. It cannot be used after phase B: the old columns are gone by then.
-- Each statement stands alone (no functions), and the whole file runs in one transaction.

alter table household_members alter column email set not null;
drop index if exists household_members_email_index;
alter table household_members drop constraint if exists household_members_personal_sealed;
alter table household_members drop column if exists personal;
alter table household_members drop column if exists email_index;

alter table household_invites alter column email set not null;
drop index if exists household_invites_email_index;
alter table household_invites drop constraint if exists household_invites_personal_sealed;
alter table household_invites drop column if exists personal;
alter table household_invites drop column if exists email_index;

alter table access_requests alter column first_name set not null;
alter table access_requests alter column last_name set not null;
alter table access_requests alter column email set not null;
alter table access_requests alter column reason set not null;
drop index if exists access_requests_email_index;
alter table access_requests drop constraint if exists access_requests_personal_sealed;
alter table access_requests drop column if exists personal;
alter table access_requests drop column if exists email_index;

alter table household_bootstrap_tokens alter column email set not null;
drop index if exists household_bootstrap_tokens_email_index;
alter table household_bootstrap_tokens drop constraint if exists household_bootstrap_tokens_personal_sealed;
alter table household_bootstrap_tokens drop column if exists personal;
alter table household_bootstrap_tokens drop column if exists email_index;

alter table household_oauth drop constraint if exists household_oauth_personal_sealed;
alter table household_oauth drop column if exists personal;

alter table app_owners alter column email set not null;
alter table app_owners drop constraint if exists app_owners_personal_sealed;
alter table app_owners drop column if exists personal;

alter table app_starts alter column email set not null;
alter table app_starts drop constraint if exists app_starts_personal_sealed;
alter table app_starts drop column if exists personal;

delete from schema_migrations where name = '040_personal_sealed.sql'
