-- Someone may let the rest of the household open their Daily. Off until they turn it on.
-- What stays private, and the list of changes, are encrypted inside the book itself.
alter table daily_books add column if not exists shared boolean not null default false;
