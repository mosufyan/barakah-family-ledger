-- A fourth role: a Contributor keeps their own Daily, which counts in Family, and looks at Family without changing it.
--
-- Safe on a live database: it only widens which words the two role columns accept. No row changes, and every
-- role already given stays as it is. Safe to run twice.
-- To undo: first give every contributor another role, then put back the checks from 001_household.sql.

alter table household_members drop constraint if exists household_members_role_check;
alter table household_members add constraint household_members_role_check check (role in ('owner', 'editor', 'contributor', 'viewer'));
alter table household_invites drop constraint if exists household_invites_role_check;
alter table household_invites add constraint household_invites_role_check check (role in ('editor', 'contributor', 'viewer'));
