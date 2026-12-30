-- Per-member profile photo (jpeg/webp data URL). Null → client shows initials.
alter table household_members
  add column if not exists avatar_data text;
