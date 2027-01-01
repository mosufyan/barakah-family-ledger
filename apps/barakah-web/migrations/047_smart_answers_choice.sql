-- Each person's own yes to sending most of what they type or say to an AI service, so it is understood better.
--
-- Safe on a live database and safe to run twice: it only adds. Nobody has said yes until they do so themselves, so
-- every row starts empty, which means no.
--   smart_answers_at      when this person said yes. Null is no.
--   smart_answers_notice  the version of the notice they said yes to (lib/smartAnswers.js). A yes to an older notice
--                         does not count: the person is asked again.
-- It lives on the person's own row, so it goes when they leave or are removed.
-- A server from before this file never reads these columns, and sends nothing because of them.
-- To undo: alter table household_members drop constraint if exists household_members_smart_answers_check,
--            drop column if exists smart_answers_at, drop column if exists smart_answers_notice;

alter table household_members add column if not exists smart_answers_at timestamptz;
alter table household_members add column if not exists smart_answers_notice text;

alter table household_members drop constraint if exists household_members_smart_answers_check;
alter table household_members add constraint household_members_smart_answers_check check (
  (smart_answers_at is null) = (smart_answers_notice is null)
);
