-- A file locked on the sender's device. The server never keeps the key that opens it.
create table if not exists secure_shares (
  id text primary key,
  member_id text not null references household_members(id) on delete cascade,
  -- Only a hash: reading the database does not give a working link.
  token_hash text not null,
  title text not null,
  body text not null,
  salt text not null,
  has_password boolean not null default false,
  max_opens int not null check (max_opens between 1 and 20),
  expires_at timestamptz not null,
  revoked_at timestamptz,
  created_at timestamptz not null default now()
);
create index if not exists secure_shares_member on secure_shares (member_id, created_at desc);

-- Who may open it. Each person proves their address with a code sent to it.
create table if not exists secure_share_people (
  id text primary key,
  share_id text not null references secure_shares(id) on delete cascade,
  email text not null,
  code_hash text,
  code_expires_at timestamptz,
  code_tries int not null default 0,
  codes_sent int not null default 0,
  codes_since timestamptz,
  misses int not null default 0,
  opens int not null default 0,
  last_opened_at timestamptz
);
create index if not exists secure_share_people_share on secure_share_people (share_id);
