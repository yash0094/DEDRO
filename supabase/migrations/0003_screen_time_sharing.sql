-- =============================================================================
-- Migration 0003: screen_time_sharing
-- Run once in Supabase > SQL Editor. It keeps all data. Running it twice is refused. Never edit it after it has run anywhere.
-- =============================================================================
do $$ begin
  if to_regclass('public.schema_migrations') is null then
    raise exception 'Run the earlier migrations first: this database has no migration log yet (run supabase/adopt-baseline.sql once).';
  end if;
  if not exists (select 1 from public.schema_migrations where version = '0002') then
    raise exception 'Run the earlier migrations first: this database is not at 0002 yet.';
  end if;
  if exists (select 1 from public.schema_migrations where version = '0003') then
    raise exception 'Migration 0003 was already applied. Nothing was changed.';
  end if;
end $$;

-- ---- your changes go here (use alter table / create function; never drop a table that holds users' data) ----

-- Screen time sharing ("parental control"), strictly opt-in. A person switches it on for themselves; only then does the app send
-- the seconds it was open. Only admins can read the totals, and only for people who switched it on. Switching it off deletes
-- that person's saved time. Days follow Indian time. The numbers are reported by the app itself, so they are not tamper-proof.

create table public.screen_time_consent (
  user_id    uuid primary key references public.profiles(id) on delete cascade,
  enabled    boolean not null default false,
  updated_at timestamptz not null default now()
);
create table public.screen_time_daily (
  user_id uuid not null references public.profiles(id) on delete cascade,
  day     date not null,
  seconds integer not null check (seconds between 0 and 86400),
  primary key (user_id, day)
);
alter table public.screen_time_consent enable row level security;
alter table public.screen_time_daily   enable row level security;
create policy "see own screen time sharing" on public.screen_time_consent for select to authenticated using (user_id = auth.uid());
create policy "see own screen time"         on public.screen_time_daily   for select to authenticated using (user_id = auth.uid());
-- No insert, update or delete policy and no table privilege: only the functions below write.
revoke all on public.screen_time_consent from anon;
revoke all on public.screen_time_daily   from anon;
revoke insert, update, delete on public.screen_time_consent from authenticated;
revoke insert, update, delete on public.screen_time_daily   from authenticated;
create policy "guests are read-only (insert)" on public.screen_time_consent as restrictive for insert to authenticated with check (not public.is_guest());
create policy "guests are read-only (update)" on public.screen_time_consent as restrictive for update to authenticated using (not public.is_guest());
create policy "guests are read-only (delete)" on public.screen_time_consent as restrictive for delete to authenticated using (not public.is_guest());
create policy "guests are read-only (insert)" on public.screen_time_daily as restrictive for insert to authenticated with check (not public.is_guest());
create policy "guests are read-only (update)" on public.screen_time_daily as restrictive for update to authenticated using (not public.is_guest());
create policy "guests are read-only (delete)" on public.screen_time_daily as restrictive for delete to authenticated using (not public.is_guest());

-- Switch sharing on or off for yourself.
create function public.set_screen_time_sharing(p_on boolean) returns text
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then return 'sign_in_required'; end if;
  if public.is_guest() then return 'guests_read_only'; end if;
  insert into public.screen_time_consent (user_id, enabled, updated_at) values (auth.uid(), coalesce(p_on, false), now())
    on conflict (user_id) do update set enabled = excluded.enabled, updated_at = now();
  if not coalesce(p_on, false) then delete from public.screen_time_daily where user_id = auth.uid(); end if;
  return 'ok';
end $$;
revoke all on function public.set_screen_time_sharing(boolean) from public, anon;
grant execute on function public.set_screen_time_sharing(boolean) to authenticated;

-- The app adds the seconds it was open (at most 5 minutes per call, 24 hours per day). Does nothing unless sharing is on.
create function public.log_screen_time(p_seconds integer) returns text
language plpgsql security definer set search_path = public as $$
declare d date := (now() at time zone 'Asia/Kolkata')::date; s integer := least(greatest(coalesce(p_seconds, 0), 0), 300);
begin
  if auth.uid() is null then return 'sign_in_required'; end if;
  if public.is_guest() or s = 0 then return 'ok'; end if;
  if not exists (select 1 from public.screen_time_consent where user_id = auth.uid() and enabled) then return 'ok'; end if;
  insert into public.screen_time_daily (user_id, day, seconds) values (auth.uid(), d, s)
    on conflict (user_id, day) do update set seconds = least(86400, public.screen_time_daily.seconds + s);
  return 'ok';
end $$;
revoke all on function public.log_screen_time(integer) from public, anon;
grant execute on function public.log_screen_time(integer) to authenticated;

-- Admins only: everyone who switched sharing on, with seconds for today, the last 7 days and the last 30 days.
create function public.admin_screen_time() returns table (person_id uuid, full_name text, username text, today_s bigint, week_s bigint, month_s bigint, shared_since timestamptz)
language plpgsql stable security definer set search_path = public as $$
declare d date := (now() at time zone 'Asia/Kolkata')::date;
begin
  if not public.is_admin() then raise exception 'not allowed'; end if;
  return query
    select p.id, p.full_name, p.username,
      coalesce(sum(t.seconds) filter (where t.day = d), 0)::bigint,
      coalesce(sum(t.seconds) filter (where t.day > d - 7), 0)::bigint,
      coalesce(sum(t.seconds) filter (where t.day > d - 30), 0)::bigint,
      k.updated_at
    from public.screen_time_consent k
    join public.profiles p on p.id = k.user_id
    left join public.screen_time_daily t on t.user_id = k.user_id
    where k.enabled
    group by p.id, p.full_name, p.username, k.updated_at
    order by 6 desc, p.full_name;
end $$;
revoke all on function public.admin_screen_time() from public, anon;
grant execute on function public.admin_screen_time() to authenticated;



-- ---- keep these last two lines ----
notify pgrst, 'reload schema';
insert into public.schema_migrations (version, name) values ('0003', 'screen_time_sharing');
