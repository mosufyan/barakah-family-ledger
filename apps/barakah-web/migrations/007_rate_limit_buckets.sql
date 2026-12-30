-- Durable rate-limit buckets shared across instances (auth / access-request).

create table if not exists rate_limit_buckets (
  bucket_key text primary key,
  window_started_at timestamptz not null,
  hit_count int not null default 0 check (hit_count >= 0)
);

create index if not exists rate_limit_buckets_started_idx
  on rate_limit_buckets (window_started_at);
