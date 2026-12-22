-- =============================================================================
-- Migration 0018: find_and_trust
-- Run once in Supabase > SQL Editor. It keeps all data. Running it twice is refused. Never edit it after it has run anywhere.
-- =============================================================================
do $$ begin
  if to_regclass('public.schema_migrations') is null then
    raise exception 'Run the earlier migrations first: this database has no migration log yet (run supabase/adopt-baseline.sql once).';
  end if;
  if not exists (select 1 from public.schema_migrations where version = '0017') then
    raise exception 'Run the earlier migrations first: this database is not at 0017 yet.';
  end if;
  if exists (select 1 from public.schema_migrations where version = '0018') then
    raise exception 'Migration 0018 was already applied. Nothing was changed.';
  end if;
end $$;

-- =============================================================================
-- 1. The second sign-in step, for everyone who turns it on.
--    Until now only admin powers needed it. From now on, a person who has added an authenticator app gets nothing from the database
--    (tables, files or functions) with the password alone: the database waits for the code. People without one are not affected.
-- =============================================================================
create function public.second_step_ok() returns boolean language sql stable security definer set search_path = public as $$
  select auth.uid() is null
      or coalesce(auth.jwt() ->> 'aal', '') = 'aal2'
      or not exists (select 1 from auth.mfa_factors f where f.user_id = auth.uid() and f.status = 'verified') $$;

-- Functions do not look at row rules, so every request is also checked before it runs. Only the three the code screen needs are let through.
create function public.check_request() returns void language plpgsql stable security definer set search_path = public as $$
begin
  if coalesce(current_setting('request.path', true), '') ~ '/rpc/(my_second_step|log_second_step|second_step_wait)$' then return; end if;
  if not public.second_step_ok() then raise sqlstate 'PT403' using message = 'second_step_needed'; end if;
end $$;
revoke all on function public.second_step_ok() from public;
revoke all on function public.check_request() from public;
grant execute on function public.second_step_ok() to authenticated, service_role;
grant execute on function public.check_request() to anon, authenticated, service_role;   -- it runs as whoever is asking

-- Each person's own record of codes and changes (nobody reads it from the app). It limits wrong codes for everyone, not only admins.
create table public.second_step_events (
  id         bigint generated always as identity primary key,
  user_id    uuid not null references public.profiles(id) on delete cascade,
  event      text not null check (event in ('verified', 'failed', 'enrolled', 'removed')),
  created_at timestamptz not null default now()
);
create index on public.second_step_events (user_id, created_at desc);
alter table public.second_step_events enable row level security;
revoke all on public.second_step_events from anon, authenticated;
grant select on public.second_step_events to authenticated;   -- there is no read rule, so this shows nobody anything
create policy "guests are read-only (insert)" on public.second_step_events as restrictive for insert to authenticated with check (not public.is_guest());
create policy "guests are read-only (update)" on public.second_step_events as restrictive for update to authenticated using (not public.is_guest());
create policy "guests are read-only (delete)" on public.second_step_events as restrictive for delete to authenticated using (not public.is_guest());

create or replace function public.log_second_step(p_event text) returns text
language plpgsql security definer set search_path = public as $$
declare n int;
begin
  if auth.uid() is null or coalesce((auth.jwt() ->> 'is_anonymous')::boolean, false) then return 'not allowed'; end if;
  if p_event not in ('verified', 'failed', 'enrolled', 'removed') then return 'not_found'; end if;
  delete from public.second_step_events where user_id = auth.uid() and created_at < now() - interval '90 days';
  select count(*) into n from public.second_step_events where user_id = auth.uid() and created_at > now() - interval '1 hour';
  if n >= 60 then return 'rate_limited'; end if;
  if p_event = 'failed' then
    select count(*) into n from public.second_step_events where user_id = auth.uid() and event = 'failed' and created_at > now() - interval '15 minutes';
    if n >= 5 then return 'too_many_codes'; end if;
  end if;
  insert into public.second_step_events (user_id, event) values (auth.uid(), p_event);
  -- admins and moderators also stay in the admin log, as before
  insert into public.admin_log (admin_id, action, target, detail)
    select auth.uid(), 'second_step_' || p_event, 'self', coalesce(auth.jwt() ->> 'aal', 'aal1') from public.profiles where id = auth.uid() and role in ('admin', 'moderator');
  if p_event in ('enrolled', 'removed') then
    perform public.notify(auth.uid(), 'account', case when p_event = 'enrolled' then 'Second sign-in step turned on' else 'An authenticator app was removed from your account' end,
      'If this was not you, contact DEDRO at once.', '/security');
  end if;
  return 'ok';
end $$;
create or replace function public.second_step_wait() returns int language sql stable security definer set search_path = public as $$
  select case when count(*) >= 5 then greatest(1, ceil(extract(epoch from (min(created_at) + interval '15 minutes' - now())) / 60)::int) else 0 end
  from public.second_step_events where user_id = auth.uid() and event = 'failed' and created_at > now() - interval '15 minutes' $$;

-- =============================================================================
-- 2. Choose which notifications you get. Notices about your account and safety always arrive.
--    E-mails are a separate choice (update 0016): switching a kind off here does not change which e-mails come.
-- =============================================================================
create table public.notification_settings (
  user_id    uuid primary key references public.profiles(id) on delete cascade default auth.uid(),
  network    boolean not null default true,
  careers    boolean not null default true,
  business   boolean not null default true,
  finance    boolean not null default true,
  community  boolean not null default true,
  updated_at timestamptz not null default now()
);
alter table public.notification_settings enable row level security;
create policy "your notification choices" on public.notification_settings for select to authenticated using (user_id = auth.uid());
create policy "set your notification choices" on public.notification_settings for insert to authenticated with check (user_id = auth.uid());
create policy "change your notification choices" on public.notification_settings for update to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy "guests are read-only (insert)" on public.notification_settings as restrictive for insert to authenticated with check (not public.is_guest());
create policy "guests are read-only (update)" on public.notification_settings as restrictive for update to authenticated using (not public.is_guest());
create policy "guests are read-only (delete)" on public.notification_settings as restrictive for delete to authenticated using (not public.is_guest());
revoke all on public.notification_settings from anon, authenticated;
grant select on public.notification_settings to authenticated;
grant insert (network, careers, business, finance, community, updated_at), update (network, careers, business, finance, community, updated_at) on public.notification_settings to authenticated;

-- Runs after the e-mail trigger (triggers run in name order), then takes the muted notice out of the list.
create function public.drop_muted_notice() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.kind <> 'account' and exists (select 1 from public.notification_settings s where s.user_id = new.user_id
      and not case new.kind when 'network' then s.network when 'careers' then s.careers when 'business' then s.business when 'finance' then s.finance when 'community' then s.community else true end) then
    delete from public.notifications where id = new.id;
  end if;
  return null;
end $$;
revoke all on function public.drop_muted_notice() from public, anon, authenticated;
create trigger notifications_zz_muted after insert on public.notifications for each row execute function public.drop_muted_notice();

-- =============================================================================
-- 3. Switch the second-step check on: every table, stored files, and every request.
--    A new table in a later update needs the same "second step" rule; the database tests fail if one is missing.
-- =============================================================================
do $$ declare t record; begin
  for t in select c.relname from pg_class c where c.relnamespace = 'public'::regnamespace and c.relkind in ('r', 'p') and c.relrowsecurity loop
    execute format('create policy "second step" on public.%I as restrictive for all to authenticated using ((select public.second_step_ok())) with check ((select public.second_step_ok()))', t.relname);
  end loop;
end $$;
create policy "dedro: second step for files" on storage.objects as restrictive for all to authenticated using ((select public.second_step_ok())) with check ((select public.second_step_ok()));
do $$ begin
  if exists (select 1 from pg_roles where rolname = 'authenticator') then execute $q$alter role authenticator set pgrst.db_pre_request = 'public.check_request'$q$; end if;
end $$;
notify pgrst, 'reload config';

-- ---- keep these last two lines ----
notify pgrst, 'reload schema';
insert into public.schema_migrations (version, name) values ('0018', 'find_and_trust');
