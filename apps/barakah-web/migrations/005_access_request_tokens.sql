-- One-time tokens so the owner can approve/deny access requests from email.

alter table access_requests
  add column if not exists approve_token_hash text unique,
  add column if not exists approve_expires_at timestamptz;

create index if not exists access_requests_approve_token_idx
  on access_requests (approve_token_hash)
  where approve_token_hash is not null;
