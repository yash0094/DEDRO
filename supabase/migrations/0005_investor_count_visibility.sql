-- =============================================================================
-- Migration 0005: investor_count_visibility
-- Run once in Supabase > SQL Editor. It keeps all data. Running it twice is refused. Never edit it after it has run anywhere.
-- =============================================================================
do $$ begin
  if to_regclass('public.schema_migrations') is null then
    raise exception 'Run the earlier migrations first: this database has no migration log yet (run supabase/adopt-baseline.sql once).';
  end if;
  if not exists (select 1 from public.schema_migrations where version = '0004') then
    raise exception 'Run the earlier migrations first: this database is not at 0004 yet.';
  end if;
  if exists (select 1 from public.schema_migrations where version = '0005') then
    raise exception 'Migration 0005 was already applied. Nothing was changed.';
  end if;
end $$;

-- Investors on the profile: the person chooses whether other people can see HOW MANY companies they invested in. Off by default.
-- Only a number is ever shared. The investments table itself stays private (policy "own investments").
alter table public.profiles add column show_investor_count boolean not null default false;

-- Returns the count to the owner always, and to other signed-in people only when the owner switched it on.
-- Otherwise it returns NULL, so the app hides the tile and the label completely. Companies = Private company and Equity entries,
-- counted once per company (by company, or by name when it is not linked to a DEDRO company).
create function public.investor_count(p_user uuid) returns integer
language plpgsql stable security definer set search_path = public as $$
declare shown boolean; n integer;
begin
  if auth.uid() is null or p_user is null then return null; end if;
  if p_user is distinct from auth.uid() then
    select show_investor_count into shown from public.profiles where id = p_user;
    if shown is not true then return null; end if;
  end if;
  select count(distinct coalesce(company_id::text, lower(btrim(name)))) into n
    from public.investments where user_id = p_user and category in ('Private company', 'Equity');
  return n;
end $$;
revoke all on function public.investor_count(uuid) from public, anon;
grant execute on function public.investor_count(uuid) to authenticated;


-- ---- keep these last two lines ----
notify pgrst, 'reload schema';
insert into public.schema_migrations (version, name) values ('0005', 'investor_count_visibility');
