-- A copy for reading. The real one is supabase/migrations/0012_business_intelligence.sql: run that (or the one-paste update file), not this.
-- =============================================================================
-- Migration 0012: business_intelligence
-- Run once in Supabase > SQL Editor. It keeps all data. Running it twice is refused. Never edit it after it has run anywhere.
-- =============================================================================
do $$ begin
  if to_regclass('public.schema_migrations') is null then
    raise exception 'Run the earlier migrations first: this database has no migration log yet (run supabase/adopt-baseline.sql once).';
  end if;
  if not exists (select 1 from public.schema_migrations where version = '0011') then
    raise exception 'Run the earlier migrations first: this database is not at 0011 yet.';
  end if;
  if exists (select 1 from public.schema_migrations where version = '0012') then
    raise exception 'Migration 0012 was already applied. Nothing was changed.';
  end if;
end $$;

-- ---- Bengaluru business intelligence: real companies and events with a source for every line, reviewed by an admin before anybody sees them ----
-- Kept apart from public.companies on purpose: those belong to DEDRO members. A business in these tables has not joined DEDRO.

create function public.bi_ok_url(u text) returns boolean language sql immutable set search_path = public as $$ select char_length(u) <= 600 and u ~ '^https?://[^\s<>"]{4,}$'; $$;

create table public.bi_sources (
  id uuid primary key default gen_random_uuid(),
  source_name text not null check (char_length(source_name) between 2 and 160),
  source_type text not null check (source_type in ('government', 'company', 'news', 'research', 'database')),
  source_url text not null unique check (public.bi_ok_url(source_url)),
  publisher text not null default '', publication_date date, access_date date not null default current_date,
  licence_name text not null default 'Not stated', licence_url text not null default '',
  commercial_reuse_allowed boolean,                                   -- null = not clear, ask a lawyer
  attribution_required boolean not null default true,
  usage_restrictions text not null default '', notes text not null default '', created_at timestamptz not null default now()
);
create table public.bi_companies (
  id uuid primary key default gen_random_uuid(),
  ext_id text not null unique check (ext_id ~ '^[a-z0-9][a-z0-9-]{1,80}$'),   -- the same company always gets the same key, so importing twice adds nothing
  company_name text not null check (char_length(company_name) between 2 and 200), legal_entity_name text,
  cin text unique check (cin ~ '^[LUF][0-9]{5}[A-Z]{2}[0-9]{4}[A-Z]{3}[0-9]{6}$'),
  website text check (website is null or public.bi_ok_url(website)),
  founded_date date, founded_year int check (founded_year between 1850 and 2100), incorporation_date date,
  industry text not null default 'Other', sub_industry text, company_description text not null default '' check (char_length(company_description) <= 600),
  registered_office text, operational_headquarters text, city text not null default 'Bengaluru', state text not null default 'Karnataka', country text not null default 'India',
  location_type text not null default 'not_confirmed' check (location_type in ('registered_office', 'operational_headquarters', 'branch_only', 'founded_then_moved', 'not_confirmed')),
  location_evidence text not null default '',
  dpiit_recognised boolean, dpiit_recognition_date date,               -- null = not known
  company_status text, company_status_as_of date, company_class text, company_category text, authorised_capital numeric, paid_up_capital numeric,
  logo_url text, source_url text not null check (public.bi_ok_url(source_url)),
  verification_status text not null default 'unverified' check (verification_status in ('officially_verified', 'company_confirmed', 'multiple_sources', 'single_source', 'unverified', 'disputed', 'outdated')),
  last_verified_at timestamptz, is_demo boolean not null default false check (not is_demo), is_historical boolean not null default true,
  publication_status text not null default 'pending' check (publication_status in ('pending', 'approved', 'rejected', 'archived')),
  created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create table public.bi_startups (
  id uuid primary key default gen_random_uuid(), company_id uuid not null unique references public.bi_companies(id) on delete cascade,
  startup_name text not null, founding_year int, sector text not null default 'Other', sub_sector text, startup_stage text, dpiit_status text, recognition_date date,
  incubator text, accelerator text, headquarters text, website text, source_url text not null check (public.bi_ok_url(source_url)), verification_status text not null default 'unverified', created_at timestamptz not null default now()
);
create table public.bi_company_events (
  id uuid primary key default gen_random_uuid(), ext_id text not null unique, company_id uuid not null references public.bi_companies(id) on delete cascade,
  event_type text not null check (event_type in ('company_founded', 'incorporation', 'product_launch', 'funding', 'acquisition', 'merger', 'partnership', 'expansion', 'new_office', 'leadership', 'award', 'government_recognition', 'business_milestone', 'closure', 'other')),
  event_title text not null check (char_length(event_title) between 5 and 160), event_description text not null default '' check (char_length(event_description) <= 600),
  event_date date, date_precision text not null default 'day' check (date_precision in ('day', 'month', 'year', 'unknown')), announcement_date date,
  source_url text not null check (public.bi_ok_url(source_url)), second_source_url text check (second_source_url is null or public.bi_ok_url(second_source_url)), notes text not null default '',
  verification_status text not null default 'unverified' check (verification_status in ('officially_verified', 'company_confirmed', 'multiple_sources', 'single_source', 'unverified', 'disputed', 'outdated')),
  publication_status text not null default 'pending' check (publication_status in ('pending', 'approved', 'rejected', 'archived')), created_at timestamptz not null default now(),
  check ((event_date is null) = (date_precision = 'unknown'))
);
create table public.bi_funding_rounds (
  id uuid primary key default gen_random_uuid(), event_id uuid not null unique references public.bi_company_events(id) on delete cascade, company_id uuid not null references public.bi_companies(id) on delete cascade,
  funding_date date, funding_stage text, funding_amount numeric check (funding_amount > 0), currency text check (currency in ('USD', 'INR', 'EUR', 'GBP', 'SGD')),
  funding_amount_inr numeric, lead_investor text, participating_investors text, funding_description text not null default '', source_url text not null check (public.bi_ok_url(source_url)),
  announcement_date date, verification_status text not null default 'unverified', created_at timestamptz not null default now(),
  check (funding_amount is null or currency is not null), check (funding_amount_inr is null or currency = 'INR')     -- never a guessed exchange rate
);
create table public.bi_annual_statistics (
  id uuid primary key default gen_random_uuid(), year int not null check (year between 2000 and 2100), geography text not null, industry text not null, metric_name text not null, metric_value numeric not null, metric_unit text not null,
  reporting_period text not null, source_url text not null check (public.bi_ok_url(source_url)), methodology text not null default '', verification_status text not null default 'single_source',
  publication_status text not null default 'pending' check (publication_status in ('pending', 'approved', 'rejected', 'archived')), created_at timestamptz not null default now(),
  unique (year, geography, industry, metric_name, reporting_period, source_url)
);
create table public.bi_feed_posts (
  id uuid primary key default gen_random_uuid(), company_id uuid not null references public.bi_companies(id) on delete cascade, event_id uuid not null unique references public.bi_company_events(id) on delete cascade,
  headline text not null check (char_length(headline) between 5 and 160), summary text not null check (char_length(summary) between 10 and 600), category text not null, event_date date not null, date_precision text not null default 'day',
  publication_date timestamptz, source_url text not null check (public.bi_ok_url(source_url)), image_url text, verification_status text not null, historical_label text not null default 'Historical archive',
  publication_status text not null default 'pending' check (publication_status in ('pending', 'approved', 'rejected', 'archived')), created_at timestamptz not null default now()
);
create table public.bi_verification_logs (
  id bigint generated always as identity primary key, record_type text not null, record_id uuid not null, previous_status text, new_status text, reviewer uuid references public.profiles(id) on delete set null,
  verification_notes text not null default '', source_url text not null default '', verified_at timestamptz not null default now()
);
create table public.bi_import_logs (
  id bigint generated always as identity primary key, source text not null, collected_on date not null, records_found int not null default 0, imported int not null default 0, rejected int not null default 0,
  needs_review int not null default 0, duplicates int not null default 0, errors text not null default '', created_at timestamptz not null default now()
);
create index on public.bi_companies (publication_status, company_name); create index on public.bi_companies (industry); create index on public.bi_companies (incorporation_date);
create index on public.bi_company_events (company_id); create index on public.bi_company_events (publication_status, event_date desc);
create index on public.bi_funding_rounds (company_id); create index on public.bi_feed_posts (publication_status, event_date desc); create index on public.bi_feed_posts (company_id);
create index on public.bi_verification_logs (record_type, record_id); create index on public.bi_verification_logs (verified_at desc);

-- ---- What may be shown. A post needs a date, a source and evidence that nobody disputes; its company and event are approved with it. ----
create function public.bi_guard_publish() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.publication_status = 'approved' and new.verification_status in ('unverified', 'disputed', 'outdated') then raise exception 'bi_not_verified'; end if;
  if tg_table_name = 'bi_feed_posts' and new.publication_status = 'approved' and not exists (select 1 from public.bi_companies c where c.id = (to_jsonb(new) ->> 'company_id')::uuid and c.publication_status = 'approved') then raise exception 'bi_company_not_approved'; end if;
  if tg_table_name = 'bi_companies' then
    if new.publication_status = 'approved' and new.location_type = 'not_confirmed' then raise exception 'bi_no_location'; end if;
    new.updated_at := now(); if tg_op = 'UPDATE' and new.verification_status is distinct from old.verification_status then new.last_verified_at := now(); end if;
  end if;
  return new;
end $$;
create trigger bi_companies_guard before insert or update on public.bi_companies for each row execute function public.bi_guard_publish();
create trigger bi_events_guard before insert or update on public.bi_company_events for each row execute function public.bi_guard_publish();
create trigger bi_stats_guard before insert or update on public.bi_annual_statistics for each row execute function public.bi_guard_publish();
create trigger bi_posts_guard before insert or update on public.bi_feed_posts for each row execute function public.bi_guard_publish();

-- ---- Every change of status is written down, by whom and when ----
create function public.bi_log_status() returns trigger
language plpgsql security definer set search_path = public as $$
declare o jsonb := to_jsonb(old); n jsonb := to_jsonb(new); a text := coalesce(o ->> 'verification_status', '') || ' / ' || coalesce(o ->> 'publication_status', ''); b text := coalesce(n ->> 'verification_status', '') || ' / ' || coalesce(n ->> 'publication_status', '');
begin
  insert into public.bi_verification_logs (record_type, record_id, previous_status, new_status, reviewer, verification_notes, source_url)
  values (tg_table_name, new.id, a, b, auth.uid(), left(coalesce(current_setting('dedro.bi_note', true), ''), 300), coalesce(n ->> 'source_url', ''));
  return null;
end $$;
do $$ declare t text; begin
  foreach t in array array['bi_companies', 'bi_company_events', 'bi_feed_posts', 'bi_annual_statistics'] loop
    execute format('create trigger %I after update on public.%I for each row when (old is distinct from new) execute function public.bi_log_status()', t || '_log', t);
  end loop;
end $$;

-- ---- Admin work: approve or reject a post, correct a line, merge doubles ----
create function public.bi_review_post(p_post uuid, p_approve boolean, p_note text default '') returns text
language plpgsql security definer set search_path = public as $$
declare f public.bi_feed_posts;
begin
  if not public.is_admin() then return 'not allowed'; end if;
  select * into f from public.bi_feed_posts where id = p_post for update; if not found then return 'not_found'; end if;
  if not p_approve and char_length(btrim(coalesce(p_note, ''))) < 3 then return 'reason_required'; end if;
  perform set_config('dedro.bi_note', coalesce(btrim(p_note), ''), true);
  if p_approve then
    if f.verification_status in ('unverified', 'disputed', 'outdated') then return 'bi_not_verified'; end if;
    if exists (select 1 from public.bi_companies c where c.id = f.company_id and (c.location_type = 'not_confirmed' or c.verification_status in ('unverified', 'disputed', 'outdated'))) then return 'bi_no_location'; end if;
    update public.bi_companies set publication_status = 'approved' where id = f.company_id and publication_status <> 'approved';
    update public.bi_company_events set publication_status = 'approved' where id = f.event_id and publication_status <> 'approved';
    update public.bi_feed_posts set publication_status = 'approved', publication_date = now() where id = p_post;
  else
    update public.bi_feed_posts set publication_status = 'rejected', publication_date = null where id = p_post;
    update public.bi_company_events set publication_status = 'rejected' where id = f.event_id;
  end if;
  insert into public.admin_log (admin_id, action, target, detail) values (auth.uid(), case when p_approve then 'approve_archive_post' else 'reject_archive_post' end, p_post::text, left(f.headline || case when btrim(coalesce(p_note, '')) <> '' then ' · ' || p_note else '' end, 300));
  return 'ok';
end $$;

create function public.bi_merge_companies(p_keep uuid, p_drop uuid, p_note text) returns text
language plpgsql security definer set search_path = public as $$
declare d public.bi_companies;
begin
  if not public.is_admin() then return 'not allowed'; end if;
  if p_keep = p_drop or char_length(btrim(coalesce(p_note, ''))) < 3 then return 'reason_required'; end if;
  select * into d from public.bi_companies where id = p_drop; if not found or not exists (select 1 from public.bi_companies where id = p_keep) then return 'not_found'; end if;
  update public.bi_company_events set company_id = p_keep where company_id = p_drop; update public.bi_funding_rounds set company_id = p_keep where company_id = p_drop; update public.bi_feed_posts set company_id = p_keep where company_id = p_drop;
  delete from public.bi_companies where id = p_drop;
  update public.bi_companies set cin = coalesce(cin, d.cin), incorporation_date = coalesce(incorporation_date, d.incorporation_date), registered_office = coalesce(registered_office, d.registered_office), website = coalesce(website, d.website), founded_year = coalesce(founded_year, d.founded_year) where id = p_keep;
  insert into public.bi_verification_logs (record_type, record_id, previous_status, new_status, reviewer, verification_notes, source_url) values ('bi_companies', p_keep, 'separate', 'merged with ' || d.ext_id, auth.uid(), left(p_note, 300), d.source_url);
  insert into public.admin_log (admin_id, action, target, detail) values (auth.uid(), 'merge_companies', p_keep::text, left(d.company_name || ' · ' || p_note, 300));
  return 'ok';
end $$;

create function public.bi_quality() returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'not allowed'; end if;
  return jsonb_build_object(
    'companies', (select count(*) from bi_companies), 'with_cin', (select count(*) from bi_companies where cin is not null), 'location_not_confirmed', (select count(*) from bi_companies where location_type = 'not_confirmed'),
    'startups', (select count(*) from bi_startups), 'funding', (select count(*) from bi_funding_rounds), 'funding_without_amount', (select count(*) from bi_funding_rounds where funding_amount is null),
    'events', (select count(*) from bi_company_events), 'events_without_date', (select count(*) from bi_company_events where event_date is null), 'statistics', (select count(*) from bi_annual_statistics),
    'posts_pending', (select count(*) from bi_feed_posts where publication_status = 'pending'), 'posts_approved', (select count(*) from bi_feed_posts where publication_status = 'approved'), 'posts_rejected', (select count(*) from bi_feed_posts where publication_status = 'rejected'),
    'sources', (select count(*) from bi_sources), 'sources_reuse_unclear', (select count(*) from bi_sources where commercial_reuse_allowed is null),
    'by_year', coalesce((select jsonb_object_agg(y, n) from (select extract(year from event_date)::int as y, count(*) as n from bi_company_events where event_date is not null group by 1) t), '{}'::jsonb),
    'by_status', coalesce((select jsonb_object_agg(verification_status, n) from (select verification_status, count(*) as n from bi_company_events group by 1) t), '{}'::jsonb),
    'possible_doubles', coalesce((select jsonb_agg(x) from (select min(company_name) as name, array_agg(id) as ids from bi_companies group by regexp_replace(lower(company_name), '[^a-z0-9]|private limited|pvt ltd|limited|technologies', '', 'g') having count(*) > 1 limit 50) x), '[]'::jsonb));
end $$;

-- ---- Locks ----
revoke all on function public.bi_ok_url(text), public.bi_guard_publish(), public.bi_log_status(), public.bi_review_post(uuid, boolean, text), public.bi_merge_companies(uuid, uuid, text), public.bi_quality() from public, anon;
grant execute on function public.bi_ok_url(text), public.bi_review_post(uuid, boolean, text), public.bi_merge_companies(uuid, uuid, text), public.bi_quality() to authenticated;
do $$ declare t text; begin
  foreach t in array array['bi_sources', 'bi_companies', 'bi_startups', 'bi_company_events', 'bi_funding_rounds', 'bi_annual_statistics', 'bi_feed_posts', 'bi_verification_logs', 'bi_import_logs'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from anon', t);
    execute format('create policy "admins read all" on public.%I for select to authenticated using (public.is_admin())', t);
    if t not in ('bi_verification_logs', 'bi_import_logs') then
      execute format('create policy "admins correct" on public.%I for update to authenticated using (public.is_admin()) with check (public.is_admin())', t);
      execute format('grant select, update on public.%I to authenticated', t); execute format('revoke insert, delete on public.%I from authenticated', t);
    else execute format('grant select on public.%I to authenticated', t); execute format('revoke insert, update, delete on public.%I from authenticated', t); end if;
    execute format('create policy "guests are read-only (insert)" on public.%I as restrictive for insert to authenticated with check (not public.is_guest())', t);
    execute format('create policy "guests are read-only (update)" on public.%I as restrictive for update to authenticated using (not public.is_guest())', t);
    execute format('create policy "guests are read-only (delete)" on public.%I as restrictive for delete to authenticated using (not public.is_guest())', t);
  end loop;
  foreach t in array array['bi_companies', 'bi_company_events', 'bi_annual_statistics', 'bi_feed_posts'] loop
    execute format('create policy "everyone signed in reads what is approved" on public.%I for select to authenticated using (publication_status = ''approved'')', t);
  end loop;
end $$;
create policy "funding of approved events" on public.bi_funding_rounds for select to authenticated using (exists (select 1 from public.bi_company_events e where e.id = event_id and e.publication_status = 'approved'));
create policy "start-ups of approved companies" on public.bi_startups for select to authenticated using (exists (select 1 from public.bi_companies c where c.id = company_id and c.publication_status = 'approved'));

-- ---- keep these last two lines ----
notify pgrst, 'reload schema';
insert into public.schema_migrations (version, name) values ('0012', 'business_intelligence');
