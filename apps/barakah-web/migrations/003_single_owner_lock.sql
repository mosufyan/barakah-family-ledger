-- Enforce at most one household owner (blocks concurrent bootstrap races).
create unique index if not exists household_members_one_owner_idx
  on household_members (role)
  where role = 'owner';
