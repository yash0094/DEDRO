-- =============================================================================
-- Migration 0008: demo_data_support
-- Run once in Supabase > SQL Editor. It keeps all data. Running it twice is refused. Never edit it after it has run anywhere.
-- =============================================================================
do $$ begin
  if to_regclass('public.schema_migrations') is null then
    raise exception 'Run the earlier migrations first: this database has no migration log yet (run supabase/adopt-baseline.sql once).';
  end if;
  if not exists (select 1 from public.schema_migrations where version = '0007') then
    raise exception 'Run the earlier migrations first: this database is not at 0007 yet.';
  end if;
  if exists (select 1 from public.schema_migrations where version = '0008') then
    raise exception 'Migration 0008 was already applied. Nothing was changed.';
  end if;
end $$;

-- Demo (test) data support. Every seeded row carries is_demo = true so ONE script can remove all of it (scripts/demo/wipe-demo.sql).
do $$ declare t text; begin
  foreach t in array array['profiles','companies','follows','connections','posts','reactions','comments','communities','community_members',
      'events','registrations','ideas','idea_interests','campaigns','campaign_interests','jobs','wallets','wallet_entries','investments','valuations','kyc_requests','applications'] loop
    execute format('alter table public.%I add column is_demo boolean not null default false', t);
    execute format('create index %I on public.%I (is_demo) where is_demo', t || '_demo_idx', t);
  end loop;
end $$;

-- Nobody signed in can mark a row as demo, or un-mark one: the clean-up script deletes everything with is_demo = true, so this flag must stay out of users' hands.
-- (The seed and the wipe run as the database owner, which this does not affect.)
create function public.lock_is_demo() returns trigger
language plpgsql as $$
begin
  if current_user in ('anon', 'authenticated') then
    if tg_op = 'INSERT' then new.is_demo := false; else new.is_demo := old.is_demo; end if;
  end if;
  return new;
end $$;
do $$ declare t text; begin
  foreach t in array array['profiles','companies','follows','connections','posts','reactions','comments','communities','community_members',
      'events','registrations','ideas','idea_interests','campaigns','campaign_interests','jobs','wallets','wallet_entries','investments','valuations','kyc_requests','applications'] loop
    execute format('create trigger %I before insert or update on public.%I for each row execute function public.lock_is_demo()', t || '_lock_demo', t);
  end loop;
end $$;

-- A company can be a real listed company (ticker) and can have a map position (used by "near me").
alter table public.companies
  add column ticker text check (ticker is null or ticker ~ '^[A-Z0-9&-]{1,20}$'),
  add column listed boolean not null default false,
  add column lat double precision check (lat is null or lat between -90 and 90),
  add column lng double precision check (lng is null or lng between -180 and 180);
create unique index companies_ticker_uq on public.companies (ticker) where ticker is not null;
create index companies_geo_idx on public.companies (lat, lng) where lat is not null;

-- Daily closing prices and quarterly results of listed companies. Read-only for everyone: only the seed/import (database owner) writes them.
create table public.stock_prices (
  company_id uuid not null references public.companies(id) on delete cascade,
  day        date not null,
  close      numeric(14,2) not null check (close > 0),
  volume     bigint check (volume is null or volume >= 0),
  is_demo    boolean not null default true,
  primary key (company_id, day)
);
create table public.quarterly_results (
  company_id     uuid not null references public.companies(id) on delete cascade,
  quarter_end    date not null,
  revenue_cr     numeric(14,2),
  net_profit_cr  numeric(14,2),
  eps            numeric(10,2),
  source         text not null default '' check (char_length(source) <= 120),
  is_demo        boolean not null default true,
  primary key (company_id, quarter_end)
);
-- Where each demo image came from (author, source, licence), kept so attribution is never lost.
create table public.demo_credits (
  image_path text primary key check (char_length(image_path) <= 300),
  source_url text not null default '' check (char_length(source_url) <= 500),
  author     text not null default '' check (char_length(author) <= 120),
  source     text not null check (source in ('Unsplash','Pexels','Pixabay','Wikimedia Commons','DEDRO generated')),
  licence    text not null check (char_length(licence) <= 120),
  is_demo    boolean not null default true
);
do $$ declare t text; begin
  foreach t in array array['stock_prices','quarterly_results','demo_credits'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('create policy "signed-in people can read" on public.%I for select to authenticated using (true)', t);
    execute format('revoke all on public.%I from anon', t);
    execute format('revoke insert, update, delete on public.%I from authenticated', t);
  end loop;
end $$;

-- Admin screen: how many demo members exist, so the "Demo data" label can show. (Replaces the earlier admin_usage.)
create or replace function public.admin_usage() returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'not allowed'; end if;
  return jsonb_build_object('db_bytes', pg_database_size(current_database()),
    'storage_bytes', coalesce((select sum((metadata->>'size')::bigint) from storage.objects), 0),
    'db_limit', 524288000, 'storage_limit', 1073741824,
    'members', (select count(*) from public.profiles where not is_demo),
    'demo_members', (select count(*) from public.profiles where is_demo),
    'demo_companies', (select count(*) from public.companies where is_demo));
end $$;
revoke all on function public.admin_usage() from public, anon;
grant execute on function public.admin_usage() to authenticated;

-- ---- keep these last two lines ----
notify pgrst, 'reload schema';
insert into public.schema_migrations (version, name) values ('0008', 'demo_data_support');

-- Guests stay read-only on the new tables too (same rule as every other table).
do $$ declare t text; begin
  foreach t in array array['stock_prices','quarterly_results','demo_credits'] loop
    execute format('create policy "guests are read-only (insert)" on public.%I as restrictive for insert to authenticated with check (not public.is_guest())', t);
    execute format('create policy "guests are read-only (update)" on public.%I as restrictive for update to authenticated using (not public.is_guest())', t);
    execute format('create policy "guests are read-only (delete)" on public.%I as restrictive for delete to authenticated using (not public.is_guest())', t);
  end loop;
end $$;

-- Found by the attack suite: a signed-out visitor could call owns_highlight(). It only answers "no" for them, but visitors have no reason to run it.
revoke execute on function public.owns_highlight(uuid) from public, anon;
grant execute on function public.owns_highlight(uuid) to authenticated;
