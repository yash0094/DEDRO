-- ONE-TIME, for a database that was set up BEFORE migrations existed (anything built from the old dedro-setup.sql).
-- It changes no data. It only creates the migration log and records that the baseline is already in place.
-- Safe to run twice. Fresh databases built from the new schema.sql do not need it.
create table if not exists public.schema_migrations (
  version    text primary key,
  name       text not null,
  applied_at timestamptz not null default now()
);
alter table public.schema_migrations enable row level security;
revoke all on public.schema_migrations from anon, authenticated;   -- only the SQL editor can read or write it
insert into public.schema_migrations (version, name) values ('0001', 'baseline') on conflict do nothing;
select version, name, applied_at from public.schema_migrations order by version;
