-- Stored data is encrypted by the server before it gets here (lib/dataCrypto.js).

-- The owner's recovery key: only its public half, and a mark that this server made it.
create table if not exists data_recovery (
  id int primary key check (id = 1),
  key_id text not null,
  public_key text not null,
  mark text not null,
  created_by text references household_members(id) on delete set null,
  created_at timestamptz not null default now()
);

-- An older version of the server must never write readable data over encrypted data.
create or replace function household_ledger_stays_encrypted() returns trigger as $$
begin
  if old.payload ? 'pq' and not (new.payload ? 'pq') then
    raise exception 'encrypted data cannot be replaced by readable data';
  end if;
  return new;
end
$$ language plpgsql;

drop trigger if exists household_ledger_stays_encrypted on household_ledger;
create trigger household_ledger_stays_encrypted before update on household_ledger
  for each row execute function household_ledger_stays_encrypted();
