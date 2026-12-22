-- =============================================================================
-- Migration 0015: launch_readiness
-- Run once in Supabase > SQL Editor. It keeps all data. Running it twice is refused. Never edit it after it has run anywhere.
-- =============================================================================
do $$ begin
  if to_regclass('public.schema_migrations') is null then
    raise exception 'Run the earlier migrations first: this database has no migration log yet (run supabase/adopt-baseline.sql once).';
  end if;
  if not exists (select 1 from public.schema_migrations where version = '0014') then
    raise exception 'Run the earlier migrations first: this database is not at 0014 yet.';
  end if;
  if exists (select 1 from public.schema_migrations where version = '0015') then
    raise exception 'Migration 0015 was already applied. Nothing was changed.';
  end if;
end $$;

-- Launch readiness: funding rounds are reviewed before anybody sees them, membership limits are checked by the database, a maintenance switch,
-- a helper role that can only moderate, numbers for the admin, and lists that work with many thousands of rows.
-- Nothing that is live today disappears: rounds that exist now count as reviewed, plans that run now keep their dates.

-- =============================================================================
-- 1. Funding rounds: draft > sent in > being read > approved, more information needed, or refused
-- =============================================================================
alter table public.campaigns
  add column review_status  text not null default 'approved' check (review_status in ('draft', 'submitted', 'under_review', 'more_info', 'approved', 'rejected')),  -- the default is for rounds that exist today; an app user always starts with 'draft', see below
  add column use_of_funds   text not null default '' check (char_length(use_of_funds) <= 1500),
  add column business_model text not null default '' check (char_length(business_model) <= 1500),
  add column risks          text not null default '' check (char_length(risks) <= 1500),
  add column doc_ids        uuid[] not null default '{}' check (cardinality(doc_ids) <= 5),
  add column submitted_at   timestamptz,
  add column reviewed_at    timestamptz;
create index campaigns_review_idx on public.campaigns (review_status, submitted_at) where review_status <> 'approved';

create table public.campaign_history (
  id          bigint generated always as identity primary key,
  campaign_id uuid not null references public.campaigns(id) on delete cascade,
  actor       uuid references public.profiles(id) on delete set null,
  from_status text not null default '',
  to_status   text not null,
  note        text not null default '' check (char_length(note) <= 500),
  created_at  timestamptz not null default now()
);
create index on public.campaign_history (campaign_id, id);
create index on public.campaign_history (actor);

-- What an admin has looked at. Ticking a line means "DEDRO read this", never "DEDRO recommends this".
create table public.campaign_checks (
  campaign_id uuid not null references public.campaigns(id) on delete cascade,
  key         text not null check (key in ('founder', 'company', 'plan', 'numbers', 'claims', 'risks')),
  done        boolean not null default false,
  note        text not null default '' check (char_length(note) <= 300),
  checked_by  uuid references public.profiles(id) on delete set null,
  checked_at  timestamptz not null default now(),
  primary key (campaign_id, key)
);
create index on public.campaign_checks (checked_by);

-- Interest without any money: "please tell me more". The company sees the name and the note.
create table public.round_interests (
  campaign_id uuid not null references public.campaigns(id) on delete cascade,
  user_id     uuid not null references public.profiles(id) on delete cascade default auth.uid(),
  note        text not null default '' check (char_length(note) <= 500),
  created_at  timestamptz not null default now(),
  primary key (campaign_id, user_id)
);
create index on public.round_interests (user_id);

create or replace function public.guard_campaign_new() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if not public.is_trusted() and not exists (select 1 from public.companies where id = new.company_id and status = 'approved') then raise exception 'company_not_approved'; end if;
  if auth.uid() is not null then new.review_status := 'draft'; new.submitted_at := null; new.reviewed_at := null; end if;   -- nobody approves their own round by writing the word
  return new;
end $$;

create function public.guard_campaign_review() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null or coalesce(current_setting('dedro.round_review', true), '') = 'on' then return new; end if;
  if new.review_status is distinct from old.review_status or new.submitted_at is distinct from old.submitted_at or new.reviewed_at is distinct from old.reviewed_at or new.company_id is distinct from old.company_id then raise exception 'use_review'; end if;
  if old.review_status not in ('draft', 'more_info') and (new.title, new.summary, new.target_rupees, new.min_ticket, new.closes_on, new.use_of_funds, new.business_model, new.risks, new.doc_ids)
     is distinct from (old.title, old.summary, old.target_rupees, old.min_ticket, old.closes_on, old.use_of_funds, old.business_model, old.risks, old.doc_ids) then raise exception 'round_locked'; end if;   -- what people read is what was reviewed
  return new;
end $$;
create trigger campaigns_review_guard before update on public.campaigns for each row execute function public.guard_campaign_review();

create function public.round_step(p_campaign uuid, p_to text, p_note text) returns void
language plpgsql security definer set search_path = public as $$
declare f text;
begin
  select review_status into f from public.campaigns where id = p_campaign;
  perform set_config('dedro.round_review', 'on', true);
  update public.campaigns set review_status = p_to, submitted_at = case when p_to = 'submitted' then now() else submitted_at end, reviewed_at = case when p_to in ('approved', 'rejected') then now() else reviewed_at end where id = p_campaign;
  perform set_config('dedro.round_review', '', true);
  insert into public.campaign_history (campaign_id, actor, from_status, to_status, note) values (p_campaign, auth.uid(), f, p_to, left(btrim(coalesce(p_note, '')), 500));
end $$;

create function public.submit_campaign(p_campaign uuid) returns text
language plpgsql security definer set search_path = public as $$
declare c public.campaigns; co public.companies;
begin
  if auth.uid() is null or public.is_guest() then return 'sign_in_required'; end if;
  select * into c from public.campaigns where id = p_campaign for update;
  if not found then return 'not_found'; end if;
  select * into co from public.companies where id = c.company_id;
  if co.owner_id is distinct from auth.uid() then return 'not allowed'; end if;
  if co.status <> 'approved' then return 'company_not_approved'; end if;
  if c.status <> 'open' or c.review_status not in ('draft', 'more_info') then return 'already_sent'; end if;
  if char_length(btrim(c.summary)) < 20 or char_length(btrim(c.use_of_funds)) < 20 or char_length(btrim(c.business_model)) < 20 or char_length(btrim(c.risks)) < 20 then return 'round_incomplete'; end if;
  if c.closes_on < current_date + 3 then return 'round_date'; end if;
  if exists (select 1 from unnest(c.doc_ids) d where not exists (select 1 from public.documents x where x.id = d and x.company_id = c.company_id)) then return 'round_documents'; end if;
  perform public.round_step(p_campaign, 'submitted', '');
  insert into public.notifications (user_id, kind, title, body, link) select p.id, 'business', left('Round to review: ' || c.title, 160), co.name, '/admin' from public.profiles p where p.role = 'admin' and p.id <> auth.uid();
  return 'ok';
end $$;

-- Changed your mind before the decision? Take it back and edit.
create function public.unsubmit_campaign(p_campaign uuid) returns text
language plpgsql security definer set search_path = public as $$
declare c public.campaigns;
begin
  select * into c from public.campaigns where id = p_campaign for update;
  if not found or not public.owns_company(c.company_id) then return 'not allowed'; end if;
  if c.review_status not in ('submitted', 'under_review', 'more_info', 'rejected') then return 'no_change'; end if;
  perform public.round_step(p_campaign, 'draft', 'Taken back by the founder');
  return 'ok';
end $$;

create function public.admin_check_campaign(p_campaign uuid, p_key text, p_done boolean, p_note text default '') returns text
language plpgsql security definer set search_path = public as $$
begin
  if not public.is_admin() then return 'not allowed'; end if;
  if p_key not in ('founder', 'company', 'plan', 'numbers', 'claims', 'risks') then return 'not_found'; end if;
  if not exists (select 1 from public.campaigns c where c.id = p_campaign and c.review_status in ('submitted', 'under_review')) then return 'already_decided'; end if;
  insert into public.campaign_checks (campaign_id, key, done, note, checked_by) values (p_campaign, p_key, p_done, left(coalesce(p_note, ''), 300), auth.uid())
    on conflict (campaign_id, key) do update set done = excluded.done, note = excluded.note, checked_by = auth.uid(), checked_at = now();
  return 'ok';
end $$;

create function public.admin_review_campaign(p_campaign uuid, p_decision text, p_note text default '') returns text
language plpgsql security definer set search_path = public as $$
declare c public.campaigns; co public.companies;
begin
  if not public.is_admin() then return 'not allowed'; end if;
  if p_decision not in ('under_review', 'more_info', 'approved', 'rejected') then return 'not_found'; end if;
  select * into c from public.campaigns where id = p_campaign for update;
  if not found then return 'not_found'; end if;
  select * into co from public.companies where id = c.company_id;
  if co.owner_id = auth.uid() then return 'own_round'; end if;
  if c.review_status not in ('submitted', 'under_review') or c.review_status = p_decision then return 'already_decided'; end if;
  if p_decision in ('more_info', 'rejected') and char_length(btrim(coalesce(p_note, ''))) < 5 then return 'reason_required'; end if;
  if p_decision = 'approved' and (select count(*) from public.campaign_checks k where k.campaign_id = p_campaign and k.done) < 6 then return 'checks_open'; end if;
  perform public.round_step(p_campaign, p_decision, p_note);
  if p_decision = 'more_info' then delete from public.campaign_checks where campaign_id = p_campaign; end if;   -- the text will change, so it is read again
  insert into public.admin_log (admin_id, action, target, detail) values (auth.uid(), 'round_' || p_decision, p_campaign::text, left(c.title || coalesce(nullif(': ' || btrim(coalesce(p_note, '')), ': '), ''), 300));
  perform public.notify(co.owner_id, 'business', case p_decision when 'under_review' then 'We are reading your round: ' when 'more_info' then 'More information needed: ' when 'approved' then 'Your round is live: ' else 'Your round was not approved: ' end || c.title, left(btrim(coalesce(p_note, '')), 400), '/campaign/' || p_campaign);
  return 'ok';
end $$;

-- Visible to others only after the review.
drop policy "read campaigns of approved companies" on public.campaigns;
create policy "read reviewed rounds of approved companies" on public.campaigns for select to authenticated
  using ((review_status = 'approved' and exists (select 1 from public.companies c where c.id = company_id and c.status = 'approved')) or public.owns_company(company_id) or public.is_admin());
-- No pledge without a review, however it is tried.
create function public.guard_pledge_review() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is not null and not exists (select 1 from public.campaigns c where c.id = new.campaign_id and c.review_status = 'approved') then raise exception 'round_not_reviewed'; end if;
  return new;
end $$;
create trigger campaign_interests_reviewed before insert on public.campaign_interests for each row execute function public.guard_pledge_review();

create function public.round_open(p_campaign uuid) returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.campaigns c join public.companies k on k.id = c.company_id where c.id = p_campaign and c.review_status = 'approved' and c.status = 'open' and c.closes_on >= current_date and k.status = 'approved' and k.owner_id is distinct from auth.uid()) $$;
create function public.tell_round_interest() returns trigger language plpgsql security definer set search_path = public as $$
declare o uuid; t text;
begin
  select k.owner_id, c.title into o, t from public.campaigns c join public.companies k on k.id = c.company_id where c.id = new.campaign_id;
  perform public.tell(o, new.user_id, 'business', public.name_of(new.user_id) || ' wants to know more about ' || t, left(new.note, 120), '/campaign/' || new.campaign_id);
  return new;
end $$;
create trigger round_interests_tell after insert on public.round_interests for each row execute function public.tell_round_interest();
create trigger round_interests_rate before insert on public.round_interests for each row execute function public.rate_limit('user_id', '60', '1 day');

alter table public.campaign_history enable row level security; alter table public.campaign_checks enable row level security; alter table public.round_interests enable row level security;
create policy "company and admins read the history" on public.campaign_history for select to authenticated using (public.is_admin() or public.owns_company(public.campaign_company(campaign_id)));
create policy "admins read checks" on public.campaign_checks for select to authenticated using (public.is_admin());
create policy "you and the company read interest" on public.round_interests for select to authenticated using (user_id = auth.uid() or public.owns_company(public.campaign_company(campaign_id)));
create policy "show interest" on public.round_interests for insert to authenticated with check (user_id = auth.uid() and public.round_open(campaign_id));
create policy "take interest back" on public.round_interests for delete to authenticated using (user_id = auth.uid());

-- Papers that a founder attaches to a round may be opened by an admin, and only while that round exists.
create function public.doc_in_review(p_path text) returns boolean language sql stable security definer set search_path = public as $$
  select public.is_admin() and exists (select 1 from public.documents d join public.campaigns c on d.id = any(c.doc_ids) where d.path = p_path and c.review_status <> 'draft') $$;
create policy "admins read papers of a round" on public.documents for select to authenticated using (public.doc_in_review(path));
create policy "dedro: admins open papers of a round" on storage.objects for select to authenticated using (bucket_id = 'private-docs' and public.doc_in_review(name));

-- One call for many rounds (before: one call per round).
create function public.campaigns_progress(p_ids uuid[]) returns table (campaign_id uuid, interested bigint, investors bigint)
language sql stable security definer set search_path = public as $$
  select c.id, coalesce(sum(i.amount_rupees), 0)::bigint, count(i.user_id)::bigint from unnest(p_ids[1:200]) with ordinality as c(id, n) left join public.campaign_interests i on i.campaign_id = c.id and i.settled <> 'refunded' group by c.id $$;

-- =============================================================================
-- 2. Membership: kinds, prices, periods, papers, and one place that decides what a plan allows
-- =============================================================================
create table public.membership_prices (
  audience     text not null check (audience in ('user', 'investor', 'founder')),
  plan         text not null check (plan in ('pro', 'business')),
  month_rupees int not null check (month_rupees between 0 and 1000000),
  year_rupees  int check (year_rupees between 0 and 10000000),        -- empty = no yearly plan is offered
  updated_at   timestamptz not null default now(),
  primary key (audience, plan)
);
insert into public.membership_prices (audience, plan, month_rupees) values ('user', 'pro', 499), ('user', 'business', 1999), ('investor', 'pro', 499), ('investor', 'business', 1999), ('founder', 'pro', 499), ('founder', 'business', 1999);   -- today's prices, unchanged

-- The one list that says what each plan allows. Empty = no limit. "audience" says which kind of membership raises the limit ('all' = any).
create table public.entitlements (
  key            text primary key check (key ~ '^[a-z_]{3,40}$'),
  audience       text not null check (audience in ('all', 'user', 'investor', 'founder')),
  label          text not null check (char_length(label) between 3 and 80),
  free_limit     int check (free_limit >= 0),
  pro_limit      int check (pro_limit >= 0),
  business_limit int check (business_limit >= 0),
  sort           int not null default 0
);
insert into public.entitlements (key, audience, label, free_limit, pro_limit, business_limit, sort) values
  ('ai_questions_day', 'all', 'AI questions a day', 20, 30, 50, 1), ('posters_month', 'all', 'AI posters a month', 10, 20, 40, 2),
  ('events_open', 'user', 'Upcoming events you host', 5, 20, 100, 10), ('communities', 'user', 'Communities you run', 5, 15, 50, 11),
  ('deals', 'investor', 'Active deals in your pipeline', 100, 500, null, 20), ('portfolios', 'investor', 'Portfolios', 5, 20, 100, 21), ('watchlist', 'investor', 'Watchlist entries', 50, 200, 1000, 22), ('research_notes', 'investor', 'Research notes', 100, 1000, null, 23),
  ('companies', 'founder', 'Companies you run', 5, 20, 100, 30), ('team_members', 'founder', 'People on your teams', 10, 50, 300, 31), ('open_roles', 'founder', 'Open roles', 10, 50, 300, 32), ('open_rounds', 'founder', 'Open funding rounds', 2, 5, 20, 33);

create table public.subscriptions (
  user_id     uuid primary key references public.profiles(id) on delete cascade,
  audience    text not null default 'user' check (audience in ('user', 'investor', 'founder')),
  plan        text not null check (plan in ('pro', 'business')),
  cycle       text not null default 'month' check (cycle in ('month', 'year')),
  status      text not null default 'active' check (status in ('active', 'past_due', 'ended')),
  started_at  timestamptz not null default now(),
  period_end  timestamptz,                              -- empty = given without an end date
  auto_renew  boolean not null default false,
  next_plan   text check (next_plan in ('free', 'pro', 'business')),   -- what starts when this period is over
  grace_until timestamptz,                              -- after a failed payment the plan stays 7 more days
  fail_next   boolean not null default false,           -- practice only: makes the next renewal fail
  source      text not null default 'self' check (source in ('self', 'admin')),
  updated_at  timestamptz not null default now()
);
create index on public.subscriptions (status, period_end);

create sequence public.membership_invoice_no;
create table public.membership_invoices (
  id            bigint generated always as identity primary key,
  number        text not null unique default 'DEMO-' || to_char(now(), 'YYYY') || '-' || lpad(nextval('public.membership_invoice_no')::text, 6, '0'),
  user_id       uuid not null references public.profiles(id) on delete cascade,
  audience      text not null,
  plan          text not null,
  cycle         text not null,
  period_from   timestamptz not null,
  period_to     timestamptz,
  list_rupees   int not null default 0,                 -- the price on the page
  amount_rupees int not null default 0 check (amount_rupees = 0),   -- what was charged: always 0 until real payments are allowed
  status        text not null default 'demo' check (status in ('demo', 'gift', 'failed')),
  created_at    timestamptz not null default now()
);
create index on public.membership_invoices (user_id, id desc);
revoke all on sequence public.membership_invoice_no from public, anon, authenticated;

create function public.membership_paper(p_user uuid, s public.subscriptions, p_from timestamptz, p_status text) returns void
language sql security definer set search_path = public as $$
  insert into public.membership_invoices (user_id, audience, plan, cycle, period_from, period_to, list_rupees, status)
  select p_user, s.audience, s.plan, s.cycle, p_from, s.period_end, coalesce((select case when s.cycle = 'year' then x.year_rupees else x.month_rupees end from public.membership_prices x where x.audience = s.audience and x.plan = s.plan), 0), p_status $$;
create function public.cycle_days(p_cycle text) returns interval language sql immutable as $$ select case when p_cycle = 'year' then interval '365 days' else interval '30 days' end $$;

-- Brings one person's membership up to date: ends it, starts the next one, or gives 7 days after a failed payment. Everything below asks this first, so an old plan never keeps working.
create function public.membership_tick(p_user uuid) returns public.subscriptions
language plpgsql security definer set search_path = public as $$
declare s public.subscriptions; h public.membership_history; p text; nxt text; from_ts timestamptz;
begin
  select * into s from public.subscriptions where user_id = p_user for update;
  if not found then                                     -- a plan from before this update: keep it with its own last day
    select plan into p from public.profiles where id = p_user;
    if p is null or p = 'free' then return null; end if;
    select * into h from public.membership_history where user_id = p_user order by id desc limit 1;
    insert into public.subscriptions (user_id, audience, plan, period_end, source) select p_user, coalesce(x.account_type, 'user'), p, h.expires_at, case when h.source = 'admin' then 'admin' else 'self' end from public.profiles x where x.id = p_user
      on conflict (user_id) do nothing;
    select * into s from public.subscriptions where user_id = p_user for update;
  end if;
  if s.status = 'ended' or s.period_end is null or s.period_end > now() then return s; end if;
  if s.status = 'past_due' then
    if s.grace_until > now() then return s; end if;
    nxt := 'free';
  else
    nxt := coalesce(s.next_plan, case when s.auto_renew then s.plan end, 'free');
    if nxt <> 'free' and s.fail_next then               -- the payment did not go through
      update public.subscriptions set status = 'past_due', grace_until = s.period_end + interval '7 days', fail_next = false, updated_at = now() where user_id = p_user returning * into s;
      perform public.membership_paper(p_user, s, s.period_end, 'failed');
      perform public.notify(p_user, 'account', 'Your renewal did not go through', 'Your plan stays for 7 more days. Open Membership and try again. (Practice: nothing is ever charged.)', '/membership');
      if s.grace_until > now() then return s; end if;
      nxt := 'free';
    end if;
  end if;
  if nxt = 'free' then
    update public.subscriptions set status = 'ended', next_plan = null, auto_renew = false, grace_until = null, updated_at = now() where user_id = p_user returning * into s;
    perform public.membership_set(p_user, 'free', null, 'ended', 'The demo plan reached its last day');
    perform public.notify(p_user, 'account', 'Your demo plan has ended', 'You are back on Member. You can switch again any time, free.', '/membership');
    return s;
  end if;
  from_ts := case when s.period_end < now() - interval '7 days' then now() else s.period_end end;
  update public.subscriptions set plan = nxt, status = 'active', started_at = case when nxt = s.plan then s.started_at else from_ts end, period_end = from_ts + public.cycle_days(s.cycle), next_plan = null, grace_until = null, updated_at = now() where user_id = p_user returning * into s;
  perform public.membership_paper(p_user, s, from_ts, 'demo');
  perform public.membership_set(p_user, nxt, s.period_end, 'self', 'Next period');
  return s;
end $$;

-- How much of something a person may have. Empty = no limit.
create function public.plan_limit_of(p_user uuid, p_key text) returns int
language plpgsql security definer set search_path = public as $$
declare e public.entitlements; s public.subscriptions;
begin
  select * into e from public.entitlements where key = p_key;
  if not found then return 0; end if;                   -- an unknown key allows nothing
  s := public.membership_tick(p_user);
  if s.user_id is null or s.status = 'ended' or (e.audience <> 'all' and e.audience <> s.audience) then return e.free_limit; end if;
  return case s.plan when 'business' then e.business_limit else e.pro_limit end;
end $$;
create function public.plan_used(p_user uuid, p_key text) returns bigint
language sql stable security definer set search_path = public as $$
  select case p_key
    when 'ai_questions_day' then (select coalesce(sum(n), 0) from public.ai_usage where user_id = p_user and day = current_date)
    when 'posters_month' then (select coalesce(sum(n), 0) from public.poster_usage where user_id = p_user and month = date_trunc('month', current_date)::date)
    when 'events_open' then (select count(*) from public.events where created_by = p_user and starts_at > now())
    when 'communities' then (select count(*) from public.communities where created_by = p_user)
    when 'deals' then (select count(*) from public.deals where user_id = p_user and stage not in ('invested', 'passed', 'archived'))
    when 'portfolios' then (select count(*) from public.portfolios where user_id = p_user)
    when 'watchlist' then (select count(*) from public.watchlist where user_id = p_user)
    when 'research_notes' then (select count(*) from public.research_notes where user_id = p_user)
    when 'companies' then (select count(*) from public.companies where owner_id = p_user and archived_at is null and status <> 'rejected')
    when 'team_members' then (select count(*) from public.company_members m join public.companies c on c.id = m.company_id where c.owner_id = p_user and m.role <> 'owner' and m.status in ('invited', 'active'))
    when 'open_roles' then (select count(*) from public.jobs j join public.companies c on c.id = j.company_id where c.owner_id = p_user and j.is_open)
    when 'open_rounds' then (select count(*) from public.campaigns r join public.companies c on c.id = r.company_id where c.owner_id = p_user and r.status = 'open' and r.review_status <> 'rejected')
    else 0 end::bigint $$;

-- The check itself. It runs in the database for every new row, so hiding a button is never what protects a limit.
create function public.enforce_plan_limit() returns trigger
language plpgsql security definer set search_path = public as $$
declare who uuid; lim int; n jsonb := to_jsonb(new);
begin
  if auth.uid() is null then return new; end if;        -- the SQL editor and the test-data loader
  if tg_argv[1] = 'company' then select owner_id into who from public.companies where id = (n ->> 'company_id')::uuid; else who := (n ->> tg_argv[1])::uuid; end if;
  if tg_argv[0] = 'team_members' and (n ->> 'role' = 'owner' or n ->> 'status' not in ('invited', 'active') or (tg_op = 'UPDATE' and to_jsonb(old) ->> 'status' in ('invited', 'active'))) then return new; end if;
  if tg_argv[0] = 'open_roles' and (not (n ->> 'is_open')::boolean or (tg_op = 'UPDATE' and (to_jsonb(old) ->> 'is_open')::boolean)) then return new; end if;
  if who is null then return new; end if;
  perform pg_advisory_xact_lock(hashtextextended(tg_argv[0] || who::text, 0));   -- two taps at the same moment cannot both slip through
  lim := public.plan_limit_of(who, tg_argv[0]);
  if lim is not null and public.plan_used(who, tg_argv[0]) >= lim then raise exception 'plan_limit:%:%', tg_argv[0], lim; end if;
  return new;
end $$;
create trigger events_plan_limit         before insert on public.events         for each row execute function public.enforce_plan_limit('events_open', 'created_by');
create trigger communities_plan_limit    before insert on public.communities    for each row execute function public.enforce_plan_limit('communities', 'created_by');
create trigger deals_plan_limit          before insert on public.deals          for each row execute function public.enforce_plan_limit('deals', 'user_id');
create trigger portfolios_plan_limit     before insert on public.portfolios     for each row execute function public.enforce_plan_limit('portfolios', 'user_id');
create trigger watchlist_plan_limit      before insert on public.watchlist      for each row execute function public.enforce_plan_limit('watchlist', 'user_id');
create trigger research_notes_plan_limit before insert on public.research_notes for each row execute function public.enforce_plan_limit('research_notes', 'user_id');
create trigger companies_plan_limit      before insert on public.companies      for each row execute function public.enforce_plan_limit('companies', 'owner_id');
create trigger jobs_plan_limit           before insert or update of is_open on public.jobs for each row execute function public.enforce_plan_limit('open_roles', 'company');
create trigger campaigns_plan_limit      before insert on public.campaigns      for each row execute function public.enforce_plan_limit('open_rounds', 'company');
create trigger company_members_plan_limit before insert or update of status on public.company_members for each row execute function public.enforce_plan_limit('team_members', 'company');

create or replace function public.use_ai_quota() returns boolean
language plpgsql security definer set search_path = public as $$
declare v int; lim int;
begin
  if auth.uid() is null then return false; end if;
  lim := public.plan_limit_of(auth.uid(), 'ai_questions_day'); if lim = 0 then return false; end if;
  insert into public.ai_usage as u (user_id, day, n) values (auth.uid(), current_date, 1)
  on conflict (user_id, day) do update set n = u.n + 1 where lim is null or u.n < lim
  returning u.n into v;
  return v is not null;
end $$;
create or replace function public.use_poster_quota() returns text
language plpgsql security definer set search_path = public as $$
declare v int; lim int;
begin
  if auth.uid() is null or public.is_guest() then return 'sign_in_required'; end if;
  lim := public.plan_limit_of(auth.uid(), 'posters_month'); if lim = 0 then return 'monthly_limit'; end if;
  insert into public.poster_usage as u (user_id, month, n) values (auth.uid(), date_trunc('month', current_date)::date, 1)
  on conflict (user_id, month) do update set n = u.n + 1 where lim is null or u.n < lim
  returning u.n into v;
  return case when v is null then 'monthly_limit' else 'ok' end;
end $$;

-- Choose a plan. Going up starts now. Going down, or back to Member, starts when the days you already have are over. Nothing is ever charged.
drop function public.set_plan(text);
create function public.set_plan(p_plan text, p_cycle text default 'month', p_audience text default null) returns text
language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid(); s public.subscriptions; pr public.profiles; aud text; cur text := 'free'; rank jsonb := '{"free":0,"pro":1,"business":2}'; from_ts timestamptz;
begin
  if me is null or public.is_guest() then return 'sign_in_required'; end if;
  if p_plan not in ('free', 'pro', 'business') or p_cycle not in ('month', 'year') then return 'bad_plan'; end if;
  select * into pr from public.profiles where id = me for update;
  aud := coalesce(p_audience, pr.account_type, 'user');
  if aud not in ('user', 'investor', 'founder') or (aud <> 'user' and aud is distinct from pr.account_type and not aud = any(pr.modes)) then return 'bad_audience'; end if;
  s := public.membership_tick(me); if s.user_id is not null and s.status <> 'ended' then cur := s.plan; end if;
  if p_plan = 'free' then
    if cur = 'free' then return 'same_plan'; end if;
    if s.next_plan = 'free' and not s.auto_renew then return 'already_cancelled'; end if;
    if s.period_end is null then                        -- no end date: it ends now
      update public.subscriptions set status = 'ended', next_plan = null, auto_renew = false, updated_at = now() where user_id = me; perform public.membership_set(me, 'free', null, 'self', 'Cancelled'); return 'ok';
    end if;
    update public.subscriptions set next_plan = 'free', auto_renew = false, updated_at = now() where user_id = me; return 'ok';
  end if;
  if p_cycle = 'year' and not exists (select 1 from public.membership_prices x where x.audience = aud and x.plan = p_plan and x.year_rupees is not null) then return 'no_year_price'; end if;
  if cur = p_plan and s.audience = aud then
    if s.next_plan is not null then update public.subscriptions set next_plan = null, updated_at = now() where user_id = me; return 'ok'; end if;   -- changed your mind: the plan stays
    if s.period_end is null then return 'same_plan'; end if;
    if s.period_end > now() + interval '7 days' and s.cycle = p_cycle then return 'renew_later'; end if;      -- renewing opens a week before the end
    from_ts := greatest(s.period_end, now());
    update public.subscriptions set cycle = p_cycle, status = 'active', grace_until = null, period_end = from_ts + public.cycle_days(p_cycle), source = 'self', updated_at = now() where user_id = me returning * into s;
    perform public.membership_paper(me, s, from_ts, 'demo'); perform public.membership_set(me, p_plan, s.period_end, 'self', 'Renewed'); return 'ok';
  end if;
  if (rank ->> p_plan)::int < (rank ->> cur)::int and s.audience = aud and s.period_end is not null then
    update public.subscriptions set next_plan = p_plan, cycle = p_cycle, updated_at = now() where user_id = me; return 'ok';
  end if;
  insert into public.subscriptions as x (user_id, audience, plan, cycle, period_end) values (me, aud, p_plan, p_cycle, now() + public.cycle_days(p_cycle))
    on conflict (user_id) do update set audience = excluded.audience, plan = excluded.plan, cycle = excluded.cycle, period_end = excluded.period_end, status = 'active', started_at = now(), next_plan = null, grace_until = null, source = 'self', updated_at = now() returning * into s;
  perform public.membership_paper(me, s, now(), 'demo'); perform public.membership_set(me, p_plan, s.period_end, 'self', '');
  return 'ok';
end $$;
create function public.set_auto_renew(p_on boolean) returns text
language plpgsql security definer set search_path = public as $$
declare s public.subscriptions;
begin
  if auth.uid() is null or public.is_guest() then return 'sign_in_required'; end if;
  s := public.membership_tick(auth.uid());
  if s.user_id is null or s.status = 'ended' or s.period_end is null then return 'same_plan'; end if;
  update public.subscriptions set auto_renew = p_on, next_plan = case when p_on and next_plan = 'free' then null else next_plan end, updated_at = now() where user_id = auth.uid();
  return 'ok';
end $$;
-- After a failed renewal: try once more (practice: it always works).
create function public.retry_membership() returns text
language plpgsql security definer set search_path = public as $$
declare s public.subscriptions; from_ts timestamptz;
begin
  if auth.uid() is null or public.is_guest() then return 'sign_in_required'; end if;
  s := public.membership_tick(auth.uid());
  if s.status is distinct from 'past_due' then return 'no_change'; end if;
  from_ts := s.period_end;
  update public.subscriptions set status = 'active', grace_until = null, plan = case when next_plan in ('pro', 'business') then next_plan else plan end, next_plan = null, period_end = from_ts + public.cycle_days(cycle), updated_at = now() where user_id = auth.uid() returning * into s;
  perform public.membership_paper(auth.uid(), s, from_ts, 'demo'); perform public.membership_set(auth.uid(), s.plan, s.period_end, 'self', 'Second try worked');
  return 'ok';
end $$;

create or replace function public.my_membership() returns jsonb
language plpgsql security definer set search_path = public as $$
declare s public.subscriptions; was text; src text;
begin
  if auth.uid() is null then return null; end if;
  select plan into was from public.profiles where id = auth.uid();
  s := public.membership_tick(auth.uid());
  if s.user_id is null or s.status = 'ended' then return jsonb_build_object('plan', 'free', 'expires_at', null, 'source', case when was <> 'free' then 'ended' else 'self' end, 'status', case when s.user_id is null then 'none' else 'ended' end); end if;
  return jsonb_build_object('plan', s.plan, 'expires_at', s.period_end, 'source', s.source, 'status', s.status, 'audience', s.audience, 'cycle', s.cycle, 'auto_renew', s.auto_renew, 'next_plan', s.next_plan, 'grace_until', s.grace_until);
end $$;
-- What I may use and how much of it I have used.
create function public.my_entitlements() returns table (key text, audience text, label text, my_limit int, used bigint, free_limit int, pro_limit int, business_limit int)
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then return; end if;
  return query select e.key, e.audience, e.label, public.plan_limit_of(auth.uid(), e.key), public.plan_used(auth.uid(), e.key), e.free_limit, e.pro_limit, e.business_limit from public.entitlements e order by e.sort;
end $$;

create or replace function public.admin_set_plan(p_user uuid, p_plan text, p_days int, p_reason text) returns text
language plpgsql security definer set search_path = public as $$
declare s public.subscriptions;
begin
  if not public.is_admin() then return 'not allowed'; end if;
  if p_plan not in ('free', 'pro', 'business') or p_days is null or p_days not between 1 and 365 then return 'bad_plan'; end if;
  if char_length(btrim(coalesce(p_reason, ''))) < 3 then return 'reason_required'; end if;
  if not exists (select 1 from public.profiles where id = p_user) then return 'not_found'; end if;
  perform public.membership_tick(p_user);
  if p_plan = 'free' then update public.subscriptions set status = 'ended', next_plan = null, auto_renew = false, grace_until = null, updated_at = now() where user_id = p_user;
  else
    insert into public.subscriptions (user_id, audience, plan, period_end, source) select p_user, coalesce(account_type, 'user'), p_plan, now() + make_interval(days => p_days), 'admin' from public.profiles where id = p_user
      on conflict (user_id) do update set plan = excluded.plan, audience = excluded.audience, period_end = excluded.period_end, status = 'active', started_at = now(), next_plan = null, auto_renew = false, grace_until = null, source = 'admin', updated_at = now() returning * into s;
    perform public.membership_paper(p_user, s, now(), 'gift');
  end if;
  perform public.membership_set(p_user, p_plan, case when p_plan <> 'free' then now() + make_interval(days => p_days) end, 'admin', p_reason);
  insert into public.admin_log (admin_id, action, target, detail) values (auth.uid(), 'set_plan', p_user::text, left(p_plan || ', ' || p_days || ' days: ' || btrim(p_reason), 300));
  perform public.notify(p_user, 'account', case when p_plan = 'free' then 'Your plan is now Member' else 'You received ' || initcap(p_plan) || ' for ' || p_days || ' days' end, left(btrim(p_reason), 200), '/membership');
  return 'ok';
end $$;
create function public.admin_set_price(p_audience text, p_plan text, p_month int, p_year int, p_reason text) returns text
language plpgsql security definer set search_path = public as $$
declare o public.membership_prices;
begin
  if not public.is_admin() then return 'not allowed'; end if;
  if char_length(btrim(coalesce(p_reason, ''))) < 3 then return 'reason_required'; end if;
  if p_month is null or p_month not between 0 and 1000000 or p_year not between 0 and 10000000 then return 'bad_amount'; end if;
  select * into o from public.membership_prices where audience = p_audience and plan = p_plan for update; if not found then return 'bad_plan'; end if;
  update public.membership_prices set month_rupees = p_month, year_rupees = p_year, updated_at = now() where audience = p_audience and plan = p_plan;
  insert into public.admin_log (admin_id, action, target, detail) values (auth.uid(), 'set_price', p_audience || ' ' || p_plan, left(format('month %s > %s, year %s > %s: %s', o.month_rupees, p_month, coalesce(o.year_rupees::text, 'none'), coalesce(p_year::text, 'none'), btrim(p_reason)), 300));
  return 'ok';
end $$;
create function public.admin_set_limit(p_key text, p_free int, p_pro int, p_business int, p_reason text) returns text
language plpgsql security definer set search_path = public as $$
declare o public.entitlements;
begin
  if not public.is_admin() then return 'not allowed'; end if;
  if char_length(btrim(coalesce(p_reason, ''))) < 3 then return 'reason_required'; end if;
  if least(p_free, p_pro, p_business) < 0 or coalesce(p_pro, 2147483647) < coalesce(p_free, 2147483647) or coalesce(p_business, 2147483647) < coalesce(p_pro, 2147483647) then return 'bad_limits'; end if;   -- a dearer plan never gives less
  select * into o from public.entitlements where key = p_key for update; if not found then return 'not_found'; end if;
  update public.entitlements set free_limit = p_free, pro_limit = p_pro, business_limit = p_business where key = p_key;
  insert into public.admin_log (admin_id, action, target, detail) values (auth.uid(), 'set_limit', p_key, left(format('%s/%s/%s > %s/%s/%s: %s', o.free_limit, o.pro_limit, o.business_limit, p_free, p_pro, p_business, btrim(p_reason)), 300));
  return 'ok';
end $$;
-- Practice what happens when a payment fails. Impossible in production.
create function public.admin_test_failed_renewal(p_user uuid) returns text
language plpgsql security definer set search_path = public as $$
begin
  if not public.is_admin() then return 'not allowed'; end if;
  if (select environment from public.app_settings) = 'production' then return 'not_in_production'; end if;
  update public.subscriptions set fail_next = true, updated_at = now() where user_id = p_user and status = 'active' and (auto_renew or next_plan in ('pro', 'business')); if not found then return 'no_change'; end if;
  insert into public.admin_log (admin_id, action, target, detail) values (auth.uid(), 'test_failed_renewal', p_user::text, 'Practice');
  return 'ok';
end $$;

alter table public.membership_prices enable row level security; alter table public.entitlements enable row level security; alter table public.subscriptions enable row level security; alter table public.membership_invoices enable row level security;
create policy "everybody signed in reads prices" on public.membership_prices for select to authenticated using (true);
create policy "everybody signed in reads limits" on public.entitlements for select to authenticated using (true);
create policy "own membership or admins" on public.subscriptions for select to authenticated using (user_id = auth.uid() or public.is_admin());
create policy "own papers or admins" on public.membership_invoices for select to authenticated using (user_id = auth.uid() or public.is_admin());

-- =============================================================================
-- 3. Maintenance: one switch, everybody can read, nobody but admins can change anything
-- =============================================================================
alter table public.app_settings add column maintenance_on boolean not null default false, add column maintenance_note text not null default '' check (char_length(maintenance_note) <= 200);
create or replace function public.is_guest() returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce((auth.jwt() ->> 'is_anonymous')::boolean, false)
      or exists (select 1 from public.account_status s where s.user_id = auth.uid() and s.suspended_at is not null)
      or (exists (select 1 from public.app_settings x where x.maintenance_on) and not public.is_admin());
$$;
create function public.site_status() returns jsonb language sql stable security definer set search_path = public as $$ select jsonb_build_object('maintenance', maintenance_on, 'note', maintenance_note) from public.app_settings $$;
create function public.admin_set_maintenance(p_on boolean, p_note text) returns text
language plpgsql security definer set search_path = public as $$
begin
  if not public.is_admin() then return 'not allowed'; end if;
  update public.app_settings set maintenance_on = p_on, maintenance_note = left(btrim(coalesce(p_note, '')), 200), updated_at = now(), updated_by = auth.uid();
  insert into public.admin_log (admin_id, action, target, detail) values (auth.uid(), case when p_on then 'maintenance_on' else 'maintenance_off' end, 'everyone', left(btrim(coalesce(p_note, '')), 300));
  return 'ok';
end $$;

-- =============================================================================
-- 4. Helpers: "moderator" may handle reports and remove posts. No people, no money, no approvals.
-- =============================================================================
alter table public.profiles drop constraint profiles_role_check;
alter table public.profiles add constraint profiles_role_check check (role in ('user', 'moderator', 'admin'));
create function public.is_staff() returns boolean language sql stable security definer set search_path = public as $$ select exists (select 1 from public.profiles where id = auth.uid() and role in ('admin', 'moderator')) $$;

create or replace function public.can_see_post(p_post uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.posts x where x.id = p_post and (
      x.author_id = auth.uid() or public.is_admin() or (x.visibility = 'public' and public.is_staff()) or (
        not x.held and (x.visibility = 'public' or exists (
          select 1 from public.connections k where k.status = 'accepted'
            and ((k.requester_id = auth.uid() and k.addressee_id = x.author_id) or (k.addressee_id = auth.uid() and k.requester_id = x.author_id)))))));
$$;
create policy "helpers read held public posts" on public.posts for select to authenticated using (visibility = 'public' and public.is_staff());
drop policy "delete your post" on public.posts;
create policy "delete your post" on public.posts for delete to authenticated using (author_id = auth.uid() or public.is_admin() or (visibility = 'public' and public.is_staff()));
drop policy "delete your comment" on public.comments;
create policy "delete your comment" on public.comments for delete to authenticated using (user_id = auth.uid() or public.is_staff());
drop policy "reporter and admins read" on public.reports;
create policy "reporter and staff read" on public.reports for select to authenticated using (reporter_id = auth.uid() or public.is_admin() or (public.is_staff() and target_type in ('post', 'comment')));
drop policy "admins resolve" on public.reports;
create policy "staff resolve" on public.reports for update to authenticated using (public.is_admin() or (public.is_staff() and target_type in ('post', 'comment'))) with check (public.is_admin() or (public.is_staff() and target_type in ('post', 'comment')));
create or replace function public.can_moderate(p_community uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select public.is_staff()
      or exists (select 1 from public.communities c where c.id = p_community and c.created_by = auth.uid())
      or exists (select 1 from public.community_members m where m.community_id = p_community and m.user_id = auth.uid() and m.role = 'moderator');
$$;
create or replace function public.admin_release_post(p_post uuid) returns text
language plpgsql security definer set search_path = public as $$
begin
  if not public.is_staff() then raise exception 'not allowed'; end if;
  perform set_config('dedro.post_counter', 'on', true);
  update public.posts set held = false where id = p_post and (public.is_admin() or visibility = 'public');
  perform set_config('dedro.post_counter', 'off', true);
  update public.reports set status = 'resolved' where target_type = 'post' and target_id = p_post;
  return 'ok';
end $$;
create or replace function public.log_admin_change() returns trigger
language plpgsql security definer set search_path = public as $$
declare o jsonb := to_jsonb(old); n jsonb := case when tg_op = 'UPDATE' then to_jsonb(new) end; what text;
begin
  if auth.uid() is null or not public.is_staff() or (o ->> tg_argv[0]) is not distinct from auth.uid()::text then return null; end if;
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
create function public.admin_set_moderator(p_user uuid, p_on boolean, p_reason text) returns text
language plpgsql security definer set search_path = public, auth as $$
declare t public.profiles;
begin
  if not public.is_admin() then return 'not allowed'; end if;
  if char_length(btrim(coalesce(p_reason, ''))) < 3 then return 'reason_required'; end if;
  select * into t from public.profiles where id = p_user for update;
  if not found then return 'not_found'; end if;
  if t.role = 'admin' then return 'is_admin'; end if;
  if p_on and (t.is_demo or exists (select 1 from auth.users u where u.id = p_user and u.is_anonymous) or exists (select 1 from public.account_status s where s.user_id = p_user and s.suspended_at is not null)) then return 'cannot_be_admin'; end if;
  if (t.role = 'moderator') = p_on then return 'no_change'; end if;
  update public.profiles set role = case when p_on then 'moderator' else 'user' end where id = p_user;
  insert into public.admin_log (admin_id, action, target, detail) values (auth.uid(), case when p_on then 'make_moderator' else 'remove_moderator' end, p_user::text, left(btrim(p_reason), 300));
  perform public.notify(p_user, 'account', case when p_on then 'You can now help to moderate DEDRO' else 'You no longer moderate DEDRO' end, left(btrim(p_reason), 200), case when p_on then '/admin' else '' end);
  return 'ok';
end $$;

-- =============================================================================
-- 5. Numbers for the admin: totals and trends, never a person's private rows
-- =============================================================================
create function public.admin_analytics(p_with_test boolean default false) returns jsonb
language plpgsql stable security definer set search_path = public, auth as $$
declare r jsonb;
begin
  if not public.is_admin() then raise exception 'not allowed'; end if;
  with p as (select id, plan, account_type, modes, created_at, kyc_verified, username, bio, avatar_path from public.profiles x where (p_with_test or not x.is_demo) and exists (select 1 from auth.users u where u.id = x.id and not u.is_anonymous)),
  act as (select user_id u, created_at t from public.reactions where created_at > now() - interval '30 days' union all select user_id, created_at from public.comments where created_at > now() - interval '30 days' union all select author_id, created_at from public.posts where created_at > now() - interval '30 days'
    union all select sender_id, created_at from public.messages where created_at > now() - interval '30 days' union all select user_id, created_at from public.registrations where created_at > now() - interval '30 days' union all select applicant_id, created_at from public.applications where created_at > now() - interval '30 days'
    union all select user_id, created_at from public.wallet_entries where created_at > now() - interval '30 days' union all select user_id, day::timestamptz from public.post_views where day > current_date - 30),
  a as (select act.u, max(act.t) t from act join p on p.id = act.u group by 1),
  w as (select g::date wk from generate_series(date_trunc('week', now()) - interval '11 weeks', date_trunc('week', now()), interval '1 week') g)
  select jsonb_build_object(
    'people', (select count(*) from p), 'active_1', (select count(*) from a where t > now() - interval '1 day'), 'active_7', (select count(*) from a where t > now() - interval '7 days'), 'active_30', (select count(*) from a),
    'modes', (select jsonb_build_object('member', count(*), 'investor', count(*) filter (where 'investor' = any(modes)), 'founder', count(*) filter (where 'founder' = any(modes))) from p),
    'plans', (select jsonb_build_object('free', count(*) filter (where plan = 'free'), 'pro', count(*) filter (where plan = 'pro'), 'business', count(*) filter (where plan = 'business')) from p),
    'renewals', (select jsonb_build_object('ending_7', count(*) filter (where s.status = 'active' and s.period_end between now() and now() + interval '7 days'), 'past_due', count(*) filter (where s.status = 'past_due'), 'renew_themselves', count(*) filter (where s.auto_renew and s.status = 'active')) from public.subscriptions s join p on p.id = s.user_id),
    'steps', (select jsonb_build_object('registered', count(*), 'username', count(*) filter (where username is not null), 'profile_filled', count(*) filter (where bio <> '' and avatar_path is not null), 'did_something', (select count(*) from a), 'identity_checked', count(*) filter (where kyc_verified)) from p),
    'weeks', (select jsonb_agg(jsonb_build_object('week', w.wk, 'joined', (select count(*) from p where p.created_at >= w.wk and p.created_at < w.wk + 7), 'posts', (select count(*) from public.posts x join p on p.id = x.author_id where x.created_at >= w.wk and x.created_at < w.wk + 7)) order by w.wk) from w),
    'waiting', jsonb_build_object('companies', (select count(*) from public.companies where status = 'pending'), 'identity', (select count(*) from public.kyc_requests where status = 'pending'), 'rounds', (select count(*) from public.campaigns where review_status in ('submitted', 'under_review')), 'reports', (select count(*) from public.reports where status = 'open'), 'tickets', (select count(*) from public.support_tickets where status = 'open'),
      'oldest_days', (select coalesce(max(extract(day from now() - t)), 0) from (select min(created_at) t from public.companies where status = 'pending' union all select min(submitted_at) from public.kyc_requests where status = 'pending' union all select min(submitted_at) from public.campaigns where review_status in ('submitted', 'under_review') union all select min(created_at) from public.support_tickets where status = 'open') z)),
    'health', jsonb_build_object('errors_24h', (select count(*) from public.client_errors where created_at > now() - interval '1 day'), 'db_bytes', pg_database_size(current_database()), 'connections', (select count(*) from pg_stat_activity where datname = current_database()), 'max_connections', current_setting('max_connections')::int, 'environment', (select environment from public.app_settings), 'version', (select max(version) from public.schema_migrations))
  ) into r;
  return r;
end $$;

-- =============================================================================
-- 6. Lists that stay complete and quick with many rows
-- =============================================================================
create function public.company_facets() returns jsonb language sql stable security definer set search_path = public as $$
  select jsonb_build_object('industries', coalesce((select jsonb_agg(industry order by n desc, industry) from (select industry, count(*) n from public.companies where status = 'approved' and industry <> '' group by 1 order by 2 desc limit 60) a), '[]'), 'cities', coalesce((select jsonb_agg(city order by n desc, city) from (select city, count(*) n from public.companies where status = 'approved' and city <> '' group by 1 order by 2 desc limit 40) b), '[]')) $$;
create function public.companies_near(p_lat double precision, p_lng double precision, p_limit int default 40, p_offset int default 0) returns table (id uuid, name text, tagline text, industry text, city text, verified boolean, logo_path text, lat double precision, lng double precision, km double precision)
language sql stable security invoker set search_path = public as $$
  select c.id, c.name, c.tagline, c.industry, c.city, c.verified, c.logo_path, c.lat, c.lng, d.km from public.companies c
    cross join lateral (select 6371 * 2 * asin(least(1, sqrt(power(sin(radians(c.lat - p_lat) / 2), 2) + cos(radians(p_lat)) * cos(radians(c.lat)) * power(sin(radians(c.lng - p_lng) / 2), 2)))) as km) d
    where c.status = 'approved' and c.lat is not null and c.lng is not null order by d.km, c.id limit least(greatest(p_limit, 1), 100) offset greatest(p_offset, 0) $$;
-- One line per chat, newest first, however many messages there are.
create function public.my_chats() returns table (peer uuid, body text, mine boolean, created_at timestamptz, unread bigint)
language sql stable security definer set search_path = public as $$
  with m as (select case when sender_id = auth.uid() then recipient_id else sender_id end p, * from public.messages where (sender_id = auth.uid() or recipient_id = auth.uid()) and not exists (select 1 from public.blocks b where b.blocker_id = auth.uid() and b.blocked_id = sender_id)),
  l as (select distinct on (p) p, m.body, m.sender_id = auth.uid() mine, m.created_at from m order by p, m.created_at desc)
  select l.p, l.body, l.mine, l.created_at, (select count(*) from m where m.p = l.p and m.recipient_id = auth.uid() and m.read_at is null) from l order by l.created_at desc limit 200 $$;
-- Quick "contains" search in names. Skipped where the extension is not available: search then works as before, only slower.
do $$ begin
  create schema if not exists extensions; create extension if not exists pg_trgm with schema extensions;
  execute 'create index if not exists profiles_name_trgm on public.profiles using gin (full_name extensions.gin_trgm_ops, username extensions.gin_trgm_ops, headline extensions.gin_trgm_ops)';
  execute 'create index if not exists companies_name_trgm on public.companies using gin (name extensions.gin_trgm_ops, tagline extensions.gin_trgm_ops, industry extensions.gin_trgm_ops)';
  execute 'create index if not exists posts_body_trgm on public.posts using gin (body extensions.gin_trgm_ops)';
  execute 'create index if not exists jobs_title_trgm on public.jobs using gin (title extensions.gin_trgm_ops)';
exception when others then raise notice 'Quick search was skipped: %', sqlerrm; end $$;

-- 6b. Searching posts. The access rules of posts have to run before a "contains" test can, so a search through the table read every post one by one
-- (2.6 seconds with 100,000 posts). This finds the candidates with the quick index first, then applies exactly the same rules to those few.
create function public.search_posts(p_q text, p_limit int default 8) returns table (id uuid, body text, created_at timestamptz)
language sql stable security definer set search_path = public as $$
  with c as (select x.id, x.body, x.created_at, x.author_id from public.posts x
             where auth.uid() is not null and char_length(btrim(coalesce(p_q, ''))) >= 2
               and x.body ilike '%' || replace(replace(replace(left(btrim(p_q), 60), '\', '\\'), '%', '\%'), '_', '\_') || '%'
             order by x.created_at desc limit 300)
  select c.id, c.body, c.created_at from c where public.can_see_post(c.id) and not public.i_blocked(c.author_id) order by c.created_at desc limit least(greatest(coalesce(p_limit, 8), 1), 40) $$;
revoke all on function public.search_posts(text, int) from public, anon;
grant execute on function public.search_posts(text, int) to authenticated;

-- 7. Education and work are different things on a profile.
alter table public.experiences add column kind text not null default 'work' check (kind in ('work', 'education'));

-- 7a. A refused company hears why, and can be corrected and sent in again. (Before: "was not approved" and no way forward.)
alter table public.companies add column review_note text not null default '' check (char_length(review_note) <= 300);
create or replace function public.guard_company() returns trigger
language plpgsql set search_path = public as $$
begin
  if not public.is_trusted() then
    if tg_op = 'INSERT' then
      new.owner_id := auth.uid(); new.status := 'pending'; new.verified := false; new.review_note := '';
    elsif new.verified is distinct from old.verified or new.owner_id is distinct from old.owner_id or new.review_note is distinct from old.review_note
       or (new.status is distinct from old.status and not (old.status = 'rejected' and new.status = 'pending' and coalesce(current_setting('dedro.company_again', true), '') = 'on')) then
      raise exception 'not allowed';
    end if;
  end if;
  if new.status = 'approved' then new.review_note := ''; end if;       -- approved companies are public: no note stays on them
  return new;
end $$;
create or replace function public.on_company_review() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.status is distinct from old.status and new.status in ('approved','rejected') then
    perform public.notify(new.owner_id, 'business',
      case when new.status = 'approved' then new.name || ' is approved and now public' else new.name || ' was not approved' end,
      new.review_note, case when new.status = 'approved' then '/company/' || new.id else '/company/manage/' || new.id end);
  end if;
  return new;
end $$;
create function public.admin_review_company(p_company uuid, p_decision text, p_note text default '', p_verified boolean default false) returns text
language plpgsql security definer set search_path = public as $$
begin
  if not public.is_admin() then return 'not allowed'; end if;
  if p_decision not in ('approved', 'rejected') then return 'not_found'; end if;
  if p_decision = 'rejected' and char_length(btrim(coalesce(p_note, ''))) < 5 then return 'reason_required'; end if;
  update public.companies set status = p_decision, verified = case when p_decision = 'approved' then coalesce(p_verified, false) or verified else false end, review_note = case when p_decision = 'rejected' then left(btrim(p_note), 300) else '' end where id = p_company and status <> p_decision;
  if not found then return case when exists (select 1 from public.companies where id = p_company) then 'no_change' else 'not_found' end; end if;
  return 'ok';
end $$;
create function public.resubmit_company(p_company uuid) returns text
language plpgsql security definer set search_path = public as $$
declare co public.companies;
begin
  if auth.uid() is null or public.is_guest() then return 'sign_in_required'; end if;
  select * into co from public.companies where id = p_company for update;
  if not found or co.owner_id is distinct from auth.uid() then return 'not allowed'; end if;
  if co.status <> 'rejected' then return 'no_change'; end if;
  perform set_config('dedro.company_again', 'on', true);
  update public.companies set status = 'pending' where id = p_company;
  perform set_config('dedro.company_again', 'off', true);
  return 'ok';
end $$;

-- 7aa. Every link between two tables gets an index, so opening a profile, a chat or a company, and deleting an account, stay quick when there are many rows.
create index if not exists messages_pair_recent on public.messages (sender_id, recipient_id, created_at desc);
create index if not exists posts_author_recent on public.posts (author_id, created_at desc);
do $$ declare f record; begin
  for f in select c.conrelid::regclass::text t, a.attname col from pg_constraint c join pg_attribute a on a.attrelid = c.conrelid and a.attnum = c.conkey[1]
    where c.contype = 'f' and c.connamespace = 'public'::regnamespace and not exists (select 1 from pg_index i where i.indrelid = c.conrelid and i.indkey[0] = c.conkey[1]) group by 1, 2 order by 1, 2
  loop execute format('create index if not exists %I on %s (%I)', replace(f.t, 'public.', '') || '_' || f.col || '_link', f.t, f.col); end loop;
end $$;

-- 7b. Two doors that stood too far open. An admin changes a plan only with admin_set_plan (so it has an end date, a receipt and a log line), and visitors
-- who are not signed in read only the shop-window columns of a company, not its address, map point, registration number or owner.
create or replace function public.guard_profile() returns trigger
language plpgsql set search_path = public as $$
begin
  if new.plan is distinct from old.plan and current_user in ('anon', 'authenticated') then raise exception 'not allowed'; end if;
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
revoke select on public.companies from anon;
grant select (id, name, tagline, industry, city, logo_path, verified, status) on public.companies to anon;

-- 8. The clean-up button also brings every membership up to date.
create or replace function public.purge_old_data() returns jsonb
language plpgsql security definer set search_path = public, auth as $$
declare g int; n int; t int; s int; v int; e int; m int := 0; r record; x public.subscriptions;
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
  for r in select p.id from public.profiles p left join public.subscriptions u on u.user_id = p.id where p.plan <> 'free' and not p.is_demo and (u.user_id is null or u.period_end < now()) loop
    x := public.membership_tick(r.id); if x.status = 'ended' then m := m + 1; end if;
  end loop;
  return jsonb_build_object('old_guest_accounts', g, 'old_read_notifications', n, 'old_closed_tickets', t, 'old_screen_time_days', s, 'old_watch_rows', v, 'old_error_lines', e, 'ended_plans', m);
end $$;

-- Guests are read-only on the new tables, and every permission is written out.
do $$ declare t text; begin
  foreach t in array array['campaign_history', 'campaign_checks', 'round_interests', 'membership_prices', 'entitlements', 'subscriptions', 'membership_invoices'] loop
    execute format('create policy "guests are read-only (insert)" on public.%I as restrictive for insert to authenticated with check (not public.is_guest())', t);
    execute format('create policy "guests are read-only (update)" on public.%I as restrictive for update to authenticated using (not public.is_guest())', t);
    execute format('create policy "guests are read-only (delete)" on public.%I as restrictive for delete to authenticated using (not public.is_guest())', t);
    execute format('revoke all on public.%I from anon, authenticated', t); execute format('grant select on public.%I to authenticated', t);
  end loop;
end $$;
grant insert, delete on public.round_interests to authenticated;
do $$ declare f record; begin
  -- closed first, then the ones the app may call
  for f in select p.oid::regprocedure::text s from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname in ('guard_campaign_review', 'round_step', 'submit_campaign', 'unsubmit_campaign', 'admin_check_campaign', 'admin_review_campaign', 'guard_pledge_review', 'round_open', 'tell_round_interest', 'doc_in_review',
    'campaigns_progress', 'membership_paper', 'cycle_days', 'membership_tick', 'plan_limit_of', 'plan_used', 'enforce_plan_limit', 'set_plan', 'set_auto_renew', 'retry_membership', 'my_entitlements', 'admin_set_price', 'admin_set_limit', 'admin_test_failed_renewal', 'site_status', 'admin_set_maintenance', 'is_staff',
    'admin_set_moderator', 'admin_analytics', 'company_facets', 'companies_near', 'my_chats', 'admin_review_company', 'resubmit_company') loop execute 'revoke all on function ' || f.s || ' from public, anon, authenticated'; end loop;
end $$;
grant execute on function public.submit_campaign(uuid), public.unsubmit_campaign(uuid), public.admin_check_campaign(uuid, text, boolean, text), public.admin_review_campaign(uuid, text, text), public.round_open(uuid), public.doc_in_review(text), public.campaigns_progress(uuid[]),
  public.set_plan(text, text, text), public.set_auto_renew(boolean), public.retry_membership(), public.my_entitlements(), public.admin_set_price(text, text, int, int, text), public.admin_set_limit(text, int, int, int, text), public.admin_test_failed_renewal(uuid), public.site_status(),
  public.admin_set_maintenance(boolean, text), public.is_staff(), public.admin_set_moderator(uuid, boolean, text), public.admin_analytics(boolean), public.company_facets(), public.companies_near(double precision, double precision, int, int), public.my_chats(),
  public.admin_review_company(uuid, text, text, boolean), public.resubmit_company(uuid) to authenticated;
grant execute on function public.site_status() to anon;

-- ---- keep these last two lines ----
notify pgrst, 'reload schema';
insert into public.schema_migrations (version, name) values ('0015', 'launch_readiness');
