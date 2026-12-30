-- Remove local device PIN digests that were previously synced into the shared ledger.
update household_ledger
set payload = payload - 'ownerPassHash'
where id = 1
  and payload ? 'ownerPassHash';
