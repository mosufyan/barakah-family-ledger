-- PHASE B. RUN ONLY AFTER PHASE A IS VERIFIED ON LIVE.
--
-- This removes the readable copies of people's emails, names and reasons. It cannot be undone
-- from the database: afterwards the sealed records are the only copy, and they open only with
-- the server's data key (or a household's recovery key). Take a database backup first.
--
-- It is not in migrations/ on purpose, so no deploy runs it. Run it with
--   node scripts/personal.mjs finish --yes
-- which first checks that every row is sealed, opens, and matches its old columns, and refuses
-- otherwise. Each statement stands alone (no functions), and the whole file runs in one transaction.

alter table household_members alter column personal set not null;
alter table household_members alter column email_index set not null;
alter table household_members drop column email;
alter table household_members drop column name;

alter table household_invites alter column personal set not null;
alter table household_invites alter column email_index set not null;
alter table household_invites drop column email;
alter table household_invites drop column name;

alter table access_requests alter column personal set not null;
alter table access_requests alter column email_index set not null;
alter table access_requests drop column first_name;
alter table access_requests drop column last_name;
alter table access_requests drop column email;
alter table access_requests drop column reason;

alter table household_bootstrap_tokens alter column personal set not null;
alter table household_bootstrap_tokens alter column email_index set not null;
alter table household_bootstrap_tokens drop column email;

alter table household_oauth alter column personal set not null;
alter table household_oauth drop column email;

alter table app_owners alter column personal set not null;
alter table app_owners drop column email;

alter table app_starts alter column personal set not null;
alter table app_starts drop column email;
