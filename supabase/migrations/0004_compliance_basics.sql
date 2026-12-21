-- =============================================================================
-- Migration 0004: compliance_basics
-- Run once in Supabase > SQL Editor. It keeps all data. Running it twice is refused. Never edit it after it has run anywhere.
-- =============================================================================
do $$ begin
  if to_regclass('public.schema_migrations') is null then
    raise exception 'Run the earlier migrations first: this database has no migration log yet (run supabase/adopt-baseline.sql once).';
  end if;
  if not exists (select 1 from public.schema_migrations where version = '0003') then
    raise exception 'Run the earlier migrations first: this database is not at 0003 yet.';
  end if;
  if exists (select 1 from public.schema_migrations where version = '0004') then
    raise exception 'Migration 0004 was already applied. Nothing was changed.';
  end if;
end $$;

-- ---- your changes go here (use alter table / create function; never drop a table that holds users' data) ----

-- Compliance basics (India's DPDP rules): 18+ confirmation, "download my data", and a data cleanup you can run.

-- 1. 18+ confirmation. Self-declared; nobody can set it directly, only confirm_adult() can.
alter table public.profiles add column adult_confirmed_at timestamptz;

create or replace function public.guard_profile() returns trigger
language plpgsql set search_path = public as $$
begin
  if not public.is_trusted() and (new.role is distinct from old.role or new.id is distinct from old.id
     or (new.plan is distinct from old.plan and coalesce(current_setting('dedro.plan_change', true), '') <> 'on')
     or (new.kyc_verified is distinct from old.kyc_verified and coalesce(current_setting('dedro.kyc_sync', true), '') <> 'on')
     or ((new.terms_accepted_at is distinct from old.terms_accepted_at or new.terms_version is distinct from old.terms_version
          or new.adult_confirmed_at is distinct from old.adult_confirmed_at)
         and coalesce(current_setting('dedro.terms', true), '') <> 'on')) then
    raise exception 'not allowed';
  end if;
  return new;
end $$;

create function public.confirm_adult() returns text
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null or public.is_guest() then return 'sign_in_required'; end if;
  perform set_config('dedro.terms', 'on', true);
  update public.profiles set adult_confirmed_at = coalesce(adult_confirmed_at, now()) where id = auth.uid();
  perform set_config('dedro.terms', 'off', true);
  return 'ok';
end $$;
revoke all on function public.confirm_adult() from public, anon;
grant execute on function public.confirm_adult() to authenticated;

-- 2. Download my data: everything that belongs to the signed-in person, as one JSON document.
-- It finds every table that points at profiles(id) and returns only the rows where that column is YOU, so a new table is covered automatically.
create function public.export_my_data() returns jsonb
language plpgsql stable security definer set search_path = public, auth as $$
declare me uuid := auth.uid(); r record; part jsonb; out jsonb;
begin
  if me is null then raise exception 'sign_in_required'; end if;
  select to_jsonb(p) into part from public.profiles p where p.id = me;
  out := jsonb_build_object('exported_at', now(), 'email', (select u.email from auth.users u where u.id = me), 'profile', part);
  for r in
    select distinct cl.relname as rel, a.attname as col
    from pg_constraint c
    join pg_class cl on cl.oid = c.conrelid
    join pg_namespace n on n.oid = cl.relnamespace and n.nspname = 'public'
    join pg_attribute a on a.attrelid = c.conrelid and a.attnum = c.conkey[1]
    where c.contype = 'f' and c.confrelid = 'public.profiles'::regclass and array_length(c.conkey, 1) = 1
    order by 1, 2
  loop
    execute format('select coalesce(jsonb_agg(to_jsonb(t)), ''[]''::jsonb) from (select * from public.%I where %I = $1 limit 2000) t', r.rel, r.col) into part using me;
    if part <> '[]'::jsonb then out := out || jsonb_build_object(r.rel || '.' || r.col, part); end if;
  end loop;
  return out;
end $$;
revoke all on function public.export_my_data() from public, anon;
grant execute on function public.export_my_data() to authenticated;

-- 3. Data cleanup (delete when the purpose is over). Admins and the SQL editor only.
-- Removes: guest accounts not used for 30 days, read notifications older than 180 days, closed support tickets older than a year,
-- screen time rows older than 60 days. It does NOT run by itself: press the button in Admin, or schedule it (docs/DATA_RETENTION.md).
create function public.purge_old_data() returns jsonb
language plpgsql security definer set search_path = public, auth as $$
declare g int; n int; t int; s int;
begin
  if not public.is_trusted() then raise exception 'not allowed'; end if;
  delete from auth.users where is_anonymous and coalesce(last_sign_in_at, created_at) < now() - interval '30 days';
  get diagnostics g = row_count;
  delete from public.notifications where read_at is not null and created_at < now() - interval '180 days';
  get diagnostics n = row_count;
  delete from public.support_tickets where status = 'closed' and created_at < now() - interval '365 days';
  get diagnostics t = row_count;
  delete from public.screen_time_daily where day < (now() at time zone 'Asia/Kolkata')::date - 60;
  get diagnostics s = row_count;
  return jsonb_build_object('old_guest_accounts', g, 'old_read_notifications', n, 'old_closed_tickets', t, 'old_screen_time_days', s);
end $$;
revoke all on function public.purge_old_data() from public, anon;
grant execute on function public.purge_old_data() to authenticated;



-- ---- keep these last two lines ----
notify pgrst, 'reload schema';
insert into public.schema_migrations (version, name) values ('0004', 'compliance_basics');
