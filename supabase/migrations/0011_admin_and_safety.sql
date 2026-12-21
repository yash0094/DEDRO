-- =============================================================================
-- Migration 0011: admin_and_safety
-- Run once in Supabase > SQL Editor. It keeps all data. Running it twice is refused. Never edit it after it has run anywhere.
-- =============================================================================
do $$ begin
  if to_regclass('public.schema_migrations') is null then
    raise exception 'Run the earlier migrations first: this database has no migration log yet (run supabase/adopt-baseline.sql once).';
  end if;
  if not exists (select 1 from public.schema_migrations where version = '0010') then
    raise exception 'Run the earlier migrations first: this database is not at 0010 yet.';
  end if;
  if exists (select 1 from public.schema_migrations where version = '0011') then
    raise exception 'Migration 0011 was already applied. Nothing was changed.';
  end if;
end $$;

-- ---- Readiness: people and roles for admins, pause switch for demo money, moderators, membership dates, error log, file rules, permissions ----

-- =============================================================================
-- 1. Settings: one row. Which kind of database this is, and the emergency switch for demo money.
-- =============================================================================
create table public.app_settings (
  id            boolean primary key default true check (id),
  environment   text not null default 'demo' check (environment in ('demo', 'staging', 'production')),
  demo_money_on boolean not null default true,
  updated_at    timestamptz not null default now(),
  updated_by    uuid references public.profiles(id) on delete set null
);
insert into public.app_settings default values;
alter table public.app_settings enable row level security;
create policy "signed-in people read settings" on public.app_settings for select to authenticated using (true);

create function public.admin_set_demo_money(p_on boolean, p_reason text) returns text
language plpgsql security definer set search_path = public as $$
begin
  if not public.is_admin() then return 'not allowed'; end if;
  if char_length(btrim(coalesce(p_reason, ''))) < 3 then return 'reason_required'; end if;
  update public.app_settings set demo_money_on = p_on, updated_at = now(), updated_by = auth.uid();
  insert into public.admin_log (admin_id, action, target, detail) values (auth.uid(), case when p_on then 'demo_money_on' else 'demo_money_off' end, 'everyone', left(btrim(p_reason), 300));
  return 'ok';
end $$;

-- While paused, nobody can start a money action. Refunds, reversals and the receiving half of a payment are not stopped here:
-- the starting half fails first, so the whole action is undone and nothing is taken.
create function public.guard_money_pause() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.kind in ('add', 'send', 'withdraw', 'ticket', 'pledge', 'pledge_in', 'pay') and not (select demo_money_on from public.app_settings) then
    raise exception 'money_paused';
  end if;
  return new;
end $$;
create trigger wallet_entries_pause before insert on public.wallet_entries for each row execute function public.guard_money_pause();

-- =============================================================================
-- 2. Paused accounts. A paused person can look around, download their data, write to support and delete their account. Nothing else.
-- =============================================================================
create table public.account_status (
  user_id      uuid primary key references public.profiles(id) on delete cascade,
  suspended_at timestamptz,
  reason       text not null default '' check (char_length(reason) <= 300),
  updated_at   timestamptz not null default now()
);
alter table public.account_status enable row level security;
create policy "own status or admins" on public.account_status for select to authenticated using (user_id = auth.uid() or public.is_admin());

-- Every table and every money function already asks is_guest() before it lets somebody change something. A paused account now gets the same answer as a guest.
create or replace function public.is_guest() returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce((auth.jwt() ->> 'is_anonymous')::boolean, false)
      or exists (select 1 from public.account_status s where s.user_id = auth.uid() and s.suspended_at is not null);
$$;

-- Guests could still edit their own profile row (and so pose as somebody). Closed.
create policy "guests are read-only (update)" on public.profiles as restrictive for update to authenticated using (not public.is_guest());

-- =============================================================================
-- 3. Admin: people, roles, pausing, complimentary membership
-- =============================================================================
create function public.admin_people(p_search text default '', p_filter text default 'all') returns table (
  user_id uuid, full_name text, username text, role text, account_type text, plan text, kyc_verified boolean, suspended_at timestamptz, reason text, created_at timestamptz, is_demo boolean, companies bigint)
language plpgsql stable security definer set search_path = public as $$
declare s text := '%' || replace(replace(replace(left(btrim(coalesce(p_search, '')), 60), '\', '\\'), '%', '\%'), '_', '\_') || '%';
begin
  if not public.is_admin() then raise exception 'not allowed'; end if;
  return query
    select p.id, p.full_name, p.username, p.role, p.account_type, p.plan, p.kyc_verified, a.suspended_at, coalesce(a.reason, ''), p.created_at, p.is_demo,
           (select count(*) from public.companies c where c.owner_id = p.id)
    from public.profiles p left join public.account_status a on a.user_id = p.id
    where (p.full_name ilike s or coalesce(p.username, '') ilike s)
      and case p_filter when 'admins' then p.role = 'admin' when 'paused' then a.suspended_at is not null when 'real' then not p.is_demo else true end
    order by (p.role = 'admin') desc, p.is_demo, p.created_at desc limit 50;
end $$;

create function public.admin_set_role(p_user uuid, p_admin boolean, p_reason text) returns text
language plpgsql security definer set search_path = public, auth as $$
declare t public.profiles;
begin
  if not public.is_admin() then return 'not allowed'; end if;
  if p_user = auth.uid() then return 'own_role'; end if;
  if char_length(btrim(coalesce(p_reason, ''))) < 3 then return 'reason_required'; end if;
  select * into t from public.profiles where id = p_user for update;
  if not found then return 'not_found'; end if;
  if p_admin and (t.is_demo or exists (select 1 from auth.users u where u.id = p_user and u.is_anonymous)
     or exists (select 1 from public.account_status s where s.user_id = p_user and s.suspended_at is not null)) then return 'cannot_be_admin'; end if;
  if (t.role = 'admin') = p_admin then return 'no_change'; end if;
  update public.profiles set role = case when p_admin then 'admin' else 'user' end where id = p_user;
  insert into public.admin_log (admin_id, action, target, detail) values (auth.uid(), case when p_admin then 'make_admin' else 'remove_admin' end, p_user::text, left(btrim(p_reason), 300));
  perform public.notify(p_user, 'account', case when p_admin then 'You are now a DEDRO admin' else 'You are no longer a DEDRO admin' end, left(btrim(p_reason), 200), case when p_admin then '/admin' else '' end);
  return 'ok';
end $$;

create function public.admin_set_suspended(p_user uuid, p_on boolean, p_reason text) returns text
language plpgsql security definer set search_path = public as $$
declare t public.profiles;
begin
  if not public.is_admin() then return 'not allowed'; end if;
  if p_user = auth.uid() then return 'own_role'; end if;
  if char_length(btrim(coalesce(p_reason, ''))) < 3 then return 'reason_required'; end if;
  select * into t from public.profiles where id = p_user;
  if not found then return 'not_found'; end if;
  if p_on and t.role = 'admin' then return 'is_admin'; end if;
  insert into public.account_status (user_id, suspended_at, reason) values (p_user, case when p_on then now() end, left(btrim(p_reason), 300))
    on conflict (user_id) do update set suspended_at = excluded.suspended_at, reason = excluded.reason, updated_at = now();
  insert into public.admin_log (admin_id, action, target, detail) values (auth.uid(), case when p_on then 'pause_account' else 'resume_account' end, p_user::text, left(btrim(p_reason), 300));
  perform public.notify(p_user, 'account', case when p_on then 'Your account is paused' else 'Your account is active again' end, left(btrim(p_reason), 200), '/support');
  return 'ok';
end $$;

-- =============================================================================
-- 4. Admin activity log: decisions made straight on a table are now recorded too
-- =============================================================================
-- Argument 1: the column that says whose row it is. Work on your own rows is ordinary use, not an admin action.
create function public.log_admin_change() returns trigger
language plpgsql security definer set search_path = public as $$
declare o jsonb := to_jsonb(old); n jsonb := case when tg_op = 'UPDATE' then to_jsonb(new) end; what text;
begin
  if auth.uid() is null or not public.is_admin() or (o ->> tg_argv[0]) is not distinct from auth.uid()::text then return null; end if;
  if tg_op = 'DELETE' then what := coalesce(nullif(o ->> 'title', ''), nullif(o ->> 'name', ''), o ->> 'body', '');
  else
    select string_agg(k || ': ' || coalesce(o ->> k, '-') || ' > ' || coalesce(n ->> k, '-'), ', ') into what
      from unnest(array['status', 'verified', 'held']) k where n ? k and (n -> k) is distinct from (o -> k);
    if what is null then return null; end if;
  end if;
  insert into public.admin_log (admin_id, action, target, detail)
    values (auth.uid(), left(case when tg_op = 'DELETE' then 'delete_' else 'update_' end || tg_table_name, 40), left(coalesce(o ->> 'id', o ->> 'user_id', ''), 80), left(what, 300));
  return null;
end $$;
create trigger companies_admin_log   after update or delete on public.companies       for each row execute function public.log_admin_change('owner_id');
create trigger kyc_admin_log         after update           on public.kyc_requests    for each row execute function public.log_admin_change('user_id');
create trigger reports_admin_log     after update           on public.reports         for each row execute function public.log_admin_change('reporter_id');
create trigger tickets_admin_log     after update           on public.support_tickets for each row execute function public.log_admin_change('user_id');
create trigger posts_admin_log       after update or delete on public.posts           for each row execute function public.log_admin_change('author_id');
create trigger comments_admin_log    after delete           on public.comments        for each row execute function public.log_admin_change('user_id');
create trigger threads_admin_log     after delete           on public.threads         for each row execute function public.log_admin_change('author_id');
create trigger communities_admin_log after delete           on public.communities     for each row execute function public.log_admin_change('created_by');
create trigger events_admin_log      after delete           on public.events          for each row execute function public.log_admin_change('created_by');
create trigger ideas_admin_log       after update or delete on public.ideas           for each row execute function public.log_admin_change('created_by');
create trigger campaigns_admin_log   after update           on public.campaigns       for each row execute function public.log_admin_change('company_id');
create index on public.admin_log (created_at desc);

-- =============================================================================
-- 5. Community moderators, chosen by the community's owner
-- =============================================================================
alter table public.community_members add column role text not null default 'member' check (role in ('member', 'moderator'));
create function public.guard_member_role() returns trigger
language plpgsql set search_path = public as $$
begin
  if not public.is_trusted() then new.role := 'member'; end if;   -- joining never makes you a moderator
  return new;
end $$;
create trigger community_members_role before insert on public.community_members for each row execute function public.guard_member_role();

create function public.can_moderate(p_community uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select public.is_admin()
      or exists (select 1 from public.communities c where c.id = p_community and c.created_by = auth.uid())
      or exists (select 1 from public.community_members m where m.community_id = p_community and m.user_id = auth.uid() and m.role = 'moderator');
$$;

create function public.set_community_moderator(p_community uuid, p_user uuid, p_on boolean) returns text
language plpgsql security definer set search_path = public as $$
declare cm public.communities;
begin
  if auth.uid() is null or public.is_guest() then return 'sign_in_required'; end if;
  select * into cm from public.communities where id = p_community;
  if not found then return 'not_found'; end if;
  if cm.created_by is distinct from auth.uid() and not public.is_admin() then return 'not allowed'; end if;
  if p_user = cm.created_by then return 'already_owner'; end if;
  update public.community_members set role = case when p_on then 'moderator' else 'member' end where community_id = p_community and user_id = p_user;
  if not found then return 'not_a_member'; end if;
  perform public.notify(p_user, 'community', case when p_on then 'You are now a moderator of ' else 'You are no longer a moderator of ' end || cm.name, '', '/community/' || p_community);
  return 'ok';
end $$;

-- Who may remove a discussion: its author, the community's owner, an admin, or a moderator (but a moderator cannot remove the owner's posts).
drop policy "authors delete" on public.threads;
create policy "authors and moderators delete" on public.threads for delete to authenticated
  using (author_id = auth.uid() or (public.can_moderate(community_id) and (public.is_admin() or not exists (
    select 1 from public.communities c where c.id = community_id and c.created_by = author_id and c.created_by <> auth.uid()))));
create function public.thread_removed() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is not null and old.author_id <> auth.uid() and old.parent_id is null
     and exists (select 1 from public.communities where id = old.community_id) and exists (select 1 from public.profiles where id = old.author_id) then
    perform public.notify(old.author_id, 'community', 'A moderator removed your discussion', left(coalesce(nullif(old.title, ''), old.body), 120), '/community/' || old.community_id);
  end if;
  return null;
end $$;
create trigger threads_removed after delete on public.threads for each row execute function public.thread_removed();

-- =============================================================================
-- 6. Membership dates. A demo plan runs 30 days, never renews by itself and is never charged. People who already had a plan keep it with no end date.
-- =============================================================================
alter table public.membership_history
  add column expires_at    timestamptz,
  add column amount_rupees int not null default 0 check (amount_rupees = 0),          -- demo: nothing is ever charged
  add column source        text not null default 'self' check (source in ('self', 'admin', 'ended')),
  add column note          text not null default '' check (char_length(note) <= 200);
create index on public.membership_history (user_id, id desc);

create function public.membership_set(p_user uuid, p_plan text, p_until timestamptz, p_source text, p_note text) returns void
language plpgsql security definer set search_path = public as $$
begin
  perform set_config('dedro.plan_change', 'on', true);
  update public.profiles set plan = p_plan where id = p_user;
  perform set_config('dedro.plan_change', '', true);
  insert into public.membership_history (user_id, plan, expires_at, source, note) values (p_user, p_plan, p_until, p_source, left(coalesce(p_note, ''), 200));
end $$;
revoke all on function public.membership_set(uuid, text, timestamptz, text, text) from public, anon, authenticated;

create or replace function public.set_plan(p_plan text) returns text
language plpgsql security definer set search_path = public as $$
declare cur text; h public.membership_history; until timestamptz;
begin
  if auth.uid() is null or public.is_guest() then return 'sign_in_required'; end if;
  if p_plan not in ('free', 'pro', 'business') then return 'bad_plan'; end if;
  select plan into cur from public.profiles where id = auth.uid() for update;
  select * into h from public.membership_history where user_id = auth.uid() order by id desc limit 1;
  if cur = p_plan then
    if p_plan = 'free' or h.expires_at is null then return 'same_plan'; end if;
    if h.expires_at > now() + interval '7 days' then return 'renew_later'; end if;      -- renewing opens a week before the end
    until := greatest(h.expires_at, now()) + interval '30 days';
  elsif p_plan <> 'free' then until := now() + interval '30 days'; end if;
  perform public.membership_set(auth.uid(), p_plan, until, 'self', case when cur = p_plan then 'Renewed' else '' end);
  return 'ok';
end $$;

-- The plan I have right now. If its last day has passed it goes back to Member here, with a line in the history and a message.
create function public.my_membership() returns jsonb
language plpgsql security definer set search_path = public as $$
declare cur text; h public.membership_history;
begin
  if auth.uid() is null then return null; end if;
  select plan into cur from public.profiles where id = auth.uid();
  select * into h from public.membership_history where user_id = auth.uid() order by id desc limit 1;
  if cur <> 'free' and h.expires_at is not null and h.expires_at < now() then
    perform public.membership_set(auth.uid(), 'free', null, 'ended', 'The demo plan reached its last day');
    perform public.notify(auth.uid(), 'account', 'Your demo plan has ended', 'You are back on Member. You can switch again any time, free.', '/membership');
    return jsonb_build_object('plan', 'free', 'expires_at', null, 'source', 'ended');
  end if;
  return jsonb_build_object('plan', cur, 'expires_at', case when cur = 'free' then null else h.expires_at end, 'source', coalesce(h.source, 'self'));
end $$;

create function public.admin_set_plan(p_user uuid, p_plan text, p_days int, p_reason text) returns text
language plpgsql security definer set search_path = public as $$
begin
  if not public.is_admin() then return 'not allowed'; end if;
  if p_plan not in ('free', 'pro', 'business') or p_days is null or p_days not between 1 and 365 then return 'bad_plan'; end if;
  if char_length(btrim(coalesce(p_reason, ''))) < 3 then return 'reason_required'; end if;
  if not exists (select 1 from public.profiles where id = p_user) then return 'not_found'; end if;
  perform public.membership_set(p_user, p_plan, case when p_plan <> 'free' then now() + make_interval(days => p_days) end, 'admin', p_reason);
  insert into public.admin_log (admin_id, action, target, detail) values (auth.uid(), 'set_plan', p_user::text, left(p_plan || ', ' || p_days || ' days: ' || btrim(p_reason), 300));
  perform public.notify(p_user, 'account', case when p_plan = 'free' then 'Your plan is now Member' else 'You received ' || initcap(p_plan) || ' for ' || p_days || ' days' end, left(btrim(p_reason), 200), '/membership');
  return 'ok';
end $$;

-- =============================================================================
-- 7. Error log: what went wrong and on which screen. No names, no typed text; e-mails, ids, long numbers and tokens are blanked out.
-- =============================================================================
create table public.client_errors (
  id         bigint generated always as identity primary key,
  user_id    uuid references public.profiles(id) on delete cascade default auth.uid(),
  kind       text not null check (kind in ('crash', 'api', 'auth')),
  screen     text not null default '' check (char_length(screen) <= 80),
  message    text not null default '' check (char_length(message) <= 300),
  device     text not null default '' check (char_length(device) <= 40),
  created_at timestamptz not null default now()
);
create index on public.client_errors (created_at desc);
create index on public.client_errors (user_id, created_at desc);
alter table public.client_errors enable row level security;
create policy "admins read errors" on public.client_errors for select to authenticated using (public.is_admin());

create function public.scrub(t text) returns text
language sql immutable set search_path = public as $$
  select regexp_replace(regexp_replace(regexp_replace(regexp_replace(coalesce(t, ''),
    '[[:alnum:]._%+-]+@[[:alnum:].-]+', '[email]', 'g'), '[0-9a-fA-F]{8}-[0-9a-fA-F-]{27}', '[id]', 'g'), '[A-Za-z0-9_-]{32,}(\.[A-Za-z0-9_-]+)*', '[token]', 'g'), '[0-9]{6,}', '[number]', 'g');
$$;
create function public.log_client_error(p_kind text, p_screen text, p_message text, p_device text default '') returns void
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null or p_kind not in ('crash', 'api', 'auth') then return; end if;
  if (select count(*) from public.client_errors where user_id = auth.uid() and created_at > now() - interval '1 hour') >= 30 then return; end if;
  insert into public.client_errors (user_id, kind, screen, message, device) values (auth.uid(), p_kind, left(public.scrub(p_screen), 80), left(public.scrub(p_message), 300), left(coalesce(p_device, ''), 40));
end $$;

-- The clean-up button also ends plans whose last day has passed, and removes error lines older than 30 days.
create or replace function public.purge_old_data() returns jsonb
language plpgsql security definer set search_path = public, auth as $$
declare g int; n int; t int; s int; v int; e int; m int := 0; r record;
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
  delete from public.post_views where day < (now() at time zone 'Asia/Kolkata')::date - 90;
  get diagnostics v = row_count;
  delete from public.client_errors where created_at < now() - interval '30 days';
  get diagnostics e = row_count;
  for r in select p.id from public.profiles p join lateral (select h.expires_at from public.membership_history h where h.user_id = p.id order by h.id desc limit 1) x on true
           where p.plan <> 'free' and x.expires_at < now() loop
    perform public.membership_set(r.id, 'free', null, 'ended', 'The demo plan reached its last day'); m := m + 1;
  end loop;
  return jsonb_build_object('old_guest_accounts', g, 'old_read_notifications', n, 'old_closed_tickets', t, 'old_screen_time_days', s, 'old_watch_rows', v, 'old_error_lines', e, 'ended_plans', m);
end $$;

-- =============================================================================
-- 8. Files. Supabase needs a "may see" rule before it will list or delete a file, so people could not remove their own photos and videos.
-- =============================================================================
create policy "dedro: see your own files" on storage.objects for select to authenticated
  using (bucket_id in ('public-media', 'motion-media') and (storage.foldername(name))[1] = auth.uid()::text);
-- Files of deleted posts wait on the clean-up list. An admin who removed the post can now remove the file too.
create policy "dedro: admins see queued files" on storage.objects for select to authenticated
  using (public.is_admin() and exists (select 1 from public.file_cleanup f where f.bucket = bucket_id and f.path = name));
create policy "dedro: admins delete queued files" on storage.objects for delete to authenticated
  using (public.is_admin() and exists (select 1 from public.file_cleanup f where f.bucket = bucket_id and f.path = name));
-- At most 300 files and 150 MB per person, so one account cannot fill the storage (the free plan has 1 GB for everybody).
create function public.my_files_ok() returns boolean
language sql stable security definer set search_path = public, storage as $$
  select count(*) < 300 and coalesce(sum((metadata ->> 'size')::bigint), 0) < 157286400 from storage.objects where name like auth.uid()::text || '/%';
$$;
create policy "dedro: up to 300 files and 150 MB each" on storage.objects as restrictive for insert to authenticated with check (public.my_files_ok());

-- Supabase now refuses a plain SQL delete on its file table unless this setting is on. Without it, "Delete my account" would stop with an error.
-- The app removes the real files first (Storage API); this clears what is left so nothing stays reachable.
create or replace function public.delete_my_account() returns text
language plpgsql security definer set search_path = public, auth, storage as $$
begin
  if auth.uid() is null then return 'sign_in_required'; end if;
  perform set_config('storage.allow_delete_query', 'true', true);
  delete from storage.objects where bucket_id in ('public-media', 'private-docs', 'motion-media') and name like auth.uid()::text || '/%';
  perform set_config('storage.allow_delete_query', 'false', true);
  delete from auth.users where id = auth.uid();
  return 'ok';
end $$;

-- =============================================================================
-- 9. Limits on how fast one person can add things (tables that had none)
-- =============================================================================
create trigger companies_rate    before insert on public.companies       for each row execute function public.rate_limit('owner_id',     '10', '1 day');
create trigger events_rate       before insert on public.events          for each row execute function public.rate_limit('created_by',   '20', '1 day');
create trigger communities_rate  before insert on public.communities     for each row execute function public.rate_limit('created_by',   '10', '1 day');
create trigger applications_rate before insert on public.applications    for each row execute function public.rate_limit('applicant_id', '50', '1 day');
create trigger enquiries_rate    before insert on public.enquiries       for each row execute function public.rate_limit('user_id',      '50', '1 day');
create trigger stories_rate      before insert on public.stories         for each row execute function public.rate_limit('user_id',      '30', '1 day');
create trigger tickets_rate      before insert on public.support_tickets for each row execute function public.rate_limit('user_id',      '10', '1 day');

-- =============================================================================
-- 10. Indexes for look-ups by person or parent (also makes deleting an account fast)
-- =============================================================================
create index if not exists applications_applicant_idx     on public.applications (applicant_id);
create index if not exists bookmarks_post_idx             on public.bookmarks (post_id);
create index if not exists campaign_interests_user_idx    on public.campaign_interests (user_id);
create index if not exists campaigns_company_idx          on public.campaigns (company_id);
create index if not exists comments_parent_idx            on public.comments (parent_id);
create index if not exists comments_user_idx              on public.comments (user_id);
create index if not exists community_members_user_idx     on public.community_members (user_id);
create index if not exists connections_addressee_idx      on public.connections (addressee_id);
create index if not exists creator_follows_creator_idx    on public.creator_follows (creator_id);
create index if not exists deals_company_idx              on public.deals (company_id);
create index if not exists enquiries_user_idx             on public.enquiries (user_id);
create index if not exists events_created_by_idx          on public.events (created_by);
create index if not exists idea_interests_user_idx        on public.idea_interests (user_id);
create index if not exists ideas_created_by_idx           on public.ideas (created_by);
create index if not exists investments_user_idx           on public.investments (user_id);
create index if not exists investments_company_idx        on public.investments (company_id);
create index if not exists jobs_company_idx               on public.jobs (company_id);
create index if not exists messages_recipient_idx         on public.messages (recipient_id, created_at desc);
create index if not exists posts_quote_idx                on public.posts (quote_of);
create index if not exists reactions_user_idx             on public.reactions (user_id);
create index if not exists registrations_user_idx         on public.registrations (user_id);
create index if not exists reports_reporter_idx           on public.reports (reporter_id);
create index if not exists stories_user_idx               on public.stories (user_id);
create index if not exists support_tickets_user_idx       on public.support_tickets (user_id);
create index if not exists tasks_project_idx              on public.tasks (project_id);
create index if not exists threads_author_idx             on public.threads (author_id);
create index if not exists threads_parent_idx             on public.threads (parent_id);
create index if not exists work_payments_payee_idx        on public.work_payments (payee_id);
create index if not exists work_payments_payer_idx        on public.work_payments (payer_id);

-- =============================================================================
-- Locks
-- =============================================================================
revoke all on function public.guard_money_pause(), public.log_admin_change(), public.guard_member_role(), public.thread_removed(), public.scrub(text) from public, anon, authenticated;
revoke all on function public.admin_set_demo_money(boolean, text), public.admin_people(text, text), public.admin_set_role(uuid, boolean, text), public.admin_set_suspended(uuid, boolean, text),
  public.admin_set_plan(uuid, text, int, text), public.can_moderate(uuid), public.set_community_moderator(uuid, uuid, boolean), public.my_membership(), public.log_client_error(text, text, text, text), public.my_files_ok() from public, anon;
grant execute on function public.admin_set_demo_money(boolean, text), public.admin_people(text, text), public.admin_set_role(uuid, boolean, text), public.admin_set_suspended(uuid, boolean, text),
  public.admin_set_plan(uuid, text, int, text), public.can_moderate(uuid), public.set_community_moderator(uuid, uuid, boolean), public.my_membership(), public.log_client_error(text, text, text, text), public.my_files_ok() to authenticated;
revoke all on public.app_settings, public.account_status, public.client_errors from anon;
revoke insert, update, delete on public.app_settings, public.account_status, public.client_errors from authenticated;
do $$ declare t text; begin
  foreach t in array array['app_settings', 'account_status', 'client_errors'] loop
    execute format('create policy "guests are read-only (insert)" on public.%I as restrictive for insert to authenticated with check (not public.is_guest())', t);
    execute format('create policy "guests are read-only (update)" on public.%I as restrictive for update to authenticated using (not public.is_guest())', t);
    execute format('create policy "guests are read-only (delete)" on public.%I as restrictive for delete to authenticated using (not public.is_guest())', t);
  end loop;
end $$;

-- =============================================================================
-- 11. Written-out permissions. Since 2026 Supabase no longer lets signed-in people reach a new table unless the SQL says so.
-- This is exactly what signed-in people have today, so nothing changes on a database that opened them by itself. The rules (row level security) still decide which rows.
grant select, insert, update, delete on
  public.admin_log, public.ai_usage, public.applications, public.blocks, public.bookmarks, public.campaign_interests, public.campaigns, public.cap_holders,
  public.comments, public.communities, public.community_members, public.companies, public.company_audit, public.company_members, public.company_prefs,
  public.company_updates, public.connections, public.course_progress, public.courses, public.creator_follows, public.crm_contacts, public.deal_checks, public.deal_events,
  public.deal_notes, public.deals, public.documents, public.enquiries, public.events, public.experiences, public.follows, public.goals, public.hidden_posts,
  public.highlight_items, public.highlights, public.idea_interests, public.ideas, public.investment_flows, public.investments, public.investor_profiles, public.invoices,
  public.jobs, public.kyc_requests, public.ledger, public.legal_items, public.listings, public.membership_history, public.messages, public.notifications,
  public.partnerships, public.portfolios, public.poster_usage, public.posts, public.profiles, public.projects, public.reactions, public.registrations, public.reports,
  public.research_notes, public.saved_jobs, public.sip_plans, public.stories, public.support_tickets, public.tasks, public.threads, public.valuations,
  public.wallet_entries, public.wallets, public.watchlist, public.work_payments
  to authenticated;
grant select, delete on public.file_cleanup, public.poll_votes, public.post_views to authenticated;
grant select on public.demo_credits, public.quarterly_results, public.screen_time_consent, public.screen_time_daily, public.stock_prices, public.app_settings, public.account_status, public.client_errors to authenticated;
grant select on public.companies to anon;
grant usage on schema public to anon, authenticated;
-- The functions signed-in people could already run (the rules above call some of them), written out for the same reason.
grant execute on function
  public.accept_company_invite(uuid,boolean), public.accept_terms(text), public.activate_mode(text,text), public.admin_release_post(uuid), public.admin_reset_wallet(uuid,text),
  public.admin_screen_time(), public.admin_set_frozen(uuid,boolean,text), public.admin_usage(), public.admin_wallet_entries(uuid), public.admin_wallets(), public.book_event(uuid),
  public.campaign_company(uuid), public.campaign_progress(uuid), public.can_see_post(uuid), public.close_campaign(uuid), public.company_books(uuid), public.company_can(uuid,text,text),
  public.company_team(uuid), public.confirm_adult(), public.creator_follower_count(uuid), public.delete_my_account(), public.either_blocked(uuid), public.event_seats(uuid),
  public.export_my_data(), public.find_similar_companies(text), public.has_interest(uuid), public.i_blocked(uuid), public.idea_interest_counts(), public.idea_owner(uuid),
  public.investor_count(uuid), public.invite_company_member(uuid,uuid,text,text[],text), public.is_admin(), public.is_company_member(uuid), public.is_connected(uuid,uuid), public.is_guest(),
  public.is_member(uuid), public.is_trusted(), public.job_company(uuid), public.listing_company(uuid), public.log_screen_time(integer), public.log_view(uuid,integer,boolean),
  public.mark_notifications_read(uuid[]), public.my_companies(), public.my_invitations(), public.my_post_stats(), public.owns_company(uuid), public.owns_highlight(uuid),
  public.owns_investment(uuid), public.pay_applicant(uuid,bigint,text), public.pledge_campaign(uuid,bigint,text), public.poll_results(uuid), public.profile_counts(uuid),
  public.purge_old_data(), public.request_company_access(uuid,text,text), public.respond_company_access(uuid,uuid,boolean,text), public.role_allows(text,text[],text,text),
  public.set_company_member(uuid,uuid,text,text[],text,boolean), public.set_my_company_profile(uuid,text,numeric), public.set_plan(text), public.set_screen_time_sharing(boolean),
  public.use_ai_quota(), public.use_poster_quota(), public.valid_areas(text[]), public.venture_summary(date,date), public.vote_poll(uuid,integer), public.wallet_add(bigint),
  public.wallet_limits(), public.wallet_open(text), public.wallet_send(text,bigint,text), public.wallet_status(), public.wallet_withdraw(bigint), public.withdraw_pledge(uuid)
  to authenticated;
grant execute on function public.is_admin(), public.is_trusted(), public.is_guest() to anon;   -- used by the public company list


-- ---- keep these last two lines ----
notify pgrst, 'reload schema';
insert into public.schema_migrations (version, name) values ('0011', 'admin_and_safety');
