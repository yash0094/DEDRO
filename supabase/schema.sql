-- GENERATED FILE. Do not edit. Built by scripts/build-schema.sh from supabase/reset.sql + supabase/migrations/*.sql.
-- To change the database: bash scripts/new-migration.sh short_name, edit the new file, then bash scripts/build-schema.sh

-- =============================================================================
-- DEDRO database, version 2 (December 2026). One file: run it once in
-- Supabase → SQL Editor → New query → paste → Run.
--
-- WARNING: PART 1 DELETES EVERY TABLE, FUNCTION AND ROW IN THE public SCHEMA
-- (all old accounts' profiles, posts, wallet records). Auth logins are kept, but
-- each person gets a fresh, empty profile the next time they sign in.
--
-- Security model:
--   * Row Level Security is ON for every table. Nothing is readable unless a
--     policy below allows it.
--   * People who are not signed in ("anon") can read only approved companies.
--   * Money in the wallet is simulated, and it only moves through the wallet_*
--     functions, which check limits and lock rows. Nobody can write the wallet
--     tables directly.
--   * Columns that grant power (role, plan, company status, verified) can only
--     be changed by an admin or the server.
-- =============================================================================

-- -----------------------------------------------------------------------------
-- PART 1. RESET
-- -----------------------------------------------------------------------------
drop trigger if exists on_auth_user_created on auth.users;

do $$
declare r record;
begin
  -- storage policies that belonged to the old app
  for r in select policyname from pg_policies
           where schemaname = 'storage' and tablename = 'objects'
             and (coalesce(qual, '') || coalesce(with_check, '')) ~ '(public-media|private-docs)'
  loop execute format('drop policy if exists %I on storage.objects', r.policyname); end loop;
  -- every table and view in public
  for r in select tablename from pg_tables where schemaname = 'public'
  loop execute format('drop table if exists public.%I cascade', r.tablename); end loop;
  for r in select viewname from pg_views where schemaname = 'public'
  loop execute format('drop view if exists public.%I cascade', r.viewname); end loop;
  -- every function in public
  for r in select p.oid::regprocedure as sig from pg_proc p join pg_namespace n on n.oid = p.pronamespace
           where n.nspname = 'public' and p.prokind = 'f'
  loop execute format('drop function if exists %s cascade', r.sig); end loop;
end $$;

-- ##### 0001_baseline.sql #####
-- =============================================================================
-- Migration 0001: baseline. Everything DEDRO v2 starts with (tables, security rules, wallet functions, storage rules).
-- Never edit this file once a real database has run it. Make a new migration instead:  bash scripts/new-migration.sh short_name
-- =============================================================================

-- -----------------------------------------------------------------------------
-- PART 2. HELPERS
-- -----------------------------------------------------------------------------
create table public.profiles (
  id          uuid primary key references auth.users(id) on delete cascade,
  full_name   text not null default '' check (char_length(full_name) <= 80),
  username    text unique check (username ~ '^[a-z0-9_.]{3,30}$' and username !~ '^(admin|administrator|dedro|dedro_.*|.*_dedro|support|help|security|official|staff|team|moderator|mod|root|system|null|undefined|api|www|billing|payments?|wallet|kyc)$'),   -- reserved: nobody can pose as staff
  headline    text not null default '' check (char_length(headline) <= 140),
  bio         text not null default '' check (char_length(bio) <= 600),
  location    text not null default '' check (char_length(location) <= 80),
  website     text not null default '' check (website = '' or website ~ '^https://[^\s]{3,200}$'),
  linkedin    text not null default '' check (linkedin = '' or linkedin ~ '^https://([a-z]{2,3}\.)?linkedin\.com/[^\s]{1,200}$'),
  x_handle    text not null default '' check (x_handle = '' or x_handle ~ '^[A-Za-z0-9_]{1,15}$'),
  skills      text[] not null default '{}' check (cardinality(skills) <= 20),
  open_to     text[] not null default '{}' check (cardinality(open_to) <= 6),
  avatar_path text,
  cover_path  text,
  role        text not null default 'user' check (role in ('user','admin')),
  plan        text not null default 'free' check (plan in ('free','pro','business')),
  account_type text check (account_type in ('user','investor','founder')),  -- picked on first sign-in; a display choice, grants nothing
  kyc_verified boolean not null default false,                                -- set only when an admin approves KYC
  terms_accepted_at timestamptz,                                              -- set only by accept_terms()
  terms_version text,
  created_at  timestamptz not null default now()
);

create function public.is_admin() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.profiles where id = auth.uid() and role = 'admin');
$$;

-- Admins, the server (service_role key) and the SQL editor are trusted. App users never are.
-- Decided from the request's login token, not current_user, so it gives the same answer
-- inside SECURITY DEFINER triggers (where current_user is the function owner).
create function public.is_trusted() returns boolean
language sql stable set search_path = public as $$
  select public.is_admin()
      or coalesce(auth.jwt() ->> 'role', '') = 'service_role'
      or (coalesce(auth.jwt() ->> 'role', '') = '' and session_user <> 'authenticator');
$$;

-- Guests use Supabase anonymous sign-in. They can look around but not move demo money.
create function public.is_guest() returns boolean
language sql stable as $$
  select coalesce((auth.jwt() ->> 'is_anonymous')::boolean, false);
$$;

create function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles (id, full_name)
  values (new.id, left(coalesce(new.raw_user_meta_data ->> 'full_name', new.raw_user_meta_data ->> 'name', ''), 80))
  on conflict (id) do nothing;
  return new;
end $$;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();

-- Existing logins get a profile straight away.
insert into public.profiles (id, full_name)
select id, left(coalesce(raw_user_meta_data ->> 'full_name', raw_user_meta_data ->> 'name', ''), 80) from auth.users
on conflict (id) do nothing;

create function public.guard_profile() returns trigger
language plpgsql set search_path = public as $$
begin
  if not public.is_trusted() and (new.role is distinct from old.role or new.id is distinct from old.id
     or (new.plan is distinct from old.plan and coalesce(current_setting('dedro.plan_change', true), '') <> 'on')
     or (new.kyc_verified is distinct from old.kyc_verified and coalesce(current_setting('dedro.kyc_sync', true), '') <> 'on')
     or ((new.terms_accepted_at is distinct from old.terms_accepted_at or new.terms_version is distinct from old.terms_version)
         and coalesce(current_setting('dedro.terms', true), '') <> 'on')) then
    raise exception 'not allowed';
  end if;
  return new;
end $$;
create trigger profiles_guard before update on public.profiles for each row execute function public.guard_profile();

alter table public.profiles enable row level security;
create policy "signed-in people see profiles" on public.profiles for select to authenticated using (true);
create policy "you edit your own profile" on public.profiles for update to authenticated using (id = auth.uid()) with check (id = auth.uid());

create table public.experiences (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null references public.profiles(id) on delete cascade default auth.uid(),
  title       text not null check (char_length(title) between 2 and 80),
  org         text not null check (char_length(org) between 2 and 80),
  started     text not null default '' check (char_length(started) <= 20),
  ended       text not null default '' check (char_length(ended) <= 20),
  description text not null default '' check (char_length(description) <= 500),
  created_at  timestamptz not null default now()
);
create index on public.experiences (user_id);
alter table public.experiences enable row level security;
create policy "read experiences" on public.experiences for select to authenticated using (true);
create policy "own experiences" on public.experiences for all to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());

-- Notifications are written only by the functions and triggers below.
create table public.notifications (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null references public.profiles(id) on delete cascade,
  kind       text not null check (kind in ('network','account','business','careers','finance','community')),
  title      text not null check (char_length(title) <= 160),
  body       text not null default '' check (char_length(body) <= 400),
  link       text not null default '' check (char_length(link) <= 200),
  read_at    timestamptz,
  created_at timestamptz not null default now()
);
create index on public.notifications (user_id, created_at desc);
alter table public.notifications enable row level security;
create policy "read own notifications" on public.notifications for select to authenticated using (user_id = auth.uid());

create function public.notify(p_user uuid, p_kind text, p_title text, p_body text, p_link text) returns void
language sql security definer set search_path = public as $$
  insert into public.notifications (user_id, kind, title, body, link)
  values (p_user, p_kind, left(p_title, 160), left(coalesce(p_body, ''), 400), left(coalesce(p_link, ''), 200));
$$;
revoke all on function public.notify(uuid, text, text, text, text) from public, anon, authenticated;

create function public.mark_notifications_read(p_ids uuid[] default null) returns void
language sql security definer set search_path = public as $$
  update public.notifications set read_at = now()
  where user_id = auth.uid() and read_at is null and (p_ids is null or id = any(p_ids));
$$;
revoke all on function public.mark_notifications_read(uuid[]) from public, anon;
grant execute on function public.mark_notifications_read(uuid[]) to authenticated;

-- -----------------------------------------------------------------------------
-- PART 3. BUSINESS
-- -----------------------------------------------------------------------------
create table public.companies (
  id          uuid primary key default gen_random_uuid(),
  owner_id    uuid not null references public.profiles(id) on delete cascade default auth.uid(),
  name        text not null check (char_length(name) between 2 and 80),
  tagline     text not null default '' check (char_length(tagline) <= 140),
  description text not null default '' check (char_length(description) <= 3000),
  industry    text not null default 'Other' check (char_length(industry) <= 40),
  city        text not null default '' check (char_length(city) <= 60),
  website     text not null default '' check (website = '' or website ~ '^https://[^\s]{3,200}$'),
  logo_path   text,
  stage       text not null default 'operating' check (stage in ('idea','pre-seed','seed','series-a','growth','operating')),
  team_size   int check (team_size between 1 and 100000),
  status      text not null default 'pending' check (status in ('pending','approved','rejected')),
  verified    boolean not null default false,
  created_at  timestamptz not null default now()
);
create index on public.companies (status, created_at desc);
create index on public.companies (owner_id);

create function public.guard_company() returns trigger
language plpgsql set search_path = public as $$
begin
  if not public.is_trusted() then
    if tg_op = 'INSERT' then
      new.owner_id := auth.uid(); new.status := 'pending'; new.verified := false;
    elsif new.status is distinct from old.status or new.verified is distinct from old.verified or new.owner_id is distinct from old.owner_id then
      raise exception 'not allowed';
    end if;
  end if;
  return new;
end $$;
create trigger companies_guard before insert or update on public.companies for each row execute function public.guard_company();

create function public.owns_company(p uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.companies where id = p and owner_id = auth.uid());
$$;

alter table public.companies enable row level security;
create policy "approved companies are public" on public.companies for select to anon, authenticated using (status = 'approved');
create policy "owners and admins see all their companies" on public.companies for select to authenticated using (owner_id = auth.uid() or public.is_admin());
create policy "register a company" on public.companies for insert to authenticated with check (owner_id = auth.uid() and not public.is_guest());
create policy "owners edit, admins review" on public.companies for update to authenticated using (owner_id = auth.uid() or public.is_admin()) with check (owner_id = auth.uid() or public.is_admin());
create policy "owners or admins delete" on public.companies for delete to authenticated using (owner_id = auth.uid() or public.is_admin());

create function public.on_company_review() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.status is distinct from old.status and new.status in ('approved','rejected') then
    perform public.notify(new.owner_id, 'business',
      case when new.status = 'approved' then new.name || ' is approved and now public' else new.name || ' was not approved' end,
      '', '/company/' || new.id);
  end if;
  return new;
end $$;
create trigger companies_reviewed after update on public.companies for each row execute function public.on_company_review();

create table public.follows (
  user_id    uuid not null references public.profiles(id) on delete cascade default auth.uid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_id, company_id)
);
create index on public.follows (company_id);
alter table public.follows enable row level security;
create policy "read follows" on public.follows for select to authenticated using (true);
create policy "follow" on public.follows for insert to authenticated with check (user_id = auth.uid());
create policy "unfollow" on public.follows for delete to authenticated using (user_id = auth.uid());

create table public.jobs (
  id          uuid primary key default gen_random_uuid(),
  company_id  uuid not null references public.companies(id) on delete cascade,
  title       text not null check (char_length(title) between 2 and 100),
  description text not null check (char_length(description) between 10 and 3000),
  kind        text not null default 'job' check (kind in ('job','internship','gig')),
  work_mode   text not null check (work_mode in ('remote','onsite','hybrid')),
  location    text not null default '' check (char_length(location) <= 80),
  pay         text not null default '' check (char_length(pay) <= 60),
  closes_on   date,
  is_open     boolean not null default true,
  created_at  timestamptz not null default now()
);
create index on public.jobs (is_open, created_at desc);
alter table public.jobs enable row level security;
create policy "open jobs at approved companies" on public.jobs for select to authenticated
  using ((is_open and exists (select 1 from public.companies c where c.id = company_id and c.status = 'approved')) or public.owns_company(company_id));
create policy "owners manage jobs" on public.jobs for all to authenticated using (public.owns_company(company_id)) with check (public.owns_company(company_id));

-- Six hiring stages, moved by the hiring company.
create table public.applications (
  id           uuid primary key default gen_random_uuid(),
  job_id       uuid not null references public.jobs(id) on delete cascade,
  applicant_id uuid not null references public.profiles(id) on delete cascade default auth.uid(),
  note         text not null default '' check (char_length(note) <= 1500),
  status       text not null default 'applied' check (status in ('applied','screening','interview','offer','hired','rejected')),
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now(),
  unique (job_id, applicant_id)
);
create function public.job_company(p_job uuid) returns uuid
language sql stable security definer set search_path = public as $$ select company_id from public.jobs where id = p_job $$;

create function public.guard_application() returns trigger
language plpgsql security definer set search_path = public as $$
declare owner uuid; jt text;
begin
  select c.owner_id, j.title into owner, jt from public.jobs j join public.companies c on c.id = j.company_id where j.id = new.job_id;
  if tg_op = 'INSERT' then
    if not public.is_trusted() then new.applicant_id := auth.uid(); new.status := 'applied'; end if;
    if not exists (select 1 from public.jobs j join public.companies c on c.id = j.company_id where j.id = new.job_id and j.is_open and c.status = 'approved') then
      raise exception 'job_closed';
    end if;
    perform public.notify(owner, 'careers', 'New application for ' || jt, '', '/employer');
  else
    if not public.is_trusted() and (owner is distinct from auth.uid()) then raise exception 'not allowed'; end if;
    if new.job_id is distinct from old.job_id or new.applicant_id is distinct from old.applicant_id or new.note is distinct from old.note then
      raise exception 'not allowed';
    end if;
    new.updated_at := now();
    if new.status is distinct from old.status then
      perform public.notify(new.applicant_id, 'careers', 'Your application for ' || jt || ' moved to ' || new.status, '', '/applications');
    end if;
  end if;
  return new;
end $$;
create trigger applications_guard before insert or update on public.applications for each row execute function public.guard_application();

alter table public.applications enable row level security;
create policy "applicant or hiring company reads" on public.applications for select to authenticated
  using (applicant_id = auth.uid() or public.owns_company(public.job_company(job_id)));
create policy "apply as yourself" on public.applications for insert to authenticated with check (applicant_id = auth.uid() and not public.is_guest());
create policy "hiring company moves stages" on public.applications for update to authenticated
  using (public.owns_company(public.job_company(job_id))) with check (public.owns_company(public.job_company(job_id)));
create policy "applicant withdraws" on public.applications for delete to authenticated using (applicant_id = auth.uid());

create table public.saved_jobs (
  user_id uuid not null references public.profiles(id) on delete cascade default auth.uid(),
  job_id  uuid not null references public.jobs(id) on delete cascade,
  primary key (user_id, job_id)
);
alter table public.saved_jobs enable row level security;
create policy "own saved jobs" on public.saved_jobs for all to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());

-- Capital: companies raise; investors register interest (no money moves).
create table public.campaigns (
  id            uuid primary key default gen_random_uuid(),
  company_id    uuid not null references public.companies(id) on delete cascade,
  title         text not null check (char_length(title) between 3 and 100),
  summary       text not null default '' check (char_length(summary) <= 1500),
  target_rupees bigint not null check (target_rupees between 10000 and 1000000000),
  min_ticket    bigint not null default 10000 check (min_ticket between 1000 and 100000000),
  closes_on     date not null,
  status        text not null default 'open' check (status in ('open','closed')),
  created_at    timestamptz not null default now()
);
alter table public.campaigns enable row level security;
create policy "read campaigns of approved companies" on public.campaigns for select to authenticated
  using (exists (select 1 from public.companies c where c.id = company_id and c.status = 'approved') or public.owns_company(company_id));
create policy "owners manage campaigns" on public.campaigns for all to authenticated using (public.owns_company(company_id)) with check (public.owns_company(company_id) and not public.is_guest());

create table public.campaign_interests (
  campaign_id   uuid not null references public.campaigns(id) on delete cascade,
  user_id       uuid not null references public.profiles(id) on delete cascade default auth.uid(),
  amount_rupees bigint not null check (amount_rupees between 1000 and 100000000),
  paid_paise    bigint not null default 0 check (paid_paise >= 0),   -- demo money held for this round (escrow)
  settled       text not null default 'held' check (settled in ('held','released','refunded')),
  note          text not null default '' check (char_length(note) <= 600),
  created_at    timestamptz not null default now(),
  primary key (campaign_id, user_id)
);
create function public.campaign_company(p uuid) returns uuid
language sql stable security definer set search_path = public as $$ select company_id from public.campaigns where id = p $$;
alter table public.campaign_interests enable row level security;
create policy "investor or company reads interest" on public.campaign_interests for select to authenticated
  using (user_id = auth.uid() or public.owns_company(public.campaign_company(campaign_id)));
-- No insert/delete policies: money is pledged and taken back only through pledge_campaign() and withdraw_pledge().

-- Progress bar numbers without exposing who pledged.
create function public.campaign_progress(p uuid) returns table (interested bigint, investors bigint)
language sql stable security definer set search_path = public as $$
  select coalesce(sum(amount_rupees), 0)::bigint, count(*)::bigint from public.campaign_interests where campaign_id = p and settled <> 'refunded';
$$;
revoke all on function public.campaign_progress(uuid) from public, anon;
grant execute on function public.campaign_progress(uuid) to authenticated;

-- Marketplace
create table public.listings (
  id          uuid primary key default gen_random_uuid(),
  company_id  uuid not null references public.companies(id) on delete cascade,
  title       text not null check (char_length(title) between 3 and 100),
  description text not null default '' check (char_length(description) <= 2000),
  category    text not null default 'Service' check (category in ('Product','Service')),
  price       text not null default '' check (char_length(price) <= 40),
  status      text not null default 'active' check (status in ('active','paused')),
  created_at  timestamptz not null default now()
);
alter table public.listings enable row level security;
create policy "read active listings" on public.listings for select to authenticated
  using ((status = 'active' and exists (select 1 from public.companies c where c.id = company_id and c.status = 'approved')) or public.owns_company(company_id));
create policy "owners manage listings" on public.listings for all to authenticated using (public.owns_company(company_id)) with check (public.owns_company(company_id));

create table public.enquiries (
  id         uuid primary key default gen_random_uuid(),
  listing_id uuid not null references public.listings(id) on delete cascade,
  user_id    uuid not null references public.profiles(id) on delete cascade default auth.uid(),
  message    text not null check (char_length(message) between 2 and 1000),
  reply      text not null default '' check (char_length(reply) <= 1000),
  created_at timestamptz not null default now()
);
create function public.listing_company(p uuid) returns uuid
language sql stable security definer set search_path = public as $$ select company_id from public.listings where id = p $$;
create function public.guard_enquiry() returns trigger
language plpgsql security definer set search_path = public as $$
declare owner uuid;
begin
  select c.owner_id into owner from public.listings l join public.companies c on c.id = l.company_id where l.id = new.listing_id;
  if tg_op = 'INSERT' then
    if not public.is_trusted() then new.user_id := auth.uid(); new.reply := ''; end if;
    perform public.notify(owner, 'business', 'New enquiry on your listing', left(new.message, 120), '/marketplace');
  else
    if new.message is distinct from old.message or new.user_id is distinct from old.user_id or new.listing_id is distinct from old.listing_id then raise exception 'not allowed'; end if;
    if new.reply is distinct from old.reply then perform public.notify(new.user_id, 'business', 'A seller replied to your enquiry', left(new.reply, 120), '/marketplace'); end if;
  end if;
  return new;
end $$;
create trigger enquiries_guard before insert or update on public.enquiries for each row execute function public.guard_enquiry();
alter table public.enquiries enable row level security;
create policy "asker or seller reads" on public.enquiries for select to authenticated using (user_id = auth.uid() or public.owns_company(public.listing_company(listing_id)));
create policy "ask" on public.enquiries for insert to authenticated with check (user_id = auth.uid());
create policy "seller replies" on public.enquiries for update to authenticated using (public.owns_company(public.listing_company(listing_id))) with check (public.owns_company(public.listing_company(listing_id)));

-- Partnerships between companies
create table public.partnerships (
  id          uuid primary key default gen_random_uuid(),
  from_company uuid not null references public.companies(id) on delete cascade,
  to_company   uuid references public.companies(id) on delete cascade,
  title       text not null check (char_length(title) between 3 and 100),
  body        text not null default '' check (char_length(body) <= 1500),
  status      text not null default 'open' check (status in ('open','accepted','declined','closed')),
  created_at  timestamptz not null default now(),
  check (to_company is null or to_company <> from_company)
);
create function public.guard_partnership() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'UPDATE' and not public.is_trusted() then
    if new.from_company is distinct from old.from_company or new.to_company is distinct from old.to_company
       or new.title is distinct from old.title or new.body is distinct from old.body then raise exception 'not allowed'; end if;
    -- the receiver accepts or declines; the sender can only close
    if new.status in ('accepted','declined') and not public.owns_company(old.to_company) then raise exception 'not allowed'; end if;
    if new.status = 'closed' and not public.owns_company(old.from_company) then raise exception 'not allowed'; end if;
  end if;
  if tg_op = 'INSERT' then new.status := 'open'; end if;
  return new;
end $$;
create trigger partnerships_guard before insert or update on public.partnerships for each row execute function public.guard_partnership();
alter table public.partnerships enable row level security;
create policy "open requests are visible, direct ones to both sides" on public.partnerships for select to authenticated
  using (to_company is null or public.owns_company(from_company) or public.owns_company(to_company));
create policy "send from your company" on public.partnerships for insert to authenticated with check (public.owns_company(from_company));
create policy "either side updates" on public.partnerships for update to authenticated
  using (public.owns_company(from_company) or public.owns_company(to_company)) with check (public.owns_company(from_company) or public.owns_company(to_company));

-- -----------------------------------------------------------------------------
-- PART 4. SOCIAL
-- -----------------------------------------------------------------------------
create table public.posts (
  id          uuid primary key default gen_random_uuid(),
  author_id   uuid not null references public.profiles(id) on delete cascade default auth.uid(),
  company_id  uuid references public.companies(id) on delete cascade,
  topic       text not null default 'general' check (topic in ('general','business','finance','opportunity','network')),
  body        text not null check (char_length(body) between 1 and 3000),
  image_paths text[] not null default '{}' check (cardinality(image_paths) <= 4),
  quote_of    uuid references public.posts(id) on delete set null,
  created_at  timestamptz not null default now()
);
create index on public.posts (created_at desc);
create index on public.posts (company_id);
alter table public.posts enable row level security;
create policy "signed-in people read posts" on public.posts for select to authenticated using (true);
create policy "post as yourself or your company" on public.posts for insert to authenticated
  with check (author_id = auth.uid() and (company_id is null or public.owns_company(company_id)));
create policy "delete your post" on public.posts for delete to authenticated using (author_id = auth.uid() or public.is_admin());

create table public.reactions (
  post_id    uuid not null references public.posts(id) on delete cascade,
  user_id    uuid not null references public.profiles(id) on delete cascade default auth.uid(),
  kind       text not null check (kind in ('like','insightful','celebrate','support')),
  created_at timestamptz not null default now(),
  primary key (post_id, user_id)
);
alter table public.reactions enable row level security;
create policy "read reactions" on public.reactions for select to authenticated using (true);
create policy "react" on public.reactions for insert to authenticated with check (user_id = auth.uid());
create policy "change reaction" on public.reactions for update to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy "remove reaction" on public.reactions for delete to authenticated using (user_id = auth.uid());

create table public.comments (
  id         uuid primary key default gen_random_uuid(),
  post_id    uuid not null references public.posts(id) on delete cascade,
  user_id    uuid not null references public.profiles(id) on delete cascade default auth.uid(),
  body       text not null check (char_length(body) between 1 and 1000),
  created_at timestamptz not null default now()
);
create index on public.comments (post_id, created_at);
alter table public.comments enable row level security;
create policy "read comments" on public.comments for select to authenticated using (true);
create policy "comment" on public.comments for insert to authenticated with check (user_id = auth.uid());
create policy "delete your comment" on public.comments for delete to authenticated using (user_id = auth.uid() or public.is_admin());

create table public.bookmarks (
  user_id    uuid not null references public.profiles(id) on delete cascade default auth.uid(),
  post_id    uuid not null references public.posts(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_id, post_id)
);
alter table public.bookmarks enable row level security;
create policy "own bookmarks" on public.bookmarks for all to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());

create table public.hidden_posts (
  user_id uuid not null references public.profiles(id) on delete cascade default auth.uid(),
  post_id uuid not null references public.posts(id) on delete cascade,
  primary key (user_id, post_id)
);
alter table public.hidden_posts enable row level security;
create policy "own hidden posts" on public.hidden_posts for all to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());

create table public.stories (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null references public.profiles(id) on delete cascade default auth.uid(),
  company_id uuid references public.companies(id) on delete cascade,
  caption    text not null default '' check (char_length(caption) <= 200),
  image_path text,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default now() + interval '24 hours'
);
alter table public.stories enable row level security;
create policy "read live stories" on public.stories for select to authenticated using (expires_at > now() or user_id = auth.uid());
create policy "post a story" on public.stories for insert to authenticated
  with check (user_id = auth.uid() and (company_id is null or public.owns_company(company_id)) and expires_at <= now() + interval '25 hours');
create policy "delete your story" on public.stories for delete to authenticated using (user_id = auth.uid());

create table public.reports (
  id          uuid primary key default gen_random_uuid(),
  reporter_id uuid not null references public.profiles(id) on delete cascade default auth.uid(),
  target_type text not null check (target_type in ('post','comment','profile','company','listing')),
  target_id   uuid not null,
  reason      text not null check (char_length(reason) between 3 and 500),
  status      text not null default 'open' check (status in ('open','resolved')),
  created_at  timestamptz not null default now()
);
alter table public.reports enable row level security;
create policy "file a report" on public.reports for insert to authenticated with check (reporter_id = auth.uid());
create policy "reporter and admins read" on public.reports for select to authenticated using (reporter_id = auth.uid() or public.is_admin());
create policy "admins resolve" on public.reports for update to authenticated using (public.is_admin()) with check (public.is_admin());

-- Network: one row per pair of people.
create table public.connections (
  id           uuid primary key default gen_random_uuid(),
  requester_id uuid not null references public.profiles(id) on delete cascade default auth.uid(),
  addressee_id uuid not null references public.profiles(id) on delete cascade,
  status       text not null default 'pending' check (status in ('pending','accepted','declined')),
  created_at   timestamptz not null default now(),
  check (requester_id <> addressee_id)
);
create unique index connections_pair on public.connections ((least(requester_id, addressee_id)), (greatest(requester_id, addressee_id)));
create function public.guard_connection() returns trigger
language plpgsql security definer set search_path = public as $$
declare who text;
begin
  select coalesce(nullif(full_name, ''), 'Someone') into who from public.profiles where id = auth.uid();
  if tg_op = 'INSERT' then
    if not public.is_trusted() then new.requester_id := auth.uid(); new.status := 'pending'; end if;
    perform public.notify(new.addressee_id, 'network', who || ' wants to connect', '', '/network');
  else
    if new.requester_id is distinct from old.requester_id or new.addressee_id is distinct from old.addressee_id then raise exception 'not allowed'; end if;
    if not public.is_trusted() and auth.uid() is distinct from old.addressee_id then raise exception 'not allowed'; end if;
    if new.status = 'accepted' and old.status <> 'accepted' then
      perform public.notify(new.requester_id, 'network', who || ' accepted your request', '', '/network');
    end if;
  end if;
  return new;
end $$;
create trigger connections_guard before insert or update on public.connections for each row execute function public.guard_connection();
alter table public.connections enable row level security;
create policy "both people see it" on public.connections for select to authenticated using (auth.uid() in (requester_id, addressee_id));
create policy "send a request" on public.connections for insert to authenticated with check (requester_id = auth.uid());
create policy "addressee answers" on public.connections for update to authenticated using (addressee_id = auth.uid()) with check (addressee_id = auth.uid());
create policy "either removes" on public.connections for delete to authenticated using (auth.uid() in (requester_id, addressee_id));

create function public.is_connected(a uuid, b uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.connections where status = 'accepted'
    and least(requester_id, addressee_id) = least(a, b) and greatest(requester_id, addressee_id) = greatest(a, b));
$$;

-- Direct messages between connected people.
create table public.messages (
  id           uuid primary key default gen_random_uuid(),
  sender_id    uuid not null references public.profiles(id) on delete cascade default auth.uid(),
  recipient_id uuid not null references public.profiles(id) on delete cascade,
  body         text not null check (char_length(body) between 1 and 2000),
  read_at      timestamptz,
  created_at   timestamptz not null default now(),
  check (sender_id <> recipient_id)
);
create index on public.messages ((least(sender_id, recipient_id)), (greatest(sender_id, recipient_id)), created_at desc);
create function public.guard_message() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'INSERT' then
    if not public.is_trusted() then new.sender_id := auth.uid(); new.read_at := null; end if;
    if not public.is_connected(new.sender_id, new.recipient_id) then raise exception 'not_connected'; end if;
  else
    if new.body is distinct from old.body or new.sender_id is distinct from old.sender_id or new.recipient_id is distinct from old.recipient_id then raise exception 'not allowed'; end if;
  end if;
  return new;
end $$;
create trigger messages_guard before insert or update on public.messages for each row execute function public.guard_message();
alter table public.messages enable row level security;
create policy "both people read" on public.messages for select to authenticated using (auth.uid() in (sender_id, recipient_id));
create policy "send to a connection" on public.messages for insert to authenticated with check (sender_id = auth.uid());
create policy "recipient marks read" on public.messages for update to authenticated using (recipient_id = auth.uid()) with check (recipient_id = auth.uid());
create policy "sender deletes" on public.messages for delete to authenticated using (sender_id = auth.uid());

-- Communities with threaded replies.
create table public.communities (
  id          uuid primary key default gen_random_uuid(),
  created_by  uuid not null references public.profiles(id) on delete cascade default auth.uid(),
  name        text not null unique check (char_length(name) between 3 and 60),
  description text not null default '' check (char_length(description) <= 500),
  created_at  timestamptz not null default now()
);
alter table public.communities enable row level security;
create policy "read communities" on public.communities for select to authenticated using (true);
create policy "create a community" on public.communities for insert to authenticated with check (created_by = auth.uid() and not public.is_guest());
create policy "creator edits" on public.communities for update to authenticated using (created_by = auth.uid()) with check (created_by = auth.uid());
create policy "creator or admin deletes" on public.communities for delete to authenticated using (created_by = auth.uid() or public.is_admin());

create table public.community_members (
  community_id uuid not null references public.communities(id) on delete cascade,
  user_id      uuid not null references public.profiles(id) on delete cascade default auth.uid(),
  joined_at    timestamptz not null default now(),
  primary key (community_id, user_id)
);
alter table public.community_members enable row level security;
create policy "read members" on public.community_members for select to authenticated using (true);
create policy "join" on public.community_members for insert to authenticated with check (user_id = auth.uid());
create policy "leave" on public.community_members for delete to authenticated using (user_id = auth.uid());

create function public.is_member(p uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.community_members where community_id = p and user_id = auth.uid());
$$;

create table public.threads (
  id           uuid primary key default gen_random_uuid(),
  community_id uuid not null references public.communities(id) on delete cascade,
  author_id    uuid not null references public.profiles(id) on delete cascade default auth.uid(),
  parent_id    uuid references public.threads(id) on delete cascade,
  title        text not null default '' check (char_length(title) <= 140),
  body         text not null check (char_length(body) between 1 and 3000),
  created_at   timestamptz not null default now()
);
create index on public.threads (community_id, created_at desc);
alter table public.threads enable row level security;
create policy "read discussions" on public.threads for select to authenticated using (true);
create policy "members post" on public.threads for insert to authenticated with check (author_id = auth.uid() and public.is_member(community_id));
create policy "authors delete" on public.threads for delete to authenticated
  using (author_id = auth.uid() or public.is_admin() or exists (select 1 from public.communities c where c.id = community_id and c.created_by = auth.uid()));  -- the community's owner moderates

-- Events
create table public.events (
  id          uuid primary key default gen_random_uuid(),
  created_by  uuid not null references public.profiles(id) on delete cascade default auth.uid(),
  title       text not null check (char_length(title) between 3 and 120),
  description text not null default '' check (char_length(description) <= 2000),
  starts_at   timestamptz not null,
  venue       text not null default '' check (char_length(venue) <= 120),
  online      boolean not null default false,
  capacity    int check (capacity between 1 and 100000),
  price_rupees int not null default 0 check (price_rupees between 0 and 100000),  -- 0 = free; tickets are bought with demo wallet money
  kind        text not null default 'event' check (kind in ('event','meetup')),  -- 'meetup' = DEDRO Special, admins only
  cover_path  text check (cover_path is null or char_length(cover_path) between 10 and 300),
  recap       text not null default '' check (char_length(recap) <= 2000),     -- highlights after the event
  recording_url text not null default '' check (recording_url = '' or (recording_url ~ '^https://[^\s]{3,}$' and char_length(recording_url) <= 300)),
  created_at  timestamptz not null default now()
);
create index on public.events (starts_at);
create function public.guard_event() returns trigger
language plpgsql set search_path = public as $$
begin
  -- Only DEDRO admins can create or mark a DEDRO Special founder meetup, so nobody can impersonate one.
  if not public.is_trusted() and (new.kind = 'meetup') and (tg_op = 'INSERT' or old.kind <> 'meetup') then raise exception 'only DEDRO can create founder meetups'; end if;
  if not public.is_trusted() and tg_op = 'UPDATE' and old.kind = 'meetup' and new.kind <> 'meetup' then raise exception 'not allowed'; end if;
  if new.price_rupees > 0 and not exists (select 1 from public.wallets where user_id = new.created_by) then raise exception 'no_wallet'; end if;
  if new.cover_path is not null and (tg_op = 'INSERT' or new.cover_path is distinct from old.cover_path)
     and left(new.cover_path, 37) <> auth.uid()::text || '/' and not public.is_trusted() then raise exception 'photo must be in your own folder'; end if;
  return new;
end $$;
create trigger events_guard before insert or update on public.events for each row execute function public.guard_event();
alter table public.events enable row level security;
create policy "read events" on public.events for select to authenticated using (true);
create policy "host an event" on public.events for insert to authenticated with check (created_by = auth.uid() and not public.is_guest());
create policy "host edits" on public.events for update to authenticated using (created_by = auth.uid() or (kind = 'meetup' and public.is_admin())) with check (created_by = auth.uid() or (kind = 'meetup' and public.is_admin()));
create policy "host or admin deletes" on public.events for delete to authenticated using (created_by = auth.uid() or public.is_admin());

create table public.registrations (
  event_id   uuid not null references public.events(id) on delete cascade,
  user_id    uuid not null references public.profiles(id) on delete cascade default auth.uid(),
  remind     boolean not null default true,
  paid_paise bigint not null default 0 check (paid_paise >= 0),   -- demo money paid for the ticket (set only by book_event)
  ticket_code text,                                                 -- issued once, with the booking
  created_at timestamptz not null default now(),
  primary key (event_id, user_id)
);
create function public.guard_registration() returns trigger
language plpgsql security definer set search_path = public as $$
declare cap int; taken int; t timestamptz;
begin
  if tg_op = 'UPDATE' then
    -- only the reminder switch can change; the ticket and what was paid are fixed
    new.event_id := old.event_id; new.user_id := old.user_id; new.paid_paise := old.paid_paise; new.ticket_code := old.ticket_code; new.created_at := old.created_at;
    return new;
  end if;
  if current_setting('dedro.booking', true) is distinct from 'on' then raise exception 'use_book_event'; end if;
  select capacity, starts_at into cap, t from public.events where id = new.event_id for update;
  if t < now() then raise exception 'event_over'; end if;
  if cap is not null then
    select count(*) into taken from public.registrations where event_id = new.event_id;
    if taken >= cap then raise exception 'event_full'; end if;
  end if;
  return new;
end $$;
create trigger registrations_guard before insert or update on public.registrations for each row execute function public.guard_registration();
alter table public.registrations enable row level security;
create policy "own registrations" on public.registrations for select to authenticated using (user_id = auth.uid());
-- No insert policy: places are booked only through book_event(), which takes the money and issues the ticket.
create policy "change reminder" on public.registrations for update to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy "cancel" on public.registrations for delete to authenticated using (user_id = auth.uid());
create policy "paid tickets are not cancelled here" on public.registrations as restrictive for delete to authenticated using (paid_paise = 0);

create function public.event_seats(p uuid) returns bigint
language sql stable security definer set search_path = public as $$ select count(*) from public.registrations where event_id = p $$;
revoke all on function public.event_seats(uuid) from public, anon;
grant execute on function public.event_seats(uuid) to authenticated;

-- -----------------------------------------------------------------------------
-- PART 5. FINANCE (all money here is simulated)
-- -----------------------------------------------------------------------------
create table public.wallets (
  user_id       uuid primary key references public.profiles(id) on delete cascade,
  balance_paise bigint not null default 0 check (balance_paise between 0 and 250000000),
  holder_name   text not null check (char_length(holder_name) between 2 and 80),
  frozen        boolean not null default false,
  created_at    timestamptz not null default now()
);
create table public.wallet_entries (
  id            bigint generated always as identity primary key,
  user_id       uuid not null references public.profiles(id) on delete cascade,
  kind          text not null check (kind in ('add','send','receive','withdraw','ticket','ticket_sale','refund','reversal','pledge','pledge_in','pay','earn')),
  amount_paise  bigint not null,
  balance_after bigint not null,
  counterparty  text not null default '',
  note          text not null default '' check (char_length(note) <= 140),
  created_at    timestamptz not null default now()
);
create index on public.wallet_entries (user_id, created_at desc);
alter table public.wallets enable row level security;
alter table public.wallet_entries enable row level security;
create policy "read own wallet" on public.wallets for select to authenticated using (user_id = auth.uid());
create policy "read own wallet entries" on public.wallet_entries for select to authenticated using (user_id = auth.uid());
-- No insert/update/delete policies: only the functions below change money.

-- Limits (rupees). The same rules a real prepaid wallet would have; the money is pretend.
create function public.wallet_limits() returns jsonb language sql immutable as $$
  select jsonb_build_object('add_once', 100000, 'add_month', 500000, 'send_day', 200000, 'balance_max', 2500000, 'withdraw_once', 200000);
$$;

create function public.wallet_open(p_name text) returns text
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null or public.is_guest() then return 'sign_in_required'; end if;
  if char_length(btrim(coalesce(p_name, ''))) < 2 then return 'bad_name'; end if;
  insert into public.wallets (user_id, holder_name) values (auth.uid(), left(btrim(p_name), 80)) on conflict (user_id) do nothing;
  return 'ok';
end $$;

create function public.wallet_add(p_rupees bigint) returns text
language plpgsql security definer set search_path = public as $$
declare w public.wallets; l jsonb := public.wallet_limits(); month_total bigint;
begin
  if auth.uid() is null or public.is_guest() then return 'sign_in_required'; end if;
  if p_rupees is null or p_rupees < 1 or p_rupees > (l->>'add_once')::bigint then return 'bad_amount'; end if;
  select * into w from public.wallets where user_id = auth.uid() for update;
  if not found then return 'no_wallet'; end if;
  if w.frozen then return 'frozen'; end if;
  select coalesce(sum(amount_paise), 0) into month_total from public.wallet_entries
    where user_id = auth.uid() and kind = 'add' and created_at >= date_trunc('month', now());
  if month_total + p_rupees * 100 > (l->>'add_month')::bigint * 100 then return 'month_limit'; end if;
  if w.balance_paise + p_rupees * 100 > (l->>'balance_max')::bigint * 100 then return 'balance_limit'; end if;
  update public.wallets set balance_paise = balance_paise + p_rupees * 100 where user_id = auth.uid();
  insert into public.wallet_entries (user_id, kind, amount_paise, balance_after, counterparty)
    values (auth.uid(), 'add', p_rupees * 100, w.balance_paise + p_rupees * 100, 'Demo bank');
  return 'ok';
end $$;

create function public.wallet_withdraw(p_rupees bigint) returns text
language plpgsql security definer set search_path = public as $$
declare w public.wallets; l jsonb := public.wallet_limits();
begin
  if auth.uid() is null or public.is_guest() then return 'sign_in_required'; end if;
  if p_rupees is null or p_rupees < 1 or p_rupees > (l->>'withdraw_once')::bigint then return 'bad_amount'; end if;
  select * into w from public.wallets where user_id = auth.uid() for update;
  if not found then return 'no_wallet'; end if;
  if w.frozen then return 'frozen'; end if;
  if w.balance_paise < p_rupees * 100 then return 'not_enough'; end if;
  update public.wallets set balance_paise = balance_paise - p_rupees * 100 where user_id = auth.uid();
  insert into public.wallet_entries (user_id, kind, amount_paise, balance_after, counterparty)
    values (auth.uid(), 'withdraw', -p_rupees * 100, w.balance_paise - p_rupees * 100, 'Your bank (demo)');
  return 'ok';
end $$;

create function public.wallet_send(p_username text, p_rupees bigint, p_note text default '') returns text
language plpgsql security definer set search_path = public as $$
declare me public.wallets; them public.wallets; to_id uuid; l jsonb := public.wallet_limits(); day_total bigint;
        my_name text; their_name text; first uuid; second uuid;
begin
  if auth.uid() is null or public.is_guest() then return 'sign_in_required'; end if;
  if p_rupees is null or p_rupees < 1 then return 'bad_amount'; end if;
  select id, coalesce(nullif(full_name, ''), username) into to_id, their_name from public.profiles where username = lower(btrim(p_username));
  if to_id is null then return 'user_not_found'; end if;
  if to_id = auth.uid() then return 'not_yourself'; end if;
  -- lock both wallets in a fixed order so two people sending to each other never deadlock
  first := least(auth.uid(), to_id); second := greatest(auth.uid(), to_id);
  perform 1 from public.wallets where user_id = first for update;
  perform 1 from public.wallets where user_id = second for update;
  select * into me from public.wallets where user_id = auth.uid();
  select * into them from public.wallets where user_id = to_id;
  if me.user_id is null then return 'no_wallet'; end if;
  if them.user_id is null then return 'receiver_no_wallet'; end if;
  if me.frozen or them.frozen then return 'frozen'; end if;
  if me.balance_paise < p_rupees * 100 then return 'not_enough'; end if;
  select coalesce(-sum(amount_paise), 0) into day_total from public.wallet_entries
    where user_id = auth.uid() and kind = 'send' and created_at >= date_trunc('day', now());
  if day_total + p_rupees * 100 > (l->>'send_day')::bigint * 100 then return 'day_limit'; end if;
  if them.balance_paise + p_rupees * 100 > (l->>'balance_max')::bigint * 100 then return 'receiver_full'; end if;
  select coalesce(nullif(full_name, ''), username, 'Someone') into my_name from public.profiles where id = auth.uid();
  update public.wallets set balance_paise = balance_paise - p_rupees * 100 where user_id = auth.uid();
  update public.wallets set balance_paise = balance_paise + p_rupees * 100 where user_id = to_id;
  insert into public.wallet_entries (user_id, kind, amount_paise, balance_after, counterparty, note)
    values (auth.uid(), 'send', -p_rupees * 100, me.balance_paise - p_rupees * 100, their_name, left(coalesce(p_note, ''), 140)),
           (to_id, 'receive', p_rupees * 100, them.balance_paise + p_rupees * 100, my_name, left(coalesce(p_note, ''), 140));
  perform public.notify(to_id, 'finance', my_name || ' sent you ₹' || p_rupees || ' (demo money)', coalesce(p_note, ''), '/portfolio?view=wallet');
  return 'ok';
end $$;

-- Totals for the wallet screen and limit bars.
create function public.wallet_status() returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare w public.wallets; added bigint; sent bigint;
begin
  if auth.uid() is null then return null; end if;
  select * into w from public.wallets where user_id = auth.uid();
  if not found then return jsonb_build_object('open', false, 'limits', public.wallet_limits()); end if;
  select coalesce(sum(amount_paise), 0) into added from public.wallet_entries where user_id = auth.uid() and kind = 'add' and created_at >= date_trunc('month', now());
  select coalesce(-sum(amount_paise), 0) into sent from public.wallet_entries where user_id = auth.uid() and kind = 'send' and created_at >= date_trunc('day', now());
  return jsonb_build_object('open', true, 'balance', w.balance_paise, 'holder', w.holder_name, 'frozen', w.frozen,
    'added_month', added, 'sent_today', sent, 'limits', public.wallet_limits());
end $$;

do $$ declare f text; begin
  foreach f in array array['wallet_open(text)','wallet_add(bigint)','wallet_withdraw(bigint)','wallet_send(text,bigint,text)','wallet_status()'] loop
    execute format('revoke all on function public.%s from public, anon', f);
    execute format('grant execute on function public.%s to authenticated', f);
  end loop;
end $$;

-- -----------------------------------------------------------------------------
-- PART 5b. DEMO-MONEY PAYMENTS: event tickets, funding pledges, Work & Earn pay
-- All of it moves only demo wallet money, and only through the functions below.
-- wallet_move / wallet_hold / wallet_credit are internal: nobody can call them directly.
-- -----------------------------------------------------------------------------
-- Move money from one wallet to another. Both wallets are locked in a fixed order.
create function public.wallet_move(p_from uuid, p_to uuid, p_paise bigint, p_from_kind text, p_to_kind text, p_note text) returns text
language plpgsql security definer set search_path = public as $$
declare a public.wallets; b public.wallets; first uuid; second uuid; l jsonb := public.wallet_limits();
begin
  if p_paise is null or p_paise < 100 or p_from is null or p_to is null or p_from = p_to then return 'bad_amount'; end if;
  first := least(p_from, p_to); second := greatest(p_from, p_to);
  perform 1 from public.wallets where user_id = first for update;
  perform 1 from public.wallets where user_id = second for update;
  select * into a from public.wallets where user_id = p_from;
  select * into b from public.wallets where user_id = p_to;
  if a.user_id is null then return 'no_wallet'; end if;
  if b.user_id is null then return 'receiver_no_wallet'; end if;
  if a.frozen or b.frozen then return 'frozen'; end if;
  if a.balance_paise < p_paise then return 'not_enough'; end if;
  if b.balance_paise + p_paise > (l->>'balance_max')::bigint * 100 then return 'receiver_full'; end if;
  update public.wallets set balance_paise = balance_paise - p_paise where user_id = p_from;
  update public.wallets set balance_paise = balance_paise + p_paise where user_id = p_to;
  insert into public.wallet_entries (user_id, kind, amount_paise, balance_after, counterparty, note)
    values (p_from, p_from_kind, -p_paise, a.balance_paise - p_paise, b.holder_name, left(coalesce(p_note, ''), 140)),
           (p_to,   p_to_kind,   p_paise,  b.balance_paise + p_paise, a.holder_name, left(coalesce(p_note, ''), 140));
  return 'ok';
end $$;

-- Take money out of a wallet and hold it (the round's escrow lives on the pledge row).
create function public.wallet_hold(p_user uuid, p_paise bigint, p_kind text, p_who text, p_note text) returns text
language plpgsql security definer set search_path = public as $$
declare w public.wallets;
begin
  if p_paise is null or p_paise < 100 then return 'bad_amount'; end if;
  select * into w from public.wallets where user_id = p_user for update;
  if not found then return 'no_wallet'; end if;
  if w.frozen then return 'frozen'; end if;
  if w.balance_paise < p_paise then return 'not_enough'; end if;
  update public.wallets set balance_paise = balance_paise - p_paise where user_id = p_user;
  insert into public.wallet_entries (user_id, kind, amount_paise, balance_after, counterparty, note)
    values (p_user, p_kind, -p_paise, w.balance_paise - p_paise, left(p_who, 80), left(coalesce(p_note, ''), 140));
  return 'ok';
end $$;

-- Put money into a wallet (paying out held money). Errors roll the whole action back.
create function public.wallet_credit(p_user uuid, p_paise bigint, p_kind text, p_who text, p_note text) returns void
language plpgsql security definer set search_path = public as $$
declare w public.wallets; l jsonb := public.wallet_limits();
begin
  select * into w from public.wallets where user_id = p_user for update;
  if not found then raise exception 'receiver_no_wallet'; end if;
  if w.frozen then raise exception 'frozen'; end if;
  if w.balance_paise + p_paise > (l->>'balance_max')::bigint * 100 then raise exception 'receiver_full'; end if;
  update public.wallets set balance_paise = balance_paise + p_paise where user_id = p_user;
  insert into public.wallet_entries (user_id, kind, amount_paise, balance_after, counterparty, note)
    values (p_user, p_kind, p_paise, w.balance_paise + p_paise, left(p_who, 80), left(coalesce(p_note, ''), 140));
end $$;
revoke all on function public.wallet_move(uuid, uuid, bigint, text, text, text), public.wallet_hold(uuid, bigint, text, text, text),
  public.wallet_credit(uuid, bigint, text, text, text) from public, anon, authenticated;

-- ---- Event tickets ----
create function public.book_event(p_event uuid) returns text
language plpgsql security definer set search_path = public as $$
declare e public.events; taken int; paise bigint; r text; code text;
begin
  if auth.uid() is null or public.is_guest() then return 'sign_in_required'; end if;
  select * into e from public.events where id = p_event for update;       -- one booking at a time per event
  if not found then return 'not_found'; end if;
  if e.starts_at < now() then return 'event_over'; end if;
  if exists (select 1 from public.registrations where event_id = p_event and user_id = auth.uid()) then return 'already_booked'; end if;
  if e.capacity is not null then
    select count(*) into taken from public.registrations where event_id = p_event;
    if taken >= e.capacity then return 'event_full'; end if;
  end if;
  paise := e.price_rupees::bigint * 100;
  if paise > 0 then
    if e.created_by = auth.uid() then return 'own_event'; end if;
    r := public.wallet_move(auth.uid(), e.created_by, paise, 'ticket', 'ticket_sale', e.title);
    if r <> 'ok' then return r; end if;
  end if;
  code := upper(substr(md5(gen_random_uuid()::text), 1, 8));
  perform set_config('dedro.booking', 'on', true);
  insert into public.registrations (event_id, user_id, paid_paise, ticket_code) values (p_event, auth.uid(), paise, code);
  perform set_config('dedro.booking', 'off', true);
  if paise > 0 then perform public.notify(e.created_by, 'finance', 'Ticket sold: ' || e.title, '₹' || e.price_rupees || ' (demo money) added to your wallet', '/event/' || p_event); end if;
  return 'ok';
end $$;

-- If a host deletes a future event, every ticket is refunded first. If the host cannot refund, the delete is refused.
create function public.refund_event_tickets() returns trigger
language plpgsql security definer set search_path = public as $$
declare r record; res text;
begin
  if old.starts_at > now() then
    for r in select user_id, paid_paise from public.registrations where event_id = old.id and paid_paise > 0 loop
      res := public.wallet_move(old.created_by, r.user_id, r.paid_paise, 'reversal', 'refund', 'Event cancelled: ' || old.title);
      if res <> 'ok' then raise exception 'cannot_refund_tickets'; end if;
    end loop;
  end if;
  return old;
end $$;
create trigger events_refund before delete on public.events for each row execute function public.refund_event_tickets();

-- ---- Funding rounds: pledges are held until the owner closes the round ----
create function public.pledge_campaign(p_campaign uuid, p_rupees bigint, p_note text default '') returns text
language plpgsql security definer set search_path = public as $$
declare c public.campaigns; owner uuid; cname text; raised bigint; r text;
begin
  if auth.uid() is null or public.is_guest() then return 'sign_in_required'; end if;
  select * into c from public.campaigns where id = p_campaign for update;
  if not found then return 'not_found'; end if;
  select co.owner_id, co.name into owner, cname from public.companies co where co.id = c.company_id and co.status = 'approved';
  if owner is null then return 'not_found'; end if;
  if owner = auth.uid() then return 'own_campaign'; end if;
  if c.status <> 'open' or c.closes_on < current_date then return 'round_closed'; end if;
  if p_rupees is null or p_rupees < c.min_ticket or p_rupees > 100000000 then return 'bad_amount'; end if;
  if exists (select 1 from public.campaign_interests where campaign_id = p_campaign and user_id = auth.uid()) then return 'already_pledged'; end if;
  select coalesce(sum(amount_rupees), 0) into raised from public.campaign_interests where campaign_id = p_campaign and settled = 'held';
  if raised >= c.target_rupees then return 'round_full'; end if;
  r := public.wallet_hold(auth.uid(), p_rupees * 100, 'pledge', cname, 'Held for the round: ' || c.title);
  if r <> 'ok' then return r; end if;
  insert into public.campaign_interests (campaign_id, user_id, amount_rupees, paid_paise, note)
    values (p_campaign, auth.uid(), p_rupees, p_rupees * 100, left(coalesce(p_note, ''), 600));
  perform public.notify(owner, 'business', 'New pledge for ' || c.title, '₹' || p_rupees || ' (demo money) is held until you close the round', '/campaign/' || p_campaign);
  return 'ok';
end $$;

create function public.withdraw_pledge(p_campaign uuid) returns text
language plpgsql security definer set search_path = public as $$
declare c public.campaigns; p public.campaign_interests;
begin
  if auth.uid() is null or public.is_guest() then return 'sign_in_required'; end if;
  select * into c from public.campaigns where id = p_campaign for update;
  select * into p from public.campaign_interests where campaign_id = p_campaign and user_id = auth.uid() for update;
  if p.user_id is null then return 'not_found'; end if;
  if p.settled <> 'held' or c.status <> 'open' then return 'round_closed'; end if;
  perform public.wallet_credit(auth.uid(), p.paid_paise, 'refund', 'Pledge withdrawn', c.title);
  delete from public.campaign_interests where campaign_id = p_campaign and user_id = auth.uid();
  return 'ok';
end $$;

-- Close a round. Target reached: the held money goes to the company owner. Not reached: everyone is refunded.
create function public.close_campaign(p_campaign uuid) returns text
language plpgsql security definer set search_path = public as $$
declare c public.campaigns; owner uuid; cname text; total bigint; p record; reached boolean;
begin
  if auth.uid() is null or public.is_guest() then return 'sign_in_required'; end if;
  select * into c from public.campaigns where id = p_campaign for update;
  if not found then return 'not_found'; end if;
  select co.owner_id, co.name into owner, cname from public.companies co where co.id = c.company_id;
  if owner is distinct from auth.uid() and not public.is_admin() then return 'not allowed'; end if;
  if c.status <> 'open' then return 'round_closed'; end if;
  select coalesce(sum(paid_paise), 0) into total from public.campaign_interests where campaign_id = p_campaign and settled = 'held';
  reached := total >= c.target_rupees * 100;
  perform set_config('dedro.pledge', 'on', true);
  for p in select * from public.campaign_interests where campaign_id = p_campaign and settled = 'held' order by created_at loop
    if reached then
      perform public.wallet_credit(owner, p.paid_paise, 'pledge_in', 'Investor', c.title);
      update public.campaign_interests set settled = 'released' where campaign_id = p_campaign and user_id = p.user_id;
    else
      perform public.wallet_credit(p.user_id, p.paid_paise, 'refund', cname, 'Round closed below target: ' || c.title);
      update public.campaign_interests set settled = 'refunded' where campaign_id = p_campaign and user_id = p.user_id;
    end if;
  end loop;
  update public.campaigns set status = 'closed' where id = p_campaign;
  perform set_config('dedro.pledge', 'off', true);
  return case when reached then 'ok' else 'ok_refunded' end;
end $$;

-- Owners cannot flip a round's status or its numbers around held money; deleting a round refunds what is held.
create function public.guard_campaign() returns trigger
language plpgsql security definer set search_path = public as $$
declare p record;
begin
  if tg_op = 'DELETE' then
    for p in select user_id, paid_paise from public.campaign_interests where campaign_id = old.id and settled = 'held' loop
      perform public.wallet_credit(p.user_id, p.paid_paise, 'refund', 'Round removed', old.title);
    end loop;
    return old;
  end if;
  if new.status is distinct from old.status and current_setting('dedro.pledge', true) is distinct from 'on' then raise exception 'use_close_campaign'; end if;
  if (new.target_rupees is distinct from old.target_rupees or new.min_ticket is distinct from old.min_ticket)
     and exists (select 1 from public.campaign_interests where campaign_id = old.id and settled = 'held') then raise exception 'round_has_pledges'; end if;
  return new;
end $$;
create trigger campaigns_guard before update or delete on public.campaigns for each row execute function public.guard_campaign();

-- ---- Work & Earn: a hiring company pays a person it has hired ----
create table public.work_payments (
  id             bigint generated always as identity primary key,
  application_id uuid not null references public.applications(id) on delete cascade,
  payer_id       uuid not null references public.profiles(id) on delete cascade,
  payee_id       uuid not null references public.profiles(id) on delete cascade,
  amount_paise   bigint not null check (amount_paise between 10000 and 10000000),
  note           text not null default '' check (char_length(note) <= 140),
  created_at     timestamptz not null default now()
);
create index on public.work_payments (application_id);
alter table public.work_payments enable row level security;
create policy "payer or payee reads" on public.work_payments for select to authenticated using (payer_id = auth.uid() or payee_id = auth.uid());
-- No write policies: rows are created only by pay_applicant().

create function public.pay_applicant(p_application uuid, p_rupees bigint, p_note text default '') returns text
language plpgsql security definer set search_path = public as $$
declare a public.applications; j public.jobs; paid bigint; r text; cname text;
begin
  if auth.uid() is null or public.is_guest() then return 'sign_in_required'; end if;
  select * into a from public.applications where id = p_application for update;
  if not found then return 'not_found'; end if;
  select * into j from public.jobs where id = a.job_id;
  if not public.owns_company(j.company_id) then return 'not allowed'; end if;
  if a.status <> 'hired' then return 'not_hired'; end if;
  if a.applicant_id = auth.uid() then return 'not_yourself'; end if;
  if p_rupees is null or p_rupees < 100 or p_rupees > 100000 then return 'bad_amount'; end if;
  select coalesce(sum(amount_paise), 0) into paid from public.work_payments where application_id = p_application;
  if paid + p_rupees * 100 > 50000000 then return 'pay_limit'; end if;
  r := public.wallet_move(auth.uid(), a.applicant_id, p_rupees * 100, 'pay', 'earn', coalesce(nullif(btrim(p_note), ''), j.title));
  if r <> 'ok' then return r; end if;
  insert into public.work_payments (application_id, payer_id, payee_id, amount_paise, note)
    values (p_application, auth.uid(), a.applicant_id, p_rupees * 100, left(coalesce(p_note, ''), 140));
  select name into cname from public.companies where id = j.company_id;
  perform public.notify(a.applicant_id, 'careers', 'You were paid ₹' || p_rupees || ' (demo money)', coalesce(cname, '') || ' · ' || j.title, '/portfolio?view=wallet');
  return 'ok';
end $$;

-- ---- Admin tools: wallets, freeze, storage ----
create table public.admin_log (
  id         bigint generated always as identity primary key,
  admin_id   uuid references public.profiles(id) on delete set null,
  action     text not null check (char_length(action) between 2 and 40),
  target     text not null default '' check (char_length(target) <= 80),
  detail     text not null default '' check (char_length(detail) <= 300),
  created_at timestamptz not null default now()
);
alter table public.admin_log enable row level security;
create policy "admins read the log" on public.admin_log for select to authenticated using (public.is_admin());

create function public.admin_wallets() returns table (user_id uuid, holder_name text, username text, balance_paise bigint, frozen boolean, created_at timestamptz)
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'not allowed'; end if;
  return query select w.user_id, w.holder_name, p.username, w.balance_paise, w.frozen, w.created_at
    from public.wallets w join public.profiles p on p.id = w.user_id order by w.frozen desc, w.balance_paise desc limit 200;
end $$;

create function public.admin_wallet_entries(p_user uuid) returns setof public.wallet_entries
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'not allowed'; end if;
  return query select * from public.wallet_entries where user_id = p_user order by created_at desc limit 100;
end $$;

create function public.admin_set_frozen(p_user uuid, p_frozen boolean, p_reason text default '') returns text
language plpgsql security definer set search_path = public as $$
begin
  if not public.is_admin() then return 'not allowed'; end if;
  update public.wallets set frozen = p_frozen where user_id = p_user;
  if not found then return 'no_wallet'; end if;
  insert into public.admin_log (admin_id, action, target, detail) values (auth.uid(), case when p_frozen then 'freeze_wallet' else 'unfreeze_wallet' end, p_user::text, left(coalesce(p_reason, ''), 300));
  perform public.notify(p_user, 'account', case when p_frozen then 'Your wallet was frozen' else 'Your wallet is active again' end, coalesce(nullif(btrim(p_reason), ''), 'Contact support if you have questions.'), '/support');
  return 'ok';
end $$;

-- Admin: set a stuck DEMO wallet back to zero. Needs a written reason, cannot be used on your own wallet, is logged and the person is told.
-- The removed demo money is recorded as a "reversal" line in their activity. Money held in funding pledges is not touched (it settles as normal).
create function public.admin_reset_wallet(p_user uuid, p_reason text) returns text
language plpgsql security definer set search_path = public as $$
declare w public.wallets;
begin
  if not public.is_admin() then return 'not allowed'; end if;
  if p_user = auth.uid() then return 'own_wallet'; end if;
  if char_length(btrim(coalesce(p_reason, ''))) < 3 then return 'reason_required'; end if;
  select * into w from public.wallets where user_id = p_user for update;
  if not found then return 'no_wallet'; end if;
  if w.balance_paise > 0 then
    update public.wallets set balance_paise = 0 where user_id = p_user;
    insert into public.wallet_entries (user_id, kind, amount_paise, balance_after, counterparty, note)
      values (p_user, 'reversal', -w.balance_paise, 0, 'DEDRO admin', left(btrim(p_reason), 140));
  end if;
  insert into public.admin_log (admin_id, action, target, detail) values (auth.uid(), 'reset_wallet', p_user::text, left(btrim(p_reason), 240) || ' (was ' || w.balance_paise || ' paise)');
  perform public.notify(p_user, 'account', 'Your demo wallet was reset', left(btrim(p_reason), 200), '/support');
  return 'ok';
end $$;

-- Database and file storage used, against the free-plan limits (500 MB database, 1 GB files).
create function public.admin_usage() returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'not allowed'; end if;
  return jsonb_build_object('db_bytes', pg_database_size(current_database()),
    'storage_bytes', coalesce((select sum((metadata->>'size')::bigint) from storage.objects), 0),
    'db_limit', 524288000, 'storage_limit', 1073741824,
    'members', (select count(*) from public.profiles));
end $$;

do $$ declare f text; begin
  foreach f in array array['book_event(uuid)','pledge_campaign(uuid,bigint,text)','withdraw_pledge(uuid)','close_campaign(uuid)','pay_applicant(uuid,bigint,text)',
      'admin_wallets()','admin_wallet_entries(uuid)','admin_set_frozen(uuid,boolean,text)','admin_reset_wallet(uuid,text)','admin_usage()'] loop
    execute format('revoke all on function public.%s from public, anon', f);
    execute format('grant execute on function public.%s to authenticated', f);
  end loop;
end $$;

-- Investments people made directly with companies (a record, not a trade).
create table public.investments (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null references public.profiles(id) on delete cascade default auth.uid(),
  name        text not null check (char_length(name) between 2 and 80),
  company_id  uuid references public.companies(id) on delete set null,
  category    text not null default 'Private company' check (category in ('Private company','Equity','Mutual fund','Bonds','Commodity','Other')),
  stage       text not null default '' check (char_length(stage) <= 30),
  sector      text not null default '' check (char_length(sector) <= 40),
  amount      numeric(16,2) not null check (amount > 0 and amount <= 1e12),
  invested_on date not null check (invested_on <= current_date + 1),
  risk        text not null default 'medium' check (risk in ('low','medium','high')),
  notes       text not null default '' check (char_length(notes) <= 1000),
  created_at  timestamptz not null default now()
);
create table public.valuations (
  id            uuid primary key default gen_random_uuid(),
  investment_id uuid not null references public.investments(id) on delete cascade,
  valued_on     date not null,
  value         numeric(16,2) not null check (value >= 0 and value <= 1e13),
  unique (investment_id, valued_on)
);
create function public.owns_investment(p uuid) returns boolean
language sql stable security definer set search_path = public as $$ select exists (select 1 from public.investments where id = p and user_id = auth.uid()) $$;
alter table public.investments enable row level security;
alter table public.valuations enable row level security;
create policy "own investments" on public.investments for all to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy "own valuations" on public.valuations for all to authenticated using (public.owns_investment(investment_id)) with check (public.owns_investment(investment_id));

create table public.watchlist (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null references public.profiles(id) on delete cascade default auth.uid(),
  list_name   text not null default 'My list' check (char_length(list_name) between 1 and 30),
  symbol      text not null check (symbol ~ '^[A-Z0-9]{2,12}$'),
  alert_above numeric(14,2) check (alert_above > 0),
  alert_below numeric(14,2) check (alert_below > 0),
  created_at  timestamptz not null default now(),
  unique (user_id, list_name, symbol)
);
alter table public.watchlist enable row level security;
create policy "own watchlist" on public.watchlist for all to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());

create table public.goals (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null references public.profiles(id) on delete cascade default auth.uid(),
  title      text not null check (char_length(title) between 2 and 60),
  kind       text not null default 'savings' check (kind in ('savings','investment','portfolio')),
  target     numeric(16,2) not null check (target > 0 and target <= 1e12),
  saved      numeric(16,2) not null default 0 check (saved >= 0 and saved <= 1e12),
  due_on     date,
  created_at timestamptz not null default now()
);
alter table public.goals enable row level security;
create policy "own goals" on public.goals for all to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());

-- -----------------------------------------------------------------------------
-- PART 6. LEARNING, MEMBERSHIP, SUPPORT, AI
-- -----------------------------------------------------------------------------
create table public.courses (
  id       text primary key check (id ~ '^[a-z0-9-]{3,40}$'),
  title    text not null,
  level    text not null check (level in ('Beginner','Intermediate','Advanced')),
  lessons  int not null check (lessons between 1 and 100),
  minutes  int not null check (minutes between 1 and 1000),
  summary  text not null,
  outline  text[] not null default '{}'
);
alter table public.courses enable row level security;
create policy "read courses" on public.courses for select to authenticated using (true);

create table public.course_progress (
  user_id      uuid not null references public.profiles(id) on delete cascade default auth.uid(),
  course_id    text not null references public.courses(id) on delete cascade,
  done_lessons int not null default 0 check (done_lessons >= 0),
  saved        boolean not null default false,
  completed_at timestamptz,
  updated_at   timestamptz not null default now(),
  primary key (user_id, course_id)
);
create function public.guard_progress() returns trigger
language plpgsql security definer set search_path = public as $$
declare total int;
begin
  select lessons into total from public.courses where id = new.course_id;
  if new.done_lessons > total then new.done_lessons := total; end if;
  new.completed_at := case when new.done_lessons = total then coalesce(new.completed_at, now()) else null end;
  new.updated_at := now();
  return new;
end $$;
create trigger progress_guard before insert or update on public.course_progress for each row execute function public.guard_progress();
alter table public.course_progress enable row level security;
create policy "own progress" on public.course_progress for all to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());

insert into public.courses (id, title, level, lessons, minutes, summary, outline) values
 ('startup-finance', 'Startup finance basics', 'Beginner', 6, 45, 'Revenue, costs, burn and runway in plain words.', array['What a startup earns','Costs and margins','Burn rate','Runway','Unit economics','Putting it together']),
 ('balance-sheet', 'Reading a balance sheet', 'Beginner', 5, 35, 'Assets, liabilities and equity, with an Indian example.', array['The three parts','Assets','Liabilities','Equity','Spotting red flags']),
 ('valuation', 'Valuation in plain words', 'Intermediate', 6, 55, 'How startups are priced, and why it changes.', array['Pre and post money','Comparables','Discounted cash flow','Dilution','Cap tables','Term sheets']),
 ('pitching', 'Pitching to investors', 'Intermediate', 5, 40, 'Build a ten-slide pitch that answers investor questions.', array['The story','Problem and solution','Market','Traction','The ask']),
 ('first-job', 'Your first job offer', 'Beginner', 4, 25, 'Read an offer letter, CTC and ESOPs.', array['CTC vs in-hand','Bonuses','ESOPs','Negotiating']),
 ('risk', 'Risk and diversification', 'Advanced', 5, 50, 'Why spreading money lowers risk, with numbers.', array['What risk means','Volatility','Correlation','Diversification','Rebalancing']);

create table public.membership_history (
  id         bigint generated always as identity primary key,
  user_id    uuid not null references public.profiles(id) on delete cascade,
  plan       text not null check (plan in ('free','pro','business')),
  created_at timestamptz not null default now()
);
alter table public.membership_history enable row level security;
create policy "own membership history" on public.membership_history for select to authenticated using (user_id = auth.uid());

-- Demo plans: switching is free and never charges anything. Plans do not unlock security-relevant features.
create function public.set_plan(p_plan text) returns text
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null or public.is_guest() then return 'sign_in_required'; end if;
  if p_plan not in ('free','pro','business') then return 'bad_plan'; end if;
  perform set_config('dedro.plan_change', 'on', true);   -- this transaction only
  update public.profiles set plan = p_plan where id = auth.uid();
  perform set_config('dedro.plan_change', '', true);
  insert into public.membership_history (user_id, plan) values (auth.uid(), p_plan);
  return 'ok';
end $$;
revoke all on function public.set_plan(text) from public, anon;
grant execute on function public.set_plan(text) to authenticated;

create table public.support_tickets (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null references public.profiles(id) on delete cascade default auth.uid(),
  kind       text not null check (kind in ('question','feedback','problem','partnership','business')),
  message    text not null check (char_length(message) between 5 and 2000),
  status     text not null default 'open' check (status in ('open','answered','closed')),
  reply      text not null default '' check (char_length(reply) <= 2000),
  created_at timestamptz not null default now()
);
create function public.guard_ticket() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'INSERT' and not public.is_trusted() then new.user_id := auth.uid(); new.status := 'open'; new.reply := ''; end if;
  if tg_op = 'UPDATE' and new.reply is distinct from old.reply and new.reply <> '' then
    perform public.notify(new.user_id, 'account', 'Support replied to your message', left(new.reply, 120), '/support');
  end if;
  return new;
end $$;
create trigger tickets_guard before insert or update on public.support_tickets for each row execute function public.guard_ticket();
alter table public.support_tickets enable row level security;
create policy "send a ticket" on public.support_tickets for insert to authenticated with check (user_id = auth.uid());
create policy "own tickets and admins" on public.support_tickets for select to authenticated using (user_id = auth.uid() or public.is_admin());
create policy "admins answer" on public.support_tickets for update to authenticated using (public.is_admin()) with check (public.is_admin());

-- AI quotas, used by the ai-assistant and ai-poster server functions.
create table public.ai_usage (
  user_id uuid not null references public.profiles(id) on delete cascade,
  day     date not null,
  n       int not null default 0,
  primary key (user_id, day)
);
create table public.poster_usage (
  user_id uuid not null references public.profiles(id) on delete cascade,
  month   date not null,
  n       int not null default 0,
  primary key (user_id, month)
);
alter table public.ai_usage enable row level security;
alter table public.poster_usage enable row level security;
create policy "read own ai usage" on public.ai_usage for select to authenticated using (user_id = auth.uid());
create policy "read own poster usage" on public.poster_usage for select to authenticated using (user_id = auth.uid());

create function public.use_ai_quota() returns boolean
language plpgsql security definer set search_path = public as $$
declare v int;
begin
  if auth.uid() is null then return false; end if;
  insert into public.ai_usage as u (user_id, day, n) values (auth.uid(), current_date, 1)
  on conflict (user_id, day) do update set n = u.n + 1 where u.n < 20
  returning u.n into v;
  return v is not null;
end $$;
-- Posters: 10 a month for everyone signed in with an account (not guests).
create function public.use_poster_quota() returns text
language plpgsql security definer set search_path = public as $$
declare v int;
begin
  if auth.uid() is null or public.is_guest() then return 'sign_in_required'; end if;
  insert into public.poster_usage as u (user_id, month, n) values (auth.uid(), date_trunc('month', current_date)::date, 1)
  on conflict (user_id, month) do update set n = u.n + 1 where u.n < 10
  returning u.n into v;
  return case when v is null then 'monthly_limit' else 'ok' end;
end $$;
revoke all on function public.use_ai_quota() from public, anon;
grant execute on function public.use_ai_quota() to authenticated;
revoke all on function public.use_poster_quota() from public, anon;
grant execute on function public.use_poster_quota() to authenticated;

-- Accept the Terms and Privacy Policy (records when and which version). Guests cannot; nobody can set it directly.
create function public.accept_terms(v text) returns text
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null or public.is_guest() then return 'sign_in_required'; end if;
  if v is null or v !~ '^[0-9a-z.\-]{1,20}$' then return 'invalid'; end if;
  perform set_config('dedro.terms', 'on', true);
  update public.profiles set terms_accepted_at = now(), terms_version = v where id = auth.uid();
  perform set_config('dedro.terms', 'off', true);
  return 'ok';
end $$;
revoke all on function public.accept_terms(text) from public, anon;
grant execute on function public.accept_terms(text) to authenticated;

-- Delete your own account (profile and everything that belongs to it; the login is removed too).
-- Also removes the file records under your own folder. The app deletes the real files first through the Storage API
-- (deleting rows in SQL alone can leave the stored file behind), so this is the safety net.
create function public.delete_my_account() returns text
language plpgsql security definer set search_path = public, auth, storage as $$
begin
  if auth.uid() is null then return 'sign_in_required'; end if;
  delete from storage.objects where bucket_id in ('public-media', 'private-docs') and name like auth.uid()::text || '/%';
  delete from auth.users where id = auth.uid();
  return 'ok';
end $$;
revoke all on function public.delete_my_account() from public, anon;
grant execute on function public.delete_my_account() to authenticated;

-- -----------------------------------------------------------------------------
-- PART 6b. SAFETY: guests, rate limits, blocking
-- -----------------------------------------------------------------------------

-- Guests can look around but not post, comment, react, message or connect.
create policy "no guest posts"     on public.posts        as restrictive for insert to authenticated with check (not public.is_guest());
create policy "no guest comments"  on public.comments     as restrictive for insert to authenticated with check (not public.is_guest());
create policy "no guest reactions" on public.reactions    as restrictive for insert to authenticated with check (not public.is_guest());
create policy "no guest stories"   on public.stories      as restrictive for insert to authenticated with check (not public.is_guest());
create policy "no guest messages"  on public.messages     as restrictive for insert to authenticated with check (not public.is_guest());
create policy "no guest requests"  on public.connections  as restrictive for insert to authenticated with check (not public.is_guest());
create policy "no guest threads"   on public.threads      as restrictive for insert to authenticated with check (not public.is_guest());

-- Rate limits: stops scripts and spam. Admins and the server are exempt.
create function public.rate_limit() returns trigger
language plpgsql security definer set search_path = public as $$
declare n int;
begin
  if public.is_trusted() then return new; end if;
  execute format('select count(*) from public.%I where %I = $1 and created_at > now() - $2::interval', tg_table_name, tg_argv[0])
    into n using auth.uid(), tg_argv[2];
  if n >= tg_argv[1]::int then raise exception 'rate_limited'; end if;
  return new;
end $$;
revoke all on function public.rate_limit() from public, anon;
create trigger posts_rate       before insert on public.posts       for each row execute function public.rate_limit('author_id',    '20',  '1 hour');
create trigger comments_rate    before insert on public.comments    for each row execute function public.rate_limit('user_id',      '60',  '1 hour');
create trigger messages_rate    before insert on public.messages    for each row execute function public.rate_limit('sender_id',    '100', '1 hour');
create trigger connections_rate before insert on public.connections for each row execute function public.rate_limit('requester_id', '30',  '1 day');
create trigger reports_rate     before insert on public.reports     for each row execute function public.rate_limit('reporter_id',  '20',  '1 day');
create trigger threads_rate     before insert on public.threads     for each row execute function public.rate_limit('author_id',    '40',  '1 hour');

-- Blocking: you stop seeing them, and they cannot message you or send you a request.
create table public.blocks (
  blocker_id uuid not null references public.profiles(id) on delete cascade default auth.uid(),
  blocked_id uuid not null references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (blocker_id, blocked_id),
  check (blocker_id <> blocked_id)
);
alter table public.blocks enable row level security;
create policy "see your blocks"   on public.blocks for select to authenticated using (blocker_id = auth.uid());
create policy "block someone"     on public.blocks for insert to authenticated with check (blocker_id = auth.uid() and not public.is_guest());
create policy "unblock someone"   on public.blocks for delete to authenticated using (blocker_id = auth.uid());

create function public.i_blocked(p uuid) returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.blocks where blocker_id = auth.uid() and blocked_id = p) $$;
create function public.either_blocked(p uuid) returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.blocks
                 where (blocker_id = auth.uid() and blocked_id = p) or (blocker_id = p and blocked_id = auth.uid())) $$;
revoke all on function public.i_blocked(uuid), public.either_blocked(uuid) from public, anon;
grant execute on function public.i_blocked(uuid), public.either_blocked(uuid) to authenticated;

create policy "hide blocked posts"    on public.posts    as restrictive for select to authenticated using (not public.i_blocked(author_id));
create policy "hide blocked comments" on public.comments as restrictive for select to authenticated using (not public.i_blocked(user_id));
create policy "hide blocked messages" on public.messages as restrictive for select to authenticated using (not public.i_blocked(sender_id));
create policy "no messages across a block" on public.messages    as restrictive for insert to authenticated with check (not public.either_blocked(recipient_id));
create policy "no requests across a block" on public.connections as restrictive for insert to authenticated with check (not public.either_blocked(addressee_id));

-- -----------------------------------------------------------------------------
-- PART 6c. FOUNDER OPERATIONS: CRM, money ledger, invoices (bookkeeping notes only, no real payments)
-- Every row belongs to a company. Only that company's owner can see or change it.
-- -----------------------------------------------------------------------------
create table public.crm_contacts (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  created_by uuid not null default auth.uid() references public.profiles(id) on delete cascade,
  name text not null check (char_length(name) between 1 and 120),
  email text not null default '' check (char_length(email) <= 200),
  phone text not null default '' check (char_length(phone) <= 40),
  stage text not null default 'lead' check (stage in ('lead','contacted','proposal','won','lost')),
  value_rupees numeric(14,2) not null default 0 check (value_rupees >= 0 and value_rupees < 100000000000),
  follow_up_on date,
  notes text not null default '' check (char_length(notes) <= 2000),
  created_at timestamptz not null default now()
);
create index crm_contacts_company on public.crm_contacts (company_id, stage);

create table public.ledger (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  created_by uuid not null default auth.uid() references public.profiles(id) on delete cascade,
  kind text not null check (kind in ('income','expense')),
  amount_rupees numeric(14,2) not null check (amount_rupees > 0 and amount_rupees < 100000000000),
  category text not null default 'General' check (char_length(category) between 1 and 60),
  note text not null default '' check (char_length(note) <= 300),
  on_date date not null default current_date,
  invoice_id uuid,
  created_at timestamptz not null default now()
);
create index ledger_company on public.ledger (company_id, on_date desc);

create table public.invoices (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  created_by uuid not null default auth.uid() references public.profiles(id) on delete cascade,
  contact_id uuid references public.crm_contacts(id) on delete set null,
  number text not null check (char_length(number) between 1 and 40),
  amount_rupees numeric(14,2) not null check (amount_rupees > 0 and amount_rupees < 100000000000),
  issued_on date not null default current_date,
  due_on date not null default (current_date + 14),
  status text not null default 'draft' check (status in ('draft','sent','paid','void')),
  note text not null default '' check (char_length(note) <= 500),
  created_at timestamptz not null default now(),
  unique (company_id, number),
  check (due_on >= issued_on)
);
create index invoices_company on public.invoices (company_id, status);
alter table public.ledger add constraint ledger_invoice_fk foreign key (invoice_id) references public.invoices(id) on delete set null;

-- A contact or invoice may only point at a contact of the same company; a paid invoice is final
-- and records its income exactly once.
create function public.guard_invoice() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.contact_id is not null and not exists (select 1 from public.crm_contacts where id = new.contact_id and company_id = new.company_id) then
    raise exception 'contact belongs to another company';
  end if;
  if tg_op = 'UPDATE' then
    if new.company_id <> old.company_id then raise exception 'cannot move an invoice'; end if;
    if old.status in ('paid','void') and (new.status <> old.status or new.amount_rupees <> old.amount_rupees) then raise exception 'invoice is final'; end if;
  end if;
  return new;
end $$;
create trigger invoices_guard before insert or update on public.invoices for each row execute function public.guard_invoice();

create function public.invoice_paid() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.status = 'paid' and (tg_op = 'INSERT' or old.status <> 'paid') then
    insert into public.ledger (company_id, created_by, kind, amount_rupees, category, note, invoice_id)
    values (new.company_id, new.created_by, 'income', new.amount_rupees, 'Invoices', 'Invoice ' || new.number, new.id);
  end if;
  return new;
end $$;
create trigger invoices_paid after insert or update on public.invoices for each row execute function public.invoice_paid();

create function public.guard_ledger() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'UPDATE' and (new.company_id <> old.company_id or new.invoice_id is distinct from old.invoice_id) then raise exception 'not allowed'; end if;
  if tg_op = 'INSERT' and new.invoice_id is not null and current_user in ('authenticated','anon') then raise exception 'not allowed'; end if;
  return new;
end $$;
create trigger ledger_guard before insert or update on public.ledger for each row execute function public.guard_ledger();

alter table public.crm_contacts enable row level security;
alter table public.ledger enable row level security;
alter table public.invoices enable row level security;
create policy "owner reads contacts"  on public.crm_contacts for select to authenticated using (public.owns_company(company_id));
create policy "owner adds contacts"   on public.crm_contacts for insert to authenticated with check (public.owns_company(company_id) and created_by = auth.uid() and not public.is_guest());
create policy "owner edits contacts"  on public.crm_contacts for update to authenticated using (public.owns_company(company_id)) with check (public.owns_company(company_id));
create policy "owner deletes contacts" on public.crm_contacts for delete to authenticated using (public.owns_company(company_id));
create policy "owner reads ledger"    on public.ledger for select to authenticated using (public.owns_company(company_id));
create policy "owner adds ledger"     on public.ledger for insert to authenticated with check (public.owns_company(company_id) and created_by = auth.uid() and not public.is_guest());
create policy "owner edits ledger"    on public.ledger for update to authenticated using (public.owns_company(company_id)) with check (public.owns_company(company_id));
create policy "owner deletes ledger"  on public.ledger for delete to authenticated using (public.owns_company(company_id) and invoice_id is null);
create policy "owner reads invoices"  on public.invoices for select to authenticated using (public.owns_company(company_id));
create policy "owner adds invoices"   on public.invoices for insert to authenticated with check (public.owns_company(company_id) and created_by = auth.uid() and not public.is_guest());
create policy "owner edits invoices"  on public.invoices for update to authenticated using (public.owns_company(company_id)) with check (public.owns_company(company_id));
create policy "owner deletes drafts"  on public.invoices for delete to authenticated using (public.owns_company(company_id) and status = 'draft');
create trigger contacts_rate before insert on public.crm_contacts for each row execute function public.rate_limit('created_by', '200', '1 hour');
create trigger ledger_rate   before insert on public.ledger       for each row execute function public.rate_limit('created_by', '300', '1 hour');
create trigger invoices_rate before insert on public.invoices     for each row execute function public.rate_limit('created_by', '100', '1 hour');

-- Totals for one company. Runs as the caller, so row security still applies.
create function public.company_books(p uuid) returns jsonb
language sql stable security invoker set search_path = public as $$
  select jsonb_build_object(
    'income',     coalesce((select sum(amount_rupees) from public.ledger where company_id = p and kind = 'income'), 0),
    'expense',    coalesce((select sum(amount_rupees) from public.ledger where company_id = p and kind = 'expense'), 0),
    'receivable', coalesce((select sum(amount_rupees) from public.invoices where company_id = p and status = 'sent'), 0),
    'overdue',    (select count(*) from public.invoices where company_id = p and status = 'sent' and due_on < current_date),
    'pipeline',   coalesce((select sum(value_rupees) from public.crm_contacts where company_id = p and stage in ('lead','contacted','proposal')), 0));
$$;
revoke all on function public.company_books(uuid) from public, anon;
grant execute on function public.company_books(uuid) to authenticated;

-- -----------------------------------------------------------------------------
-- PART 6d. FOUNDER PROJECTS/TASKS and INVESTOR DEAL FLOW (private notes)
-- -----------------------------------------------------------------------------
create table public.projects (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  created_by uuid not null default auth.uid() references public.profiles(id) on delete cascade,
  name text not null check (char_length(name) between 1 and 120),
  status text not null default 'active' check (status in ('active','paused','done')),
  due_on date,
  created_at timestamptz not null default now()
);
create table public.tasks (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  project_id uuid references public.projects(id) on delete cascade,
  created_by uuid not null default auth.uid() references public.profiles(id) on delete cascade,
  title text not null check (char_length(title) between 1 and 200),
  status text not null default 'todo' check (status in ('todo','doing','done')),
  priority text not null default 'normal' check (priority in ('low','normal','high')),
  owner_note text not null default '' check (char_length(owner_note) <= 120),
  due_on date,
  created_at timestamptz not null default now()
);
create index tasks_company on public.tasks (company_id, status);
create function public.guard_task() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.project_id is not null and not exists (select 1 from public.projects where id = new.project_id and company_id = new.company_id) then
    raise exception 'project belongs to another company';
  end if;
  if tg_op = 'UPDATE' and new.company_id <> old.company_id then raise exception 'cannot move a task'; end if;
  return new;
end $$;
create trigger tasks_guard before insert or update on public.tasks for each row execute function public.guard_task();
create function public.guard_project() returns trigger
language plpgsql as $$ begin
  if tg_op = 'UPDATE' and new.company_id <> old.company_id then raise exception 'cannot move a project'; end if;
  return new;
end $$;
create trigger projects_guard before update on public.projects for each row execute function public.guard_project();

create table public.deals (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references public.profiles(id) on delete cascade,
  name text not null check (char_length(name) between 1 and 120),
  sector text not null default '' check (char_length(sector) <= 60),
  stage text not null default 'sourced' check (stage in ('sourced','reviewing','diligence','offer','invested','passed')),
  ticket_rupees numeric(14,2) not null default 0 check (ticket_rupees >= 0 and ticket_rupees < 100000000000),
  valuation_rupees numeric(16,2) not null default 0 check (valuation_rupees >= 0 and valuation_rupees < 10000000000000),
  conviction int not null default 3 check (conviction between 1 and 5),
  risk text not null default 'medium' check (risk in ('low','medium','high')),
  thesis text not null default '' check (char_length(thesis) <= 2000),
  created_at timestamptz not null default now()
);
create index deals_user on public.deals (user_id, stage);
create table public.deal_checks (
  id uuid primary key default gen_random_uuid(),
  deal_id uuid not null references public.deals(id) on delete cascade,
  user_id uuid not null default auth.uid() references public.profiles(id) on delete cascade,
  label text not null check (char_length(label) between 1 and 160),
  done boolean not null default false,
  created_at timestamptz not null default now()
);
create function public.guard_deal_check() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if not exists (select 1 from public.deals where id = new.deal_id and user_id = new.user_id) then raise exception 'not your deal'; end if;
  if tg_op = 'UPDATE' and new.deal_id <> old.deal_id then raise exception 'cannot move a check'; end if;
  return new;
end $$;
create trigger deal_checks_guard before insert or update on public.deal_checks for each row execute function public.guard_deal_check();
create function public.guard_deal() returns trigger
language plpgsql as $$ begin
  if tg_op = 'UPDATE' and new.user_id <> old.user_id then raise exception 'not allowed'; end if;
  return new;
end $$;
create trigger deals_guard before update on public.deals for each row execute function public.guard_deal();

alter table public.projects enable row level security;
alter table public.tasks enable row level security;
alter table public.deals enable row level security;
alter table public.deal_checks enable row level security;
create policy "owner reads projects"  on public.projects for select to authenticated using (public.owns_company(company_id));
create policy "owner adds projects"   on public.projects for insert to authenticated with check (public.owns_company(company_id) and created_by = auth.uid() and not public.is_guest());
create policy "owner edits projects"  on public.projects for update to authenticated using (public.owns_company(company_id)) with check (public.owns_company(company_id));
create policy "owner deletes projects" on public.projects for delete to authenticated using (public.owns_company(company_id));
create policy "owner reads tasks"     on public.tasks for select to authenticated using (public.owns_company(company_id));
create policy "owner adds tasks"      on public.tasks for insert to authenticated with check (public.owns_company(company_id) and created_by = auth.uid() and not public.is_guest());
create policy "owner edits tasks"     on public.tasks for update to authenticated using (public.owns_company(company_id)) with check (public.owns_company(company_id));
create policy "owner deletes tasks"   on public.tasks for delete to authenticated using (public.owns_company(company_id));
create policy "own deals read"   on public.deals for select to authenticated using (user_id = auth.uid());
create policy "own deals add"    on public.deals for insert to authenticated with check (user_id = auth.uid() and not public.is_guest());
create policy "own deals edit"   on public.deals for update to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy "own deals delete" on public.deals for delete to authenticated using (user_id = auth.uid());
create policy "own checks read"   on public.deal_checks for select to authenticated using (user_id = auth.uid());
create policy "own checks add"    on public.deal_checks for insert to authenticated with check (user_id = auth.uid() and not public.is_guest());
create policy "own checks edit"   on public.deal_checks for update to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy "own checks delete" on public.deal_checks for delete to authenticated using (user_id = auth.uid());
create trigger projects_rate before insert on public.projects for each row execute function public.rate_limit('created_by', '60', '1 hour');
create trigger tasks_rate    before insert on public.tasks    for each row execute function public.rate_limit('created_by', '300', '1 hour');
create trigger deals_rate    before insert on public.deals    for each row execute function public.rate_limit('user_id', '60', '1 hour');
create trigger checks_rate   before insert on public.deal_checks for each row execute function public.rate_limit('user_id', '300', '1 hour');

-- -----------------------------------------------------------------------------
-- PART 6e. CAP TABLE, LEGAL REGISTER, INVESTOR PROFILES
-- Cap table and legal register: owner only. Investor profile: private unless the investor turns "visible" on.
-- -----------------------------------------------------------------------------
create table public.cap_holders (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  created_by uuid not null default auth.uid() references public.profiles(id) on delete cascade,
  name text not null check (char_length(name) between 1 and 120),
  kind text not null default 'founder' check (kind in ('founder','investor','employee_pool','other')),
  shares bigint not null check (shares > 0 and shares < 1000000000000),
  note text not null default '' check (char_length(note) <= 300),
  created_at timestamptz not null default now()
);
create index cap_holders_company on public.cap_holders (company_id);
create table public.legal_items (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  created_by uuid not null default auth.uid() references public.profiles(id) on delete cascade,
  title text not null check (char_length(title) between 1 and 160),
  kind text not null default 'contract' check (kind in ('contract','licence','agreement','ip','tax','other')),
  counterparty text not null default '' check (char_length(counterparty) <= 120),
  status text not null default 'active' check (status in ('active','ended')),
  renews_on date,
  note text not null default '' check (char_length(note) <= 500),
  created_at timestamptz not null default now()
);
create index legal_items_company on public.legal_items (company_id, renews_on);
create function public.guard_company_row() returns trigger
language plpgsql as $$ begin
  if new.company_id <> old.company_id then raise exception 'cannot move a record'; end if;
  return new;
end $$;
create trigger cap_holders_guard before update on public.cap_holders for each row execute function public.guard_company_row();
create trigger legal_items_guard before update on public.legal_items for each row execute function public.guard_company_row();

create table public.investor_profiles (
  user_id uuid primary key default auth.uid() references public.profiles(id) on delete cascade,
  thesis text not null default '' check (char_length(thesis) <= 1000),
  sectors text not null default '' check (char_length(sectors) <= 200),
  stages text not null default '' check (char_length(stages) <= 100),
  regions text not null default '' check (char_length(regions) <= 100),
  ticket_min numeric(14,2) not null default 0 check (ticket_min >= 0 and ticket_min < 100000000000),
  ticket_max numeric(14,2) not null default 0 check (ticket_max >= 0 and ticket_max < 100000000000),
  visible boolean not null default false,
  updated_at timestamptz not null default now(),
  check (ticket_max >= ticket_min)
);

alter table public.cap_holders enable row level security;
alter table public.legal_items enable row level security;
alter table public.investor_profiles enable row level security;
create policy "owner reads cap"   on public.cap_holders for select to authenticated using (public.owns_company(company_id));
create policy "owner adds cap"    on public.cap_holders for insert to authenticated with check (public.owns_company(company_id) and created_by = auth.uid() and not public.is_guest());
create policy "owner edits cap"   on public.cap_holders for update to authenticated using (public.owns_company(company_id)) with check (public.owns_company(company_id));
create policy "owner deletes cap" on public.cap_holders for delete to authenticated using (public.owns_company(company_id));
create policy "owner reads legal"   on public.legal_items for select to authenticated using (public.owns_company(company_id));
create policy "owner adds legal"    on public.legal_items for insert to authenticated with check (public.owns_company(company_id) and created_by = auth.uid() and not public.is_guest());
create policy "owner edits legal"   on public.legal_items for update to authenticated using (public.owns_company(company_id)) with check (public.owns_company(company_id));
create policy "owner deletes legal" on public.legal_items for delete to authenticated using (public.owns_company(company_id));
create policy "see own or visible investor profiles" on public.investor_profiles for select to authenticated using (user_id = auth.uid() or visible);
create policy "create own investor profile" on public.investor_profiles for insert to authenticated with check (user_id = auth.uid() and not public.is_guest());
create policy "edit own investor profile"   on public.investor_profiles for update to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy "delete own investor profile" on public.investor_profiles for delete to authenticated using (user_id = auth.uid());
create policy "hide blocked investors" on public.investor_profiles as restrictive for select to authenticated using (user_id = auth.uid() or not public.i_blocked(user_id));
create trigger cap_rate   before insert on public.cap_holders for each row execute function public.rate_limit('created_by', '100', '1 hour');
create trigger legal_rate before insert on public.legal_items for each row execute function public.rate_limit('created_by', '100', '1 hour');

-- -----------------------------------------------------------------------------
-- PART 6f. INVESTOR UPDATES and DOCUMENT CENTRE
-- Readable by the company owner, and by investors who registered interest in that company's fundraising.
-- Documents are private files (bucket private-docs) and are shared per file, only if the owner ticks "shared".
-- -----------------------------------------------------------------------------
create function public.has_interest(p uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.campaign_interests i join public.campaigns c on c.id = i.campaign_id
                 where c.company_id = p and i.user_id = auth.uid());
$$;
revoke all on function public.has_interest(uuid) from public, anon;
grant execute on function public.has_interest(uuid) to authenticated;

create table public.company_updates (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  created_by uuid not null default auth.uid() references public.profiles(id) on delete cascade,
  title text not null check (char_length(title) between 3 and 120),
  body text not null default '' check (char_length(body) <= 4000),
  income_rupees numeric(14,2) check (income_rupees is null or (income_rupees >= 0 and income_rupees < 100000000000)),
  expense_rupees numeric(14,2) check (expense_rupees is null or (expense_rupees >= 0 and expense_rupees < 100000000000)),
  created_at timestamptz not null default now()
);
create index company_updates_company on public.company_updates (company_id, created_at desc);
create trigger company_updates_guard before update on public.company_updates for each row execute function public.guard_company_row();

create table public.documents (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  created_by uuid not null default auth.uid() references public.profiles(id) on delete cascade,
  title text not null check (char_length(title) between 1 and 120),
  kind text not null default 'other' check (kind in ('financial','legal','pitch','other')),
  path text not null unique check (char_length(path) between 10 and 300),
  size_bytes bigint not null check (size_bytes > 0 and size_bytes <= 10485760),
  shared boolean not null default false,
  created_at timestamptz not null default now()
);
create index documents_company on public.documents (company_id);
create function public.guard_document() returns trigger
language plpgsql as $$ begin
  if tg_op = 'INSERT' and left(new.path, 37) <> new.created_by::text || '/' then raise exception 'file must be in your own folder'; end if;
  if tg_op = 'UPDATE' and (new.path <> old.path or new.company_id <> old.company_id or new.size_bytes <> old.size_bytes) then raise exception 'not allowed'; end if;
  return new;
end $$;
create trigger documents_guard before insert or update on public.documents for each row execute function public.guard_document();

alter table public.company_updates enable row level security;
alter table public.documents enable row level security;
create policy "read updates"        on public.company_updates for select to authenticated using (public.owns_company(company_id) or public.has_interest(company_id));
create policy "owner posts updates" on public.company_updates for insert to authenticated with check (public.owns_company(company_id) and created_by = auth.uid() and not public.is_guest());
create policy "owner edits updates" on public.company_updates for update to authenticated using (public.owns_company(company_id)) with check (public.owns_company(company_id));
create policy "owner deletes updates" on public.company_updates for delete to authenticated using (public.owns_company(company_id));
create policy "read documents"      on public.documents for select to authenticated using (public.owns_company(company_id) or (shared and public.has_interest(company_id)));
create policy "owner adds documents" on public.documents for insert to authenticated with check (public.owns_company(company_id) and created_by = auth.uid() and not public.is_guest());
create policy "owner edits documents" on public.documents for update to authenticated using (public.owns_company(company_id)) with check (public.owns_company(company_id));
create policy "owner deletes documents" on public.documents for delete to authenticated using (public.owns_company(company_id));
create trigger updates_rate   before insert on public.company_updates for each row execute function public.rate_limit('created_by', '30', '1 hour');
create trigger documents_rate before insert on public.documents       for each row execute function public.rate_limit('created_by', '60', '1 hour');

-- -----------------------------------------------------------------------------
-- PART 6g. KYC (identity check reviewed by an admin)
-- Stores the legal name, date of birth (18+), the kind of ID and one uploaded file in the private bucket.
-- No ID numbers are stored (and never an Aadhaar number). Only the person and admins can read it.
-- Only an admin can approve, never their own; approval sets profiles.kyc_verified.
-- -----------------------------------------------------------------------------
create table public.kyc_requests (
  user_id uuid primary key default auth.uid() references public.profiles(id) on delete cascade,
  legal_name text not null check (char_length(btrim(legal_name)) between 2 and 100),
  dob date not null,
  id_type text not null check (id_type in ('pan','passport','driving_licence','voter_id','aadhaar_masked')),
  doc_path text not null unique check (char_length(doc_path) between 10 and 300),
  status text not null default 'pending' check (status in ('pending','approved','rejected')),
  review_note text not null default '' check (char_length(review_note) <= 300),
  reviewed_by uuid references public.profiles(id) on delete set null,
  reviewed_at timestamptz,
  submitted_at timestamptz not null default now()
);
create function public.guard_kyc() returns trigger
language plpgsql set search_path = public as $$
begin
  if tg_op = 'UPDATE' and public.is_admin() and old.user_id <> auth.uid() then
    -- reviewer: may only set the decision and a note
    if new.user_id <> old.user_id or new.legal_name <> old.legal_name or new.dob <> old.dob or new.id_type <> old.id_type
       or new.doc_path <> old.doc_path or new.submitted_at <> old.submitted_at then raise exception 'reviewers cannot change submitted details'; end if;
    new.reviewed_by := auth.uid(); new.reviewed_at := now();
    return new;
  end if;
  if tg_op = 'UPDATE' and auth.uid() is null and public.is_trusted() then return new; end if;  -- SQL editor / server
  if tg_op = 'UPDATE' and new.user_id <> old.user_id then raise exception 'not allowed'; end if;
  if left(new.doc_path, 37) <> new.user_id::text || '/' then raise exception 'file must be in your own folder'; end if;
  if new.dob > (current_date - interval '18 years')::date then raise exception 'KYC is for people aged 18 or older'; end if;
  if new.dob < date '1900-01-01' then raise exception 'check your date of birth'; end if;
  new.legal_name := btrim(new.legal_name);
  new.status := 'pending'; new.review_note := ''; new.reviewed_by := null; new.reviewed_at := null; new.submitted_at := now();
  return new;
end $$;
create trigger kyc_guard before insert or update on public.kyc_requests for each row execute function public.guard_kyc();

create function public.sync_kyc() returns trigger
language plpgsql security definer set search_path = public as $$
declare u uuid := coalesce(new.user_id, old.user_id); ok boolean := tg_op <> 'DELETE' and new.status = 'approved';
begin
  perform set_config('dedro.kyc_sync', 'on', true);
  update public.profiles set kyc_verified = ok where id = u and kyc_verified is distinct from ok;
  perform set_config('dedro.kyc_sync', 'off', true);
  if tg_op = 'UPDATE' and new.status is distinct from old.status and new.status in ('approved','rejected') then
    insert into public.notifications (user_id, kind, title, body, link)
    values (u, 'account', case when ok then 'Your KYC is approved' else 'Your KYC needs another look' end,
            left(coalesce(nullif(new.review_note, ''), case when ok then 'You now have the KYC verified badge.' else 'Open KYC to see why and send it again.' end), 400), '/kyc');
  end if;
  return null;
end $$;
create trigger kyc_sync after insert or update or delete on public.kyc_requests for each row execute function public.sync_kyc();

alter table public.kyc_requests enable row level security;
create policy "own kyc or admins"   on public.kyc_requests for select to authenticated using (user_id = auth.uid() or public.is_admin());
create policy "submit own kyc"      on public.kyc_requests for insert to authenticated with check (user_id = auth.uid() and not public.is_guest());
create policy "resubmit or review"  on public.kyc_requests for update to authenticated
  using ((user_id = auth.uid() and status <> 'approved' and not public.is_guest()) or (public.is_admin() and user_id <> auth.uid()))
  with check (user_id = auth.uid() or public.is_admin());
create policy "withdraw own kyc"    on public.kyc_requests for delete to authenticated using (user_id = auth.uid() and status <> 'approved');

-- -----------------------------------------------------------------------------
-- PART 6h. IDEA PITCHING
-- Anyone signed in (not guests) can pitch an idea and show interest in others' ideas.
-- Only the creator sees who is interested. DEDRO admins can shortlist; creators can close or reopen.
-- -----------------------------------------------------------------------------
create table public.ideas (
  id uuid primary key default gen_random_uuid(),
  created_by uuid not null default auth.uid() references public.profiles(id) on delete cascade,
  title text not null check (char_length(btrim(title)) between 5 and 120),
  problem text not null check (char_length(btrim(problem)) between 10 and 1500),
  solution text not null check (char_length(btrim(solution)) between 10 and 1500),
  details text not null default '' check (char_length(details) <= 2000),
  category text not null default 'Other' check (char_length(category) between 2 and 40),
  needs text[] not null default '{}' check (cardinality(needs) <= 6),
  status text not null default 'open' check (status in ('open','shortlisted','closed')),
  created_at timestamptz not null default now()
);
create index ideas_recent on public.ideas (created_at desc);
create table public.idea_interests (
  idea_id uuid not null references public.ideas(id) on delete cascade,
  user_id uuid not null default auth.uid() references public.profiles(id) on delete cascade,
  note text not null default '' check (char_length(note) <= 300),
  created_at timestamptz not null default now(),
  primary key (idea_id, user_id)
);
create function public.guard_idea() returns trigger
language plpgsql set search_path = public as $$
begin
  if public.is_trusted() and not public.is_admin() then return new; end if;               -- SQL editor / server
  if tg_op = 'INSERT' then new.status := 'open'; new.created_at := now(); return new; end if;
  if new.created_by <> old.created_by or new.created_at <> old.created_at then raise exception 'not allowed'; end if;
  if public.is_admin() and old.created_by <> auth.uid() then                              -- reviewer: status only
    if (new.title, new.problem, new.solution, new.details, new.category, new.needs) is distinct from (old.title, old.problem, old.solution, old.details, old.category, old.needs)
    then raise exception 'admins can only change the status'; end if;
    return new;
  end if;
  if new.status = 'shortlisted' and old.status <> 'shortlisted' then raise exception 'only DEDRO can shortlist'; end if;
  return new;
end $$;
create trigger ideas_guard before insert or update on public.ideas for each row execute function public.guard_idea();
create trigger ideas_rate before insert on public.ideas for each row execute function public.rate_limit('created_by', '10', '1 day');

create function public.guard_interest() returns trigger
language plpgsql security definer set search_path = public as $$
declare o uuid; st text; t text;
begin
  select created_by, status, title into o, st, t from public.ideas where id = new.idea_id;
  if o = new.user_id then raise exception 'this is your own idea'; end if;
  if st = 'closed' then raise exception 'this idea is closed'; end if;
  perform public.notify(o, 'community', 'Someone is interested in your idea', left(t, 120), '/idea/' || new.idea_id);
  return new;
end $$;
create trigger idea_interests_guard before insert on public.idea_interests for each row execute function public.guard_interest();
create trigger idea_interests_rate before insert on public.idea_interests for each row execute function public.rate_limit('user_id', '60', '1 day');

create function public.idea_owner(p uuid) returns uuid
language sql stable security definer set search_path = public as $$ select created_by from public.ideas where id = p $$;
revoke all on function public.idea_owner(uuid) from public, anon;
grant execute on function public.idea_owner(uuid) to authenticated;
-- Interest counts for every idea (numbers only, never who).
create function public.idea_interest_counts() returns table (idea_id uuid, n bigint)
language sql stable security definer set search_path = public as $$ select idea_id, count(*) from public.idea_interests group by idea_id $$;
revoke all on function public.idea_interest_counts() from public, anon;
grant execute on function public.idea_interest_counts() to authenticated;

alter table public.ideas enable row level security;
alter table public.idea_interests enable row level security;
create policy "read ideas"        on public.ideas for select to authenticated using (true);
create policy "hide blocked ideas" on public.ideas as restrictive for select to authenticated using (created_by = auth.uid() or not public.either_blocked(created_by));
create policy "pitch an idea"     on public.ideas for insert to authenticated with check (created_by = auth.uid() and not public.is_guest());
create policy "edit own idea or review" on public.ideas for update to authenticated using (created_by = auth.uid() or public.is_admin()) with check (created_by = auth.uid() or public.is_admin());
create policy "delete own idea or moderate" on public.ideas for delete to authenticated using (created_by = auth.uid() or public.is_admin());
create policy "see own interest or interest in my idea" on public.idea_interests for select to authenticated using (user_id = auth.uid() or public.idea_owner(idea_id) = auth.uid());
create policy "show interest"     on public.idea_interests for insert to authenticated with check (user_id = auth.uid() and not public.is_guest());
create policy "withdraw interest" on public.idea_interests for delete to authenticated using (user_id = auth.uid());

-- -----------------------------------------------------------------------------
-- PART 6z. GUESTS ARE READ-ONLY on every table
-- One restrictive rule per table, so a table added later cannot be forgotten. Guests are anonymous sign-ins.
-- Exempt: profiles (set up by the signup trigger), notifications (marking read), support_tickets (guests may ask for help).
-- -----------------------------------------------------------------------------
do $$ declare t text; begin
  for t in select tablename from pg_tables where schemaname = 'public' and tablename not in ('profiles', 'notifications', 'support_tickets') loop
    execute format('create policy "guests are read-only (insert)" on public.%I as restrictive for insert to authenticated with check (not public.is_guest())', t);
    execute format('create policy "guests are read-only (update)" on public.%I as restrictive for update to authenticated using (not public.is_guest())', t);
    execute format('create policy "guests are read-only (delete)" on public.%I as restrictive for delete to authenticated using (not public.is_guest())', t);
  end loop;
end $$;

-- -----------------------------------------------------------------------------
-- PART 7. GRANTS AND STORAGE
-- -----------------------------------------------------------------------------
-- Helper functions used inside policies must not be callable to learn things about other people.
revoke all on function public.owns_company(uuid), public.job_company(uuid), public.campaign_company(uuid),
  public.listing_company(uuid), public.owns_investment(uuid), public.is_connected(uuid, uuid), public.is_member(uuid) from public, anon;
grant execute on function public.owns_company(uuid), public.job_company(uuid), public.campaign_company(uuid),
  public.listing_company(uuid), public.owns_investment(uuid), public.is_connected(uuid, uuid), public.is_member(uuid) to authenticated;

-- Signed-out visitors: approved companies only.
-- Which migrations this database has run. Nobody can read or write it through the API (no privileges for the API, row-level security on, no policies).
create table if not exists public.schema_migrations (
  version    text primary key,
  name       text not null,
  applied_at timestamptz not null default now()
);
alter table public.schema_migrations enable row level security;
revoke all on public.schema_migrations from anon, authenticated;   -- only the database owner (SQL editor) can read or write it
insert into public.schema_migrations (version, name) values ('0001', 'baseline') on conflict do nothing;

revoke all on all tables in schema public from anon;
grant select on public.companies to anon;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('public-media', 'public-media', true, 5242880, array['image/jpeg','image/png','image/webp'])
on conflict (id) do update set public = true, file_size_limit = 5242880, allowed_mime_types = array['image/jpeg','image/png','image/webp'];

create policy "dedro: upload into your own folder" on storage.objects for insert to authenticated
  with check (bucket_id = 'public-media' and (storage.foldername(name))[1] = auth.uid()::text and name !~ '\.\.' and not public.is_guest());
create policy "dedro: replace your own files" on storage.objects for update to authenticated
  using (bucket_id = 'public-media' and (storage.foldername(name))[1] = auth.uid()::text and not public.is_guest())
  with check (bucket_id = 'public-media' and (storage.foldername(name))[1] = auth.uid()::text and name !~ '\.\.');
create policy "dedro: delete your own files" on storage.objects for delete to authenticated
  using (bucket_id = 'public-media' and (storage.foldername(name))[1] = auth.uid()::text);

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('private-docs', 'private-docs', false, 10485760, array['application/pdf','image/jpeg','image/png','image/webp','text/plain','text/csv',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document','application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  'application/vnd.openxmlformats-officedocument.presentationml.presentation'])
on conflict (id) do update set public = false, file_size_limit = 10485760, allowed_mime_types = excluded.allowed_mime_types;
create policy "dedro: private docs upload to own folder" on storage.objects for insert to authenticated
  with check (bucket_id = 'private-docs' and (storage.foldername(name))[1] = auth.uid()::text and name !~ '\.\.' and not public.is_guest());
create policy "dedro: private docs read own or shared" on storage.objects for select to authenticated
  using (bucket_id = 'private-docs' and ((storage.foldername(name))[1] = auth.uid()::text
    or exists (select 1 from public.documents d where d.path = name and d.shared and public.has_interest(d.company_id))));
create policy "dedro: admins read kyc files" on storage.objects for select to authenticated
  using (bucket_id = 'private-docs' and public.is_admin() and exists (select 1 from public.kyc_requests k where k.doc_path = objects.name));
create policy "dedro: private docs delete own" on storage.objects for delete to authenticated
  using (bucket_id = 'private-docs' and (storage.foldername(name))[1] = auth.uid()::text);


-- Tell the Supabase API to pick up the new tables and columns straight away.
notify pgrst, 'reload schema';

-- Done. Make yourself admin (replace the email):
--   update public.profiles set role = 'admin' where id = (select id from auth.users where email = 'you@example.com');

-- ##### 0002_job_application_resume.sql #####
-- =============================================================================
-- Migration 0002: job_application_resume
-- Run once in Supabase > SQL Editor. It keeps all data. Running it twice is refused. Never edit it after it has run anywhere.
-- =============================================================================
do $$ begin
  if to_regclass('public.schema_migrations') is null then
    raise exception 'Run the earlier migrations first: this database has no migration log yet (run supabase/adopt-baseline.sql once).';
  end if;
  if not exists (select 1 from public.schema_migrations where version = '0001') then
    raise exception 'Run the earlier migrations first: this database is not at 0001 yet.';
  end if;
  if exists (select 1 from public.schema_migrations where version = '0002') then
    raise exception 'Migration 0002 was already applied. Nothing was changed.';
  end if;
end $$;

-- ---- your changes go here (use alter table / create function; never drop a table that holds users' data) ----

-- A resume is one private file per application, kept only while the application is open (hired, rejected, withdrawn or the job
-- removed = closed). The database cannot delete the real file by itself (Supabase only deletes real files through its Storage API),
-- so closing an application puts the file on a "to delete" list, takes the company's access away at once, and the app deletes the
-- real file the next time either person opens it.

alter table public.applications add column resume_path text
  check (resume_path is null or (char_length(resume_path) <= 300 and resume_path !~ '\.\.'));
create unique index applications_resume_path_key on public.applications (resume_path) where resume_path is not null;   -- one file, one application

create table public.file_cleanup (
  id               bigint generated always as identity primary key,
  bucket           text not null check (bucket = 'private-docs'),
  path             text not null unique,
  owner_id         uuid not null,         -- whose folder the file is in (the applicant); only they (or an admin) can see this row
  created_at       timestamptz not null default now()
);
alter table public.file_cleanup enable row level security;
create policy "people see their own cleanup list" on public.file_cleanup for select to authenticated
  using (owner_id = auth.uid() or public.is_admin());
create policy "people clear their own cleanup list" on public.file_cleanup for delete to authenticated
  using (owner_id = auth.uid() or public.is_admin());
-- No insert or update policy: only the triggers below add to the list.
revoke all on public.file_cleanup from anon;
revoke insert, update on public.file_cleanup from authenticated;
create policy "guests are read-only (insert)" on public.file_cleanup as restrictive for insert to authenticated with check (not public.is_guest());
create policy "guests are read-only (update)" on public.file_cleanup as restrictive for update to authenticated using (not public.is_guest());
create policy "guests are read-only (delete)" on public.file_cleanup as restrictive for delete to authenticated using (not public.is_guest());

-- Same guard as before, plus: the resume must be the applicant's own freshly uploaded file, it can never be changed afterwards,
-- and when the application closes the file is queued for deletion and the link is cleared.
create or replace function public.guard_application() returns trigger
language plpgsql security definer set search_path = public as $$
declare owner uuid; jt text;
begin
  select c.owner_id, j.title into owner, jt from public.jobs j join public.companies c on c.id = j.company_id where j.id = new.job_id;
  if tg_op = 'INSERT' then
    if not public.is_trusted() then new.applicant_id := auth.uid(); new.status := 'applied'; end if;
    if not exists (select 1 from public.jobs j join public.companies c on c.id = j.company_id where j.id = new.job_id and j.is_open and c.status = 'approved') then
      raise exception 'job_closed';
    end if;
    if new.resume_path is not null then
      if (storage.foldername(new.resume_path))[1] is distinct from new.applicant_id::text
         or new.resume_path !~ '/resume-[^/]+$'
         or not exists (select 1 from storage.objects o where o.bucket_id = 'private-docs' and o.name = new.resume_path) then
        raise exception 'bad_resume';
      end if;
    end if;
    perform public.notify(owner, 'careers', 'New application for ' || jt, '', '/employer');
  else
    if not public.is_trusted() and (owner is distinct from auth.uid()) then raise exception 'not allowed'; end if;
    if new.job_id is distinct from old.job_id or new.applicant_id is distinct from old.applicant_id or new.note is distinct from old.note
       or new.resume_path is distinct from old.resume_path then
      raise exception 'not allowed';
    end if;
    new.updated_at := now();
    if new.status is distinct from old.status then
      perform public.notify(new.applicant_id, 'careers', 'Your application for ' || jt || ' moved to ' || new.status, '', '/applications');
      if new.status in ('hired', 'rejected') and new.resume_path is not null then
        insert into public.file_cleanup (bucket, path, owner_id) values ('private-docs', new.resume_path, new.applicant_id) on conflict (path) do nothing;
        new.resume_path := null;
      end if;
    end if;
  end if;
  return new;
end $$;

-- Withdrawn, deleted account, or removed job or company (the applications go by cascade): the file goes on the list too.
create function public.application_resume_gone() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if old.resume_path is not null then
    insert into public.file_cleanup (bucket, path, owner_id) values ('private-docs', old.resume_path, old.applicant_id) on conflict (path) do nothing;
  end if;
  return old;
end $$;
create trigger applications_resume_gone after delete on public.applications for each row execute function public.application_resume_gone();

-- Storage: the hiring company can open a resume only while the application is open (the link is cleared when it closes).
create policy "dedro: hiring company reads open resume" on storage.objects for select to authenticated
  using (bucket_id = 'private-docs' and exists (select 1 from public.applications a where a.resume_path = objects.name and public.owns_company(public.job_company(a.job_id))));


-- ---- keep these last two lines ----
notify pgrst, 'reload schema';
insert into public.schema_migrations (version, name) values ('0002', 'job_application_resume');

-- ##### 0003_screen_time_sharing.sql #####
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

-- ##### 0004_compliance_basics.sql #####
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

-- ##### 0005_investor_count_visibility.sql #####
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

-- ##### 0006_feed_pulse_motion.sql #####
-- =============================================================================
-- Migration 0006: feed_pulse_motion
-- Run once in Supabase > SQL Editor. It keeps all data. Running it twice is refused. Never edit it after it has run anywhere.
-- =============================================================================
do $$ begin
  if to_regclass('public.schema_migrations') is null then
    raise exception 'Run the earlier migrations first: this database has no migration log yet (run supabase/adopt-baseline.sql once).';
  end if;
  if not exists (select 1 from public.schema_migrations where version = '0005') then
    raise exception 'Run the earlier migrations first: this database is not at 0005 yet.';
  end if;
  if exists (select 1 from public.schema_migrations where version = '0006') then
    raise exception 'Migration 0006 was already applied. Nothing was changed.';
  end if;
end $$;

-- DEDRO Pulse + Motion: new post formats, short video, polls, creator follows, watch signals, post visibility, replies.
-- Nothing is dropped. Existing posts become format 'update'. Money is not involved.

-- ---- 1. Posts: format, title, tags, video, cover, visibility, poll ----
alter table public.posts
  add column format      text not null default 'update' check (format in ('update','video','story','article','knowledge','poll','compare','discussion','infographic','showcase','opportunity','intel')),
  add column title       text not null default '' check (char_length(title) <= 120),
  add column tags        text[] not null default '{}' check (cardinality(tags) <= 5),
  add column video_path  text check (video_path is null or (char_length(video_path) <= 300 and video_path !~ '\.\.')),
  add column cover_path  text check (cover_path is null or (char_length(cover_path) <= 300 and cover_path !~ '\.\.')),
  add column duration_s  smallint check (duration_s is null or duration_s between 1 and 60),
  add column visibility  text not null default 'public' check (visibility in ('public','connections')),
  add column poll_options text[] check (poll_options is null or cardinality(poll_options) between 2 and 4),
  add column view_count  integer not null default 0 check (view_count >= 0),
  add column held        boolean not null default false,
  add column edited_at   timestamptz,
  add constraint posts_video_needs_file check ((format = 'video') = (video_path is not null)),
  add constraint posts_poll_needs_options check ((format in ('poll','compare')) = (poll_options is not null)),
  add constraint posts_compare_is_two check (format <> 'compare' or cardinality(poll_options) = 2);
create index posts_format_created on public.posts (format, created_at desc);

-- Personalising the feed from what you WATCH is opt-in (off by default). Likes, saves and follows are always used.
alter table public.profiles add column feed_personalise boolean not null default false;

-- Can the signed-in person see this post? (public, their own, a connection's "connections only" post, or admin; held posts only to author/admin)
create function public.can_see_post(p_post uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.posts x where x.id = p_post and (
      x.author_id = auth.uid() or public.is_admin() or (
        not x.held and (x.visibility = 'public' or exists (
          select 1 from public.connections k where k.status = 'accepted'
            and ((k.requester_id = auth.uid() and k.addressee_id = x.author_id) or (k.addressee_id = auth.uid() and k.requester_id = x.author_id)))))));
$$;
revoke all on function public.can_see_post(uuid) from public, anon;
grant execute on function public.can_see_post(uuid) to authenticated;

drop policy "signed-in people read posts" on public.posts;
create policy "read posts you may see" on public.posts for select to authenticated using (
  author_id = auth.uid() or public.is_admin() or (not held and (visibility = 'public' or exists (
    select 1 from public.connections k where k.status = 'accepted'
      and ((k.requester_id = auth.uid() and k.addressee_id = posts.author_id) or (k.addressee_id = auth.uid() and k.requester_id = posts.author_id))))));
create policy "edit your post" on public.posts for update to authenticated using (author_id = auth.uid()) with check (author_id = auth.uid());

-- Comments and reactions follow the post's visibility.
drop policy "read comments" on public.comments;
create policy "read comments on posts you may see" on public.comments for select to authenticated using (public.can_see_post(post_id));
drop policy "read reactions" on public.reactions;
create policy "read reactions on posts you may see" on public.reactions for select to authenticated using (public.can_see_post(post_id));

-- Checks on every new or edited post: tags, poll text, and that the files really are yours and really exist.
create function public.guard_post() returns trigger
language plpgsql security definer set search_path = public, storage as $$
declare t text;
begin
  if tg_op = 'INSERT' then
    if not public.is_trusted() then
      new.view_count := 0; new.held := false; new.edited_at := null;
      if new.video_path is not null and ((storage.foldername(new.video_path))[1] is distinct from new.author_id::text
         or not exists (select 1 from storage.objects o where o.bucket_id = 'motion-media' and o.name = new.video_path)) then raise exception 'bad_video'; end if;
      if new.cover_path is not null and ((storage.foldername(new.cover_path))[1] is distinct from new.author_id::text
         or not exists (select 1 from storage.objects o where o.bucket_id = 'public-media' and o.name = new.cover_path)) then raise exception 'bad_cover'; end if;
    end if;
  else
    if not public.is_trusted() then
      if new.author_id is distinct from old.author_id or new.company_id is distinct from old.company_id or new.created_at is distinct from old.created_at
         or new.format is distinct from old.format or new.video_path is distinct from old.video_path or new.quote_of is distinct from old.quote_of
         or new.poll_options is distinct from old.poll_options or new.duration_s is distinct from old.duration_s
         or (new.view_count is distinct from old.view_count and coalesce(current_setting('dedro.post_counter', true), '') <> 'on')
         or (new.held is distinct from old.held and coalesce(current_setting('dedro.post_counter', true), '') <> 'on') then
        raise exception 'not allowed';
      end if;
      if new.cover_path is distinct from old.cover_path and new.cover_path is not null and ((storage.foldername(new.cover_path))[1] is distinct from new.author_id::text
         or not exists (select 1 from storage.objects o where o.bucket_id = 'public-media' and o.name = new.cover_path)) then raise exception 'bad_cover'; end if;
      if new.body is distinct from old.body or new.title is distinct from old.title or new.tags is distinct from old.tags or new.visibility is distinct from old.visibility
         or new.cover_path is distinct from old.cover_path or new.topic is distinct from old.topic or new.image_paths is distinct from old.image_paths then new.edited_at := now(); end if;
    end if;
  end if;
  foreach t in array new.tags loop
    if t !~ '^[a-z0-9_]{2,24}$' then raise exception 'bad_tag'; end if;
  end loop;
  if new.poll_options is not null then
    foreach t in array new.poll_options loop
      if char_length(btrim(t)) not between 1 and 60 then raise exception 'bad_poll'; end if;
    end loop;
  end if;
  return new;
end $$;
create trigger posts_guard before insert or update on public.posts for each row execute function public.guard_post();

-- ---- 2. Video storage: its own bucket, 40 MB per file, only your own folder ----
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('motion-media', 'motion-media', true, 41943040, array['video/mp4','video/webm','video/quicktime'])
on conflict (id) do update set public = true, file_size_limit = 41943040, allowed_mime_types = array['video/mp4','video/webm','video/quicktime'];
create policy "dedro: upload videos into your own folder" on storage.objects for insert to authenticated
  with check (bucket_id = 'motion-media' and (storage.foldername(name))[1] = auth.uid()::text and name !~ '\.\.' and not public.is_guest());
create policy "dedro: delete your own videos" on storage.objects for delete to authenticated
  using (bucket_id = 'motion-media' and (storage.foldername(name))[1] = auth.uid()::text);

-- Real files cannot be deleted from SQL, so a deleted post queues its files; the owner's app removes them (same system as resumes).
alter table public.file_cleanup drop constraint file_cleanup_bucket_check;
alter table public.file_cleanup add constraint file_cleanup_bucket_check check (bucket in ('private-docs','motion-media','public-media'));
create function public.post_files_gone() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if old.video_path is not null then insert into public.file_cleanup (bucket, path, owner_id) values ('motion-media', old.video_path, old.author_id) on conflict (path) do nothing; end if;
  if old.cover_path is not null then insert into public.file_cleanup (bucket, path, owner_id) values ('public-media', old.cover_path, old.author_id) on conflict (path) do nothing; end if;
  return old;
end $$;
create trigger posts_files_gone after delete on public.posts for each row execute function public.post_files_gone();

-- Account deletion also clears the video folder.
create or replace function public.delete_my_account() returns text
language plpgsql security definer set search_path = public, auth, storage as $$
begin
  if auth.uid() is null then return 'sign_in_required'; end if;
  delete from storage.objects where bucket_id in ('public-media', 'private-docs', 'motion-media') and name like auth.uid()::text || '/%';
  delete from auth.users where id = auth.uid();
  return 'ok';
end $$;

-- ---- 3. Follow creators ----
create table public.creator_follows (
  follower_id uuid not null references public.profiles(id) on delete cascade default auth.uid(),
  creator_id  uuid not null references public.profiles(id) on delete cascade,
  created_at  timestamptz not null default now(),
  primary key (follower_id, creator_id),
  check (follower_id <> creator_id)
);
alter table public.creator_follows enable row level security;
create policy "see who you follow" on public.creator_follows for select to authenticated using (follower_id = auth.uid());
create policy "follow a creator" on public.creator_follows for insert to authenticated with check (follower_id = auth.uid());
create policy "unfollow a creator" on public.creator_follows for delete to authenticated using (follower_id = auth.uid());
revoke all on public.creator_follows from anon;
create trigger creator_follows_rate before insert on public.creator_follows for each row execute function public.rate_limit('follower_id', '100', '1 day');
create function public.creator_follower_count(p_creator uuid) returns integer
language sql stable security definer set search_path = public as $$ select count(*)::int from public.creator_follows where creator_id = p_creator $$;
revoke all on function public.creator_follower_count(uuid) from public, anon;
grant execute on function public.creator_follower_count(uuid) to authenticated;

-- ---- 4. Watching: one row per person per post per day. Watch TIME is kept only when the person opted in to personalising. ----
create table public.post_views (
  post_id    uuid not null references public.posts(id) on delete cascade,
  user_id    uuid not null references public.profiles(id) on delete cascade default auth.uid(),
  day        date not null default (now() at time zone 'Asia/Kolkata')::date,
  watched_ms integer not null default 0 check (watched_ms between 0 and 3600000),
  completed  boolean not null default false,
  primary key (post_id, user_id, day)
);
create index on public.post_views (user_id, day desc);
alter table public.post_views enable row level security;
create policy "see your own views" on public.post_views for select to authenticated using (user_id = auth.uid());
revoke all on public.post_views from anon;
revoke insert, update on public.post_views from authenticated;

-- Called by the app when someone watches or opens a post. Never counts the author's own views. Guests do not log anything.
create function public.log_view(p_post uuid, p_ms integer default 0, p_done boolean default false) returns void
language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid(); author uuid; opted boolean; first boolean; ms integer := least(greatest(coalesce(p_ms, 0), 0), 3600000);
begin
  if me is null or public.is_guest() or not public.can_see_post(p_post) then return; end if;
  select author_id into author from public.posts where id = p_post;
  if author is null or author = me then return; end if;
  select coalesce(feed_personalise, false) into opted from public.profiles where id = me;
  first := not exists (select 1 from public.post_views where post_id = p_post and user_id = me);
  insert into public.post_views (post_id, user_id, watched_ms, completed) values (p_post, me, case when opted then ms else 0 end, opted and coalesce(p_done, false))
    on conflict (post_id, user_id, day) do update set watched_ms = greatest(public.post_views.watched_ms, excluded.watched_ms), completed = public.post_views.completed or excluded.completed;
  if first then
    perform set_config('dedro.post_counter', 'on', true);
    update public.posts set view_count = view_count + 1 where id = p_post;
    perform set_config('dedro.post_counter', 'off', true);
  end if;
end $$;
revoke all on function public.log_view(uuid, integer, boolean) from public, anon;
grant execute on function public.log_view(uuid, integer, boolean) to authenticated;

-- ---- 5. Polls (and "compare" posts): one vote each, results are only totals ----
create table public.poll_votes (
  post_id    uuid not null references public.posts(id) on delete cascade,
  user_id    uuid not null references public.profiles(id) on delete cascade default auth.uid(),
  option_idx smallint not null check (option_idx between 0 and 3),
  created_at timestamptz not null default now(),
  primary key (post_id, user_id)
);
alter table public.poll_votes enable row level security;
create policy "see your own vote" on public.poll_votes for select to authenticated using (user_id = auth.uid());
revoke all on public.poll_votes from anon;
revoke insert, update on public.poll_votes from authenticated;

create function public.poll_results(p_post uuid) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare n int; counts jsonb; total int; mine smallint;
begin
  if auth.uid() is null or not public.can_see_post(p_post) then return null; end if;
  select cardinality(poll_options) into n from public.posts where id = p_post;
  if n is null then return null; end if;
  select coalesce(jsonb_agg(coalesce(v.c, 0) order by g.i), '[]'::jsonb) into counts
    from generate_series(0, n - 1) g(i) left join (select option_idx, count(*)::int c from public.poll_votes where post_id = p_post group by 1) v on v.option_idx = g.i;
  select count(*)::int into total from public.poll_votes where post_id = p_post;
  select option_idx into mine from public.poll_votes where post_id = p_post and user_id = auth.uid();
  return jsonb_build_object('counts', counts, 'total', total, 'mine', mine);
end $$;
revoke all on function public.poll_results(uuid) from public, anon;
grant execute on function public.poll_results(uuid) to authenticated;

create function public.vote_poll(p_post uuid, p_option integer) returns jsonb
language plpgsql security definer set search_path = public as $$
declare n int;
begin
  if auth.uid() is null or public.is_guest() then raise exception 'sign_in_required'; end if;
  if not public.can_see_post(p_post) then raise exception 'not allowed'; end if;
  select cardinality(poll_options) into n from public.posts where id = p_post;
  if n is null or p_option is null or p_option < 0 or p_option >= n then raise exception 'bad_option'; end if;
  insert into public.poll_votes (post_id, user_id, option_idx) values (p_post, auth.uid(), p_option) on conflict do nothing;
  return public.poll_results(p_post);
end $$;
revoke all on function public.vote_poll(uuid, integer) from public, anon;
grant execute on function public.vote_poll(uuid, integer) to authenticated;

-- ---- 6. Replies (one level) and the post author can remove comments under their own post ----
alter table public.comments add column parent_id uuid references public.comments(id) on delete cascade;
create function public.guard_comment() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.parent_id is not null and not exists (select 1 from public.comments p where p.id = new.parent_id and p.post_id = new.post_id and p.parent_id is null) then
    raise exception 'bad_reply';
  end if;
  if not public.is_trusted() and not public.can_see_post(new.post_id) then raise exception 'not allowed'; end if;
  return new;
end $$;
create trigger comments_guard before insert on public.comments for each row execute function public.guard_comment();
create policy "post author removes comments" on public.comments for delete to authenticated
  using (exists (select 1 from public.posts x where x.id = comments.post_id and x.author_id = auth.uid()));

-- ---- 7. Moderation: three different people reporting a post holds it for admin review ----
create function public.hold_reported_post() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.target_type = 'post' and (select count(distinct reporter_id) from public.reports where target_type = 'post' and target_id = new.target_id and status = 'open') >= 3 then
    perform set_config('dedro.post_counter', 'on', true);
    update public.posts set held = true where id = new.target_id;
    perform set_config('dedro.post_counter', 'off', true);
  end if;
  return new;
end $$;
create trigger reports_hold_post after insert on public.reports for each row execute function public.hold_reported_post();
create function public.admin_release_post(p_post uuid) returns text
language plpgsql security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'not allowed'; end if;
  perform set_config('dedro.post_counter', 'on', true);
  update public.posts set held = false where id = p_post;
  perform set_config('dedro.post_counter', 'off', true);
  update public.reports set status = 'resolved' where target_type = 'post' and target_id = p_post;
  return 'ok';
end $$;
revoke all on function public.admin_release_post(uuid) from public, anon;
grant execute on function public.admin_release_post(uuid) to authenticated;

-- ---- 8. Creator analytics: only for your own posts ----
create function public.my_post_stats() returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  if auth.uid() is null then raise exception 'sign_in_required'; end if;
  return coalesce((select jsonb_agg(jsonb_build_object(
      'post_id', x.id, 'views', x.view_count,
      'likes', (select count(*) from public.reactions r where r.post_id = x.id),
      'comments', (select count(*) from public.comments c where c.post_id = x.id),
      'saves', (select count(*) from public.bookmarks b where b.post_id = x.id),
      'votes', (select count(*) from public.poll_votes v where v.post_id = x.id),
      'avg_watch_s', (select round(avg(watched_ms) / 1000.0, 1) from public.post_views w where w.post_id = x.id and w.watched_ms > 0),
      'completions', (select count(*) from public.post_views w where w.post_id = x.id and w.completed)
    ) order by x.created_at desc) from (select * from public.posts where author_id = auth.uid() order by created_at desc limit 100) x), '[]'::jsonb);
end $$;
revoke all on function public.my_post_stats() from public, anon;
grant execute on function public.my_post_stats() to authenticated;

-- ---- 9. Guests stay read-only on every new table ----
do $$ declare t text; begin
  for t in select unnest(array['creator_follows','post_views','poll_votes']) loop
    execute format('create policy "guests are read-only (insert)" on public.%I as restrictive for insert to authenticated with check (not public.is_guest())', t);
    execute format('create policy "guests are read-only (update)" on public.%I as restrictive for update to authenticated using (not public.is_guest())', t);
    execute format('create policy "guests are read-only (delete)" on public.%I as restrictive for delete to authenticated using (not public.is_guest())', t);
  end loop;
end $$;

-- ---- 10. Clean-up: watch rows older than 90 days are removed with the other old data ----
create or replace function public.purge_old_data() returns jsonb
language plpgsql security definer set search_path = public, auth as $$
declare g int; n int; t int; s int; v int;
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
  return jsonb_build_object('old_guest_accounts', g, 'old_read_notifications', n, 'old_closed_tickets', t, 'old_screen_time_days', s, 'old_watch_rows', v);
end $$;


-- ---- keep these last two lines ----
notify pgrst, 'reload schema';
insert into public.schema_migrations (version, name) values ('0006', 'feed_pulse_motion');

-- ##### 0007_vault_circle_core_credo.sql #####
-- =============================================================================
-- Migration 0007: vault_circle_core_credo
-- Run once in Supabase > SQL Editor. It keeps all data. Running it twice is refused. Never edit it after it has run anywhere.
-- =============================================================================
do $$ begin
  if to_regclass('public.schema_migrations') is null then
    raise exception 'Run the earlier migrations first: this database has no migration log yet (run supabase/adopt-baseline.sql once).';
  end if;
  if not exists (select 1 from public.schema_migrations where version = '0006') then
    raise exception 'Run the earlier migrations first: this database is not at 0006 yet.';
  end if;
  if exists (select 1 from public.schema_migrations where version = '0007') then
    raise exception 'Migration 0007 was already applied. Nothing was changed.';
  end if;
end $$;

-- ---- your changes go here (use alter table / create function; never drop a table that holds users' data) ----

-- VAULT, CIRCLE, CORE, CREDO. SIP plans (a plan you record, no money moves), profile highlights, exact profile counts.
-- Nothing is dropped. Money is not involved: a SIP contribution is a record in your own investments list.

-- ---- 1. SIP plans: what you plan to invest every month ----
create table public.sip_plans (
  id           uuid primary key default gen_random_uuid(),
  user_id      uuid not null default auth.uid() references public.profiles(id) on delete cascade,
  name         text not null check (char_length(name) between 2 and 80),
  company_id   uuid references public.companies(id) on delete set null,
  category     text not null default 'Mutual fund' check (category in ('Private company','Equity','Mutual fund','Bonds','Commodity','Other')),
  amount       numeric(12,2) not null check (amount > 0 and amount <= 100000000),
  day_of_month int not null default 5 check (day_of_month between 1 and 28),
  active       boolean not null default true,
  started_on   date not null default current_date,
  created_at   timestamptz not null default now()
);
create index sip_plans_user on public.sip_plans (user_id);
alter table public.sip_plans enable row level security;
create policy "own sip plans" on public.sip_plans for all to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
revoke all on public.sip_plans from anon;
create function public.guard_sip() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'INSERT' and (select count(*) from public.sip_plans where user_id = new.user_id) >= 20 then raise exception 'You can keep up to 20 SIP plans'; end if;
  if tg_op = 'UPDATE' and new.user_id <> old.user_id then raise exception 'cannot change the owner'; end if;
  return new;
end $$;
create trigger sip_guard before insert or update on public.sip_plans for each row execute function public.guard_sip();
create trigger sip_plans_rate before insert on public.sip_plans for each row execute function public.rate_limit('user_id', '40', '1 day');

-- Each contribution is a normal row in the person's investments, tagged with its plan.
alter table public.investments add column sip_id uuid references public.sip_plans(id) on delete set null;
create index investments_sip on public.investments (sip_id) where sip_id is not null;
create function public.guard_investment_sip() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.sip_id is not null and not exists (select 1 from public.sip_plans where id = new.sip_id and user_id = new.user_id) then
    raise exception 'that SIP plan is not yours';
  end if;
  return new;
end $$;
create trigger investments_sip_guard before insert or update of sip_id on public.investments for each row execute function public.guard_investment_sip();

-- ---- 2. Profile highlights (CREDO): collections of stories that stay after the 24 hours ----
create table public.highlights (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null default auth.uid() references public.profiles(id) on delete cascade,
  title      text not null check (char_length(btrim(title)) between 1 and 24),
  cover_path text check (cover_path is null or (char_length(cover_path) <= 300 and cover_path !~ '\.\.')),
  created_at timestamptz not null default now()
);
create index highlights_user on public.highlights (user_id, created_at);
create table public.highlight_items (
  id           uuid primary key default gen_random_uuid(),
  highlight_id uuid not null references public.highlights(id) on delete cascade,
  caption      text not null default '' check (char_length(caption) <= 200),
  image_path   text check (image_path is null or (char_length(image_path) <= 300 and image_path !~ '\.\.')),
  created_at   timestamptz not null default now(),
  check (caption <> '' or image_path is not null)
);
create index highlight_items_h on public.highlight_items (highlight_id, created_at);
create function public.owns_highlight(p uuid) returns boolean
language sql stable security definer set search_path = public as $$ select exists (select 1 from public.highlights where id = p and user_id = auth.uid()) $$;
alter table public.highlights enable row level security;
alter table public.highlight_items enable row level security;
create policy "see highlights"          on public.highlights for select to authenticated using (user_id = auth.uid() or not public.i_blocked(user_id));
create policy "add your highlight"      on public.highlights for insert to authenticated with check (user_id = auth.uid());
create policy "edit your highlight"     on public.highlights for update to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy "delete your highlight"   on public.highlights for delete to authenticated using (user_id = auth.uid());
create policy "see highlight items"     on public.highlight_items for select to authenticated using (exists (select 1 from public.highlights h where h.id = highlight_id and (h.user_id = auth.uid() or not public.i_blocked(h.user_id))));
create policy "add highlight items"     on public.highlight_items for insert to authenticated with check (public.owns_highlight(highlight_id));
create policy "edit highlight items"    on public.highlight_items for update to authenticated using (public.owns_highlight(highlight_id)) with check (public.owns_highlight(highlight_id));
create policy "delete highlight items"  on public.highlight_items for delete to authenticated using (public.owns_highlight(highlight_id));
revoke all on public.highlights, public.highlight_items from anon;
create function public.guard_highlight() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'INSERT' and (select count(*) from public.highlights where user_id = new.user_id) >= 12 then raise exception 'You can keep up to 12 highlights'; end if;
  if tg_op = 'UPDATE' and new.user_id <> old.user_id then raise exception 'cannot change the owner'; end if;
  if new.cover_path is not null and left(new.cover_path, 37) <> new.user_id::text || '/' then raise exception 'cover must be in your own folder'; end if;
  new.title := btrim(new.title);
  return new;
end $$;
create trigger highlights_guard before insert or update on public.highlights for each row execute function public.guard_highlight();
create function public.guard_highlight_item() returns trigger
language plpgsql security definer set search_path = public as $$
declare who uuid;
begin
  select user_id into who from public.highlights where id = new.highlight_id;
  if tg_op = 'INSERT' and (select count(*) from public.highlight_items where highlight_id = new.highlight_id) >= 30 then raise exception 'A highlight holds up to 30 items'; end if;
  if tg_op = 'UPDATE' and new.highlight_id <> old.highlight_id then raise exception 'cannot move an item'; end if;
  if new.image_path is not null and left(new.image_path, 37) <> who::text || '/' then raise exception 'image must be in your own folder'; end if;
  return new;
end $$;
create trigger highlight_items_guard before insert or update on public.highlight_items for each row execute function public.guard_highlight_item();
create trigger highlights_rate before insert on public.highlights for each row execute function public.rate_limit('user_id', '30', '1 day');


-- ---- 3. Exact profile counts (CREDO) ----
-- posts: published posts the viewer may see. network: everyone in the person's network (accepted connections plus people who follow their companies, each counted once).
-- connected: only mutually accepted connections. Pending, declined and one-sided follows never count.
create function public.profile_counts(p_user uuid) returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'posts', (select count(*) from public.posts x where x.author_id = p_user and not x.held and (p_user = auth.uid() or public.can_see_post(x.id))),
    'connected', (select count(*) from public.connections k where k.status = 'accepted' and p_user in (k.requester_id, k.addressee_id)),
    'network', (select count(*) from (
        select case when k.requester_id = p_user then k.addressee_id else k.requester_id end as pid
          from public.connections k where k.status = 'accepted' and p_user in (k.requester_id, k.addressee_id)
        union
        select f.user_id from public.follows f join public.companies co on co.id = f.company_id where co.owner_id = p_user and f.user_id <> p_user
      ) n)
  )
$$;
revoke all on function public.profile_counts(uuid) from public, anon;
grant execute on function public.profile_counts(uuid) to authenticated;

-- ---- 4. Guests stay read-only on every new table ----
do $$ declare t text; begin
  for t in select unnest(array['sip_plans','highlights','highlight_items']) loop
    execute format('create policy "guests are read-only (insert)" on public.%I as restrictive for insert to authenticated with check (not public.is_guest())', t);
    execute format('create policy "guests are read-only (update)" on public.%I as restrictive for update to authenticated using (not public.is_guest())', t);
    execute format('create policy "guests are read-only (delete)" on public.%I as restrictive for delete to authenticated using (not public.is_guest())', t);
  end loop;
end $$;



-- ---- keep these last two lines ----
notify pgrst, 'reload schema';
insert into public.schema_migrations (version, name) values ('0007', 'vault_circle_core_credo');

-- ##### 0008_demo_data_support.sql #####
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

-- ##### 0009_multi_venture.sql #####
-- =============================================================================
-- Migration 0009: multi_venture
-- Run once in Supabase > SQL Editor. It keeps all data. Running it twice is refused. Never edit it after it has run anywhere.
-- =============================================================================
do $$ begin
  if to_regclass('public.schema_migrations') is null then
    raise exception 'Run the earlier migrations first: this database has no migration log yet (run supabase/adopt-baseline.sql once).';
  end if;
  if not exists (select 1 from public.schema_migrations where version = '0008') then
    raise exception 'Run the earlier migrations first: this database is not at 0008 yet.';
  end if;
  if exists (select 1 from public.schema_migrations where version = '0009') then
    raise exception 'Migration 0009 was already applied. Nothing was changed.';
  end if;
end $$;


-- =============================================================================
-- MODES AND MULTI-VENTURE
-- One account, three professional modes (user = MEMBER, investor, founder), and many companies per founder.
-- Every company table is already keyed by company_id. This migration adds WHO may work in a company (members and roles),
-- makes the database check that per area (finance, sales, projects, governance, legal, updates, members), and keeps an audit trail.
-- Documents, jobs, campaigns, listings and partnerships stay owner-only for now (files are stored per uploader).
-- =============================================================================

-- ---- 1. Modes a person has switched on. MEMBER is always on. Display and onboarding only; real access is decided by row-level security. ----
alter table public.profiles add column modes text[] not null default '{user}'
  check (modes <@ array['user','investor','founder']::text[] and 'user' = any(modes));
update public.profiles p set modes = array(select distinct m from unnest(p.modes || array[p.account_type]) m where m in ('user','investor','founder'))
  where p.account_type in ('investor','founder');
update public.profiles p set modes = array(select distinct m from unnest(p.modes || array['founder']) m)
  where exists (select 1 from public.companies c where c.owner_id = p.id);

alter table public.investor_profiles add column category text not null default ''
  check (category in ('', 'individual', 'angel', 'vc', 'pe', 'institutional', 'family_office', 'corporate', 'other'));

-- ---- 2. More company facts, and the group structure (parent, subsidiary, branch, unit, sister, associated). ----
alter table public.companies
  add column legal_name text not null default '' check (char_length(legal_name) <= 120),
  add column country text not null default '' check (char_length(country) <= 60),
  add column address text not null default '' check (char_length(address) <= 200),
  add column registration_no text not null default '' check (char_length(registration_no) <= 60),
  add column parent_company_id uuid references public.companies(id) on delete set null,
  add column relation text check (relation in ('subsidiary', 'branch', 'unit', 'sister', 'associated')),
  add column archived_at timestamptz,
  add constraint company_relation_pair check ((parent_company_id is null) = (relation is null)),
  add constraint company_not_own_parent check (parent_company_id is distinct from id);
create index on public.companies (parent_company_id) where parent_company_id is not null;

-- ---- 3. Who works in which company, and in what role. ----
create function public.valid_areas(a text[]) returns boolean
language sql immutable as $$
  select cardinality(a) <= 14 and not exists (select 1 from unnest(a) x where x !~ '^(finance|sales|projects|governance|legal|updates|members):(r|rw)$');
$$;

create table public.company_members (
  company_id    uuid not null references public.companies(id) on delete cascade,
  user_id       uuid not null references public.profiles(id) on delete cascade,
  role          text not null check (role in ('owner', 'director', 'admin', 'finance', 'hr', 'dept_head', 'employee', 'accountant', 'consultant', 'custom')),
  areas         text[] not null default '{}' check (public.valid_areas(areas)),   -- only used by the custom role, e.g. {finance:r,projects:rw}
  title         text not null default '' check (char_length(title) <= 60),
  ownership_pct numeric(5,2) check (ownership_pct between 0 and 100),             -- stated by the person; shown only on verified companies
  status        text not null default 'active' check (status in ('invited', 'requested', 'active', 'removed')),
  invited_by    uuid references public.profiles(id) on delete set null,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now(),
  primary key (company_id, user_id)
);
create index on public.company_members (user_id, status);

-- What a role may do. 'r' is read, 'rw' is read and change. Owner, director and admin can do everything in the company.
create function public.role_allows(p_role text, p_areas text[], p_area text, p_lvl text) returns boolean
language sql immutable set search_path = public as $$
  select case
    when p_role in ('owner', 'director', 'admin') then true
    when p_role = 'finance'    then (p_area = 'finance') or (p_area in ('sales', 'projects') and p_lvl = 'r')
    when p_role = 'dept_head'  then p_area in ('projects', 'sales')
    when p_role = 'hr'         then p_area = 'projects' and p_lvl = 'r'
    when p_role = 'employee'   then p_area = 'projects' and p_lvl = 'r'
    when p_role = 'accountant' then p_area = 'finance' and p_lvl = 'r'
    when p_role = 'consultant' then p_area = 'projects' and p_lvl = 'r'
    when p_role = 'custom'     then (p_area || ':rw') = any(p_areas) or (p_lvl = 'r' and (p_area || ':r') = any(p_areas))
    else false end;
$$;

-- The one question every company policy asks. The owner always can; others only through an active membership.
create function public.company_can(p uuid, p_area text, p_lvl text default 'r') returns boolean
language sql stable security definer set search_path = public as $$
  select auth.uid() is not null and (
    exists (select 1 from public.companies c where c.id = p and c.owner_id = auth.uid())
    or exists (select 1 from public.company_members m where m.company_id = p and m.user_id = auth.uid() and m.status = 'active'
               and public.role_allows(m.role, m.areas, p_area, p_lvl)));
$$;
create function public.is_company_member(p uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select auth.uid() is not null and (
    exists (select 1 from public.companies c where c.id = p and c.owner_id = auth.uid())
    or exists (select 1 from public.company_members m where m.company_id = p and m.user_id = auth.uid() and m.status = 'active'));
$$;

-- Every new company gets its owner as the first member.
create function public.company_owner_member() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into public.company_members (company_id, user_id, role, status, title) values (new.id, new.owner_id, 'owner', 'active', 'Owner')
  on conflict do nothing;
  update public.profiles set modes = array(select distinct m from unnest(modes || array['founder']) m) where id = new.owner_id;
  return new;
end $$;
create trigger companies_owner_member after insert on public.companies for each row execute function public.company_owner_member();
insert into public.company_members (company_id, user_id, role, status, title)
  select id, owner_id, 'owner', 'active', 'Owner' from public.companies on conflict do nothing;

alter table public.company_members enable row level security;
-- You see your own memberships; people who manage members see the whole team. Nobody writes directly: changes go through the functions below.
create policy "see your memberships and your team" on public.company_members for select to authenticated
  using (user_id = auth.uid() or public.company_can(company_id, 'members', 'r'));

-- ---- 4. Audit trail. Written only by triggers and functions, never by the app. Kept even if a company is deleted. ----
create table public.company_audit (
  id         bigint generated always as identity primary key,
  company_id uuid not null,
  actor      uuid,
  action     text not null check (char_length(action) <= 60),
  subject    text not null default '' check (char_length(subject) <= 120),
  detail     jsonb not null default '{}',
  created_at timestamptz not null default now()
);
create index on public.company_audit (company_id, created_at desc);
alter table public.company_audit enable row level security;
create policy "managers read the audit trail" on public.company_audit for select to authenticated using (public.company_can(company_id, 'members', 'r'));

create function public.audit_company_row() returns trigger
language plpgsql security definer set search_path = public as $$
declare cid uuid; rid text;
begin
  if tg_op = 'DELETE' then cid := old.company_id; rid := old.id::text; else cid := new.company_id; rid := new.id::text; end if;
  insert into public.company_audit (company_id, actor, action, subject) values (cid, auth.uid(), tg_table_name || '.' || lower(tg_op), rid);
  return null;
end $$;
create trigger ledger_audit    after insert or update or delete on public.ledger       for each row execute function public.audit_company_row();
create trigger invoices_audit  after insert or update or delete on public.invoices     for each row execute function public.audit_company_row();
create trigger cap_audit       after insert or update or delete on public.cap_holders  for each row execute function public.audit_company_row();
create trigger legal_audit     after insert or update or delete on public.legal_items  for each row execute function public.audit_company_row();
create trigger documents_audit after insert or update or delete on public.documents    for each row execute function public.audit_company_row();

create function public.audit_company() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'INSERT' then
    insert into public.company_audit (company_id, actor, action, subject) values (new.id, auth.uid(), 'company.create', new.name);
  elsif new.archived_at is distinct from old.archived_at then
    insert into public.company_audit (company_id, actor, action, subject) values (new.id, auth.uid(), case when new.archived_at is null then 'company.restore' else 'company.archive' end, new.name);
  elsif new.parent_company_id is distinct from old.parent_company_id or new.relation is distinct from old.relation then
    insert into public.company_audit (company_id, actor, action, subject, detail) values (new.id, auth.uid(), 'company.structure', coalesce(new.relation, 'none'), jsonb_build_object('parent', new.parent_company_id));
  elsif new.name is distinct from old.name or new.legal_name is distinct from old.legal_name or new.registration_no is distinct from old.registration_no then
    insert into public.company_audit (company_id, actor, action, subject) values (new.id, auth.uid(), 'company.details', new.name);
  end if;
  return null;
end $$;
create trigger companies_audit after insert or update on public.companies for each row execute function public.audit_company();

-- ---- 5. Group structure rules: a parent must be a company you own, and the chain may not loop. ----
create function public.guard_company_structure() returns trigger
language plpgsql set search_path = public as $$
declare cur uuid; hops int := 0;
begin
  if new.parent_company_id is null or (tg_op = 'UPDATE' and new.parent_company_id is not distinct from old.parent_company_id) then return new; end if;
  if not public.is_trusted() and not exists (select 1 from public.companies p where p.id = new.parent_company_id and p.owner_id = auth.uid()) then
    raise exception 'You can only attach a company to a parent you own';
  end if;
  cur := new.parent_company_id;
  while cur is not null and hops < 20 loop
    if cur = new.id then raise exception 'A company cannot sit under itself'; end if;
    select parent_company_id into cur from public.companies where id = cur;
    hops := hops + 1;
  end loop;
  return new;
end $$;
create trigger companies_structure before insert or update on public.companies for each row execute function public.guard_company_structure();

-- One person cannot register the same company name twice. Different people can: the join flow below warns them first.
create function public.guard_company_duplicate() returns trigger
language plpgsql set search_path = public as $$
begin
  if not public.is_trusted() and exists (select 1 from public.companies c where c.owner_id = new.owner_id
     and lower(regexp_replace(c.name, '[^a-zA-Z0-9]', '', 'g')) = lower(regexp_replace(new.name, '[^a-zA-Z0-9]', '', 'g'))) then
    raise exception 'You already have a company with this name';
  end if;
  return new;
end $$;
create trigger companies_duplicate before insert on public.companies for each row execute function public.guard_company_duplicate();

-- ---- 6. Your pins and recents. ----
create table public.company_prefs (
  user_id        uuid not null default auth.uid() references public.profiles(id) on delete cascade,
  company_id     uuid not null references public.companies(id) on delete cascade,
  pinned         boolean not null default false,
  last_opened_at timestamptz not null default now(),
  primary key (user_id, company_id)
);
alter table public.company_prefs enable row level security;
create policy "read own prefs"   on public.company_prefs for select to authenticated using (user_id = auth.uid());
create policy "add own prefs"    on public.company_prefs for insert to authenticated with check (user_id = auth.uid() and public.is_company_member(company_id));
create policy "edit own prefs"   on public.company_prefs for update to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid() and public.is_company_member(company_id));
create policy "delete own prefs" on public.company_prefs for delete to authenticated using (user_id = auth.uid());

-- ---- 7. Move the company tables from "owner only" to "the right role for that area". ----
-- Sales (CRM)
drop policy "owner reads contacts" on public.crm_contacts;  drop policy "owner adds contacts" on public.crm_contacts;
drop policy "owner edits contacts" on public.crm_contacts;  drop policy "owner deletes contacts" on public.crm_contacts;
create policy "reads contacts"   on public.crm_contacts for select to authenticated using (public.company_can(company_id, 'sales', 'r'));
create policy "adds contacts"    on public.crm_contacts for insert to authenticated with check (public.company_can(company_id, 'sales', 'rw') and created_by = auth.uid() and not public.is_guest());
create policy "edits contacts"   on public.crm_contacts for update to authenticated using (public.company_can(company_id, 'sales', 'rw')) with check (public.company_can(company_id, 'sales', 'rw'));
create policy "deletes contacts" on public.crm_contacts for delete to authenticated using (public.company_can(company_id, 'sales', 'rw'));
-- Finance (ledger and invoices)
drop policy "owner reads ledger" on public.ledger;  drop policy "owner adds ledger" on public.ledger;
drop policy "owner edits ledger" on public.ledger;  drop policy "owner deletes ledger" on public.ledger;
create policy "reads ledger"   on public.ledger for select to authenticated using (public.company_can(company_id, 'finance', 'r'));
create policy "adds ledger"    on public.ledger for insert to authenticated with check (public.company_can(company_id, 'finance', 'rw') and created_by = auth.uid() and not public.is_guest());
create policy "edits ledger"   on public.ledger for update to authenticated using (public.company_can(company_id, 'finance', 'rw')) with check (public.company_can(company_id, 'finance', 'rw'));
create policy "deletes ledger" on public.ledger for delete to authenticated using (public.company_can(company_id, 'finance', 'rw') and invoice_id is null);
drop policy "owner reads invoices" on public.invoices;  drop policy "owner adds invoices" on public.invoices;
drop policy "owner edits invoices" on public.invoices;  drop policy "owner deletes drafts" on public.invoices;
create policy "reads invoices"  on public.invoices for select to authenticated using (public.company_can(company_id, 'finance', 'r'));
create policy "adds invoices"   on public.invoices for insert to authenticated with check (public.company_can(company_id, 'finance', 'rw') and created_by = auth.uid() and not public.is_guest());
create policy "edits invoices"  on public.invoices for update to authenticated using (public.company_can(company_id, 'finance', 'rw')) with check (public.company_can(company_id, 'finance', 'rw'));
create policy "deletes drafts"  on public.invoices for delete to authenticated using (public.company_can(company_id, 'finance', 'rw') and status = 'draft');
-- Projects and tasks
drop policy "owner reads projects" on public.projects;  drop policy "owner adds projects" on public.projects;
drop policy "owner edits projects" on public.projects;  drop policy "owner deletes projects" on public.projects;
create policy "reads projects"   on public.projects for select to authenticated using (public.company_can(company_id, 'projects', 'r'));
create policy "adds projects"    on public.projects for insert to authenticated with check (public.company_can(company_id, 'projects', 'rw') and created_by = auth.uid() and not public.is_guest());
create policy "edits projects"   on public.projects for update to authenticated using (public.company_can(company_id, 'projects', 'rw')) with check (public.company_can(company_id, 'projects', 'rw'));
create policy "deletes projects" on public.projects for delete to authenticated using (public.company_can(company_id, 'projects', 'rw'));
drop policy "owner reads tasks" on public.tasks;  drop policy "owner adds tasks" on public.tasks;
drop policy "owner edits tasks" on public.tasks;  drop policy "owner deletes tasks" on public.tasks;
create policy "reads tasks"   on public.tasks for select to authenticated using (public.company_can(company_id, 'projects', 'r'));
create policy "adds tasks"    on public.tasks for insert to authenticated with check (public.company_can(company_id, 'projects', 'rw') and created_by = auth.uid() and not public.is_guest());
create policy "edits tasks"   on public.tasks for update to authenticated using (public.company_can(company_id, 'projects', 'rw')) with check (public.company_can(company_id, 'projects', 'rw'));
create policy "deletes tasks" on public.tasks for delete to authenticated using (public.company_can(company_id, 'projects', 'rw'));
-- Ownership (cap table) and legal
drop policy "owner reads cap" on public.cap_holders;  drop policy "owner adds cap" on public.cap_holders;
drop policy "owner edits cap" on public.cap_holders;  drop policy "owner deletes cap" on public.cap_holders;
create policy "reads cap"   on public.cap_holders for select to authenticated using (public.company_can(company_id, 'governance', 'r'));
create policy "adds cap"    on public.cap_holders for insert to authenticated with check (public.company_can(company_id, 'governance', 'rw') and created_by = auth.uid() and not public.is_guest());
create policy "edits cap"   on public.cap_holders for update to authenticated using (public.company_can(company_id, 'governance', 'rw')) with check (public.company_can(company_id, 'governance', 'rw'));
create policy "deletes cap" on public.cap_holders for delete to authenticated using (public.company_can(company_id, 'governance', 'rw'));
drop policy "owner reads legal" on public.legal_items;  drop policy "owner adds legal" on public.legal_items;
drop policy "owner edits legal" on public.legal_items;  drop policy "owner deletes legal" on public.legal_items;
create policy "reads legal"   on public.legal_items for select to authenticated using (public.company_can(company_id, 'legal', 'r'));
create policy "adds legal"    on public.legal_items for insert to authenticated with check (public.company_can(company_id, 'legal', 'rw') and created_by = auth.uid() and not public.is_guest());
create policy "edits legal"   on public.legal_items for update to authenticated using (public.company_can(company_id, 'legal', 'rw')) with check (public.company_can(company_id, 'legal', 'rw'));
create policy "deletes legal" on public.legal_items for delete to authenticated using (public.company_can(company_id, 'legal', 'rw'));
-- Investor updates: writing needs the 'updates' area; investors who showed interest still read them.
drop policy "read updates" on public.company_updates;  drop policy "owner posts updates" on public.company_updates;
drop policy "owner edits updates" on public.company_updates;  drop policy "owner deletes updates" on public.company_updates;
create policy "read updates"         on public.company_updates for select to authenticated using (public.company_can(company_id, 'updates', 'r') or public.has_interest(company_id));
create policy "team posts updates"   on public.company_updates for insert to authenticated with check (public.company_can(company_id, 'updates', 'rw') and created_by = auth.uid() and not public.is_guest());
create policy "team edits updates"   on public.company_updates for update to authenticated using (public.company_can(company_id, 'updates', 'rw')) with check (public.company_can(company_id, 'updates', 'rw'));
create policy "team deletes updates" on public.company_updates for delete to authenticated using (public.company_can(company_id, 'updates', 'rw'));

-- ---- 8. Functions the app calls. All check who is asking; none trust the app. ----
create function public.activate_mode(p_mode text, p_category text default '') returns text
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null or public.is_guest() then return 'Create an account first'; end if;
  if p_mode not in ('investor', 'founder') then return 'Unknown mode'; end if;
  if p_mode = 'investor' then
    if p_category not in ('', 'individual', 'angel', 'vc', 'pe', 'institutional', 'family_office', 'corporate', 'other') then return 'Unknown investor category'; end if;
    insert into public.investor_profiles (user_id, category) values (auth.uid(), p_category)
      on conflict (user_id) do update set category = case when excluded.category = '' then public.investor_profiles.category else excluded.category end, updated_at = now();
  end if;
  update public.profiles set modes = array(select distinct m from unnest(modes || array[p_mode]) m) where id = auth.uid();
  return 'ok';
end $$;

-- Companies you can open: ones you own and ones you are an active member of, with your role. Pending companies are visible to their team here.
create function public.my_companies() returns table (
  id uuid, name text, tagline text, industry text, city text, country text, logo_path text, status text, verified boolean,
  archived_at timestamptz, parent_company_id uuid, relation text, role text, title text, ownership_pct numeric, is_owner boolean,
  pinned boolean, last_opened_at timestamptz, areas text[])
language sql stable security definer set search_path = public as $$
  select c.id, c.name, c.tagline, c.industry, c.city, c.country, c.logo_path, c.status, c.verified, c.archived_at, c.parent_company_id, c.relation,
         m.role, m.title, case when c.verified then m.ownership_pct else null end, c.owner_id = auth.uid(),
         coalesce(p.pinned, false), p.last_opened_at, m.areas
  from public.company_members m
  join public.companies c on c.id = m.company_id
  left join public.company_prefs p on p.company_id = c.id and p.user_id = auth.uid()
  where m.user_id = auth.uid() and m.status = 'active'
  order by coalesce(p.pinned, false) desc, p.last_opened_at desc nulls last, c.created_at;
$$;

-- Does a company like this already exist? Used before creating one, so the person can ask to join instead.
create function public.find_similar_companies(p_name text) returns table (id uuid, name text, city text, verified boolean, mine boolean)
language sql stable security definer set search_path = public as $$
  select c.id, c.name, c.city, c.verified, public.is_company_member(c.id)
  from public.companies c
  where auth.uid() is not null and length(regexp_replace(p_name, '[^a-zA-Z0-9]', '', 'g')) >= 3
    and (c.status = 'approved' or public.is_company_member(c.id))
    and (lower(regexp_replace(c.name, '[^a-zA-Z0-9]', '', 'g')) = lower(regexp_replace(p_name, '[^a-zA-Z0-9]', '', 'g'))
      or lower(c.name) like lower(left(trim(p_name), 40)) || '%')
  order by c.verified desc, c.name limit 5;
$$;

-- Ask to join a public company. The owner or an admin decides.
create function public.request_company_access(p_company uuid, p_role text default 'employee', p_title text default '') returns text
language plpgsql security definer set search_path = public as $$
declare co public.companies; cur public.company_members;
begin
  if auth.uid() is null or public.is_guest() then return 'Create an account first'; end if;
  if p_role not in ('employee', 'consultant', 'accountant', 'dept_head', 'finance', 'hr') then return 'Choose a working role. Director and admin roles are granted by the owner'; end if;
  select * into co from public.companies where id = p_company and status = 'approved';
  if not found then return 'Company not found'; end if;
  select * into cur from public.company_members where company_id = p_company and user_id = auth.uid();
  if found and cur.status = 'active' then return 'You are already on this team'; end if;
  if found and cur.status = 'invited' then return 'You already have an invitation: accept it instead'; end if;
  insert into public.company_members (company_id, user_id, role, title, status) values (p_company, auth.uid(), p_role, left(coalesce(p_title, ''), 60), 'requested')
    on conflict (company_id, user_id) do update set role = excluded.role, title = excluded.title, status = 'requested', updated_at = now();
  perform public.notify(co.owner_id, 'business', 'Access request for ' || co.name, 'Someone asked to join your team. Open Team and access to decide.', '/team');
  insert into public.company_audit (company_id, actor, action, subject) values (p_company, auth.uid(), 'member.request', p_role);
  return 'ok';
end $$;

-- Owner, director or admin invites a person. Only the owner can hand out director or admin.
create function public.invite_company_member(p_company uuid, p_user uuid, p_role text, p_areas text[] default '{}', p_title text default '') returns text
language plpgsql security definer set search_path = public as $$
declare co public.companies; cur public.company_members;
begin
  if auth.uid() is null or public.is_guest() then return 'Create an account first'; end if;
  if not public.company_can(p_company, 'members', 'rw') then return 'Not allowed'; end if;
  if p_role not in ('director', 'admin', 'finance', 'hr', 'dept_head', 'employee', 'accountant', 'consultant', 'custom') then return 'Unknown role'; end if;
  select * into co from public.companies where id = p_company;
  if not found then return 'Company not found'; end if;
  if p_role in ('director', 'admin') and co.owner_id <> auth.uid() then return 'Only the owner can grant this role'; end if;
  if not public.valid_areas(coalesce(p_areas, '{}')) then return 'Unknown access area'; end if;
  if p_role = 'custom' and cardinality(coalesce(p_areas, '{}')) = 0 then return 'Pick at least one area for a custom role'; end if;
  if p_user = co.owner_id then return 'The owner is already on the team'; end if;
  if not exists (select 1 from public.profiles where id = p_user) then return 'Person not found'; end if;
  select * into cur from public.company_members where company_id = p_company and user_id = p_user;
  if found and cur.status = 'active' then return 'Already on the team: change their role instead'; end if;
  insert into public.company_members (company_id, user_id, role, areas, title, status, invited_by) values (p_company, p_user, p_role, case when p_role = 'custom' then p_areas else '{}' end, left(coalesce(p_title, ''), 60), 'invited', auth.uid())
    on conflict (company_id, user_id) do update set role = excluded.role, areas = excluded.areas, title = excluded.title, status = 'invited', invited_by = auth.uid(), updated_at = now();
  perform public.notify(p_user, 'business', 'Invitation to ' || co.name, 'You were invited to join the team as ' || p_role || '.', '/add-business');
  insert into public.company_audit (company_id, actor, action, subject, detail) values (p_company, auth.uid(), 'member.invite', p_role, jsonb_build_object('user', p_user));
  return 'ok';
end $$;

-- The invited person accepts or declines.
create function public.accept_company_invite(p_company uuid, p_accept boolean) returns text
language plpgsql security definer set search_path = public as $$
declare cur public.company_members;
begin
  if auth.uid() is null then return 'Sign in first'; end if;
  select * into cur from public.company_members where company_id = p_company and user_id = auth.uid() and status = 'invited';
  if not found then return 'No invitation found'; end if;
  update public.company_members set status = case when p_accept then 'active' else 'removed' end, updated_at = now() where company_id = p_company and user_id = auth.uid();
  if p_accept then update public.profiles set modes = array(select distinct m from unnest(modes || array['founder']) m) where id = auth.uid(); end if;
  insert into public.company_audit (company_id, actor, action, subject) values (p_company, auth.uid(), case when p_accept then 'member.accept' else 'member.decline' end, cur.role);
  return 'ok';
end $$;

-- A manager answers an access request.
create function public.respond_company_access(p_company uuid, p_user uuid, p_accept boolean, p_role text default null) returns text
language plpgsql security definer set search_path = public as $$
declare co public.companies; cur public.company_members; r text;
begin
  if not public.company_can(p_company, 'members', 'rw') then return 'Not allowed'; end if;
  select * into co from public.companies where id = p_company;
  select * into cur from public.company_members where company_id = p_company and user_id = p_user and status = 'requested';
  if not found then return 'No request found'; end if;
  r := coalesce(p_role, cur.role);
  if r not in ('director', 'admin', 'finance', 'hr', 'dept_head', 'employee', 'accountant', 'consultant') then return 'Unknown role'; end if;
  if r in ('director', 'admin') and co.owner_id <> auth.uid() then return 'Only the owner can grant this role'; end if;
  update public.company_members set status = case when p_accept then 'active' else 'removed' end, role = r, updated_at = now() where company_id = p_company and user_id = p_user;
  if p_accept then update public.profiles set modes = array(select distinct m from unnest(modes || array['founder']) m) where id = p_user; end if;
  perform public.notify(p_user, 'business', case when p_accept then 'You joined ' else 'Request declined: ' end || co.name, '', '/venture');
  insert into public.company_audit (company_id, actor, action, subject, detail) values (p_company, auth.uid(), case when p_accept then 'member.approve' else 'member.reject' end, r, jsonb_build_object('user', p_user));
  return 'ok';
end $$;

-- Change a role, or remove someone (or leave yourself). The owner's row can never change.
create function public.set_company_member(p_company uuid, p_user uuid, p_role text default null, p_areas text[] default null, p_title text default null, p_remove boolean default false) returns text
language plpgsql security definer set search_path = public as $$
declare co public.companies; cur public.company_members;
begin
  if auth.uid() is null then return 'Sign in first'; end if;
  select * into co from public.companies where id = p_company;
  if not found then return 'Company not found'; end if;
  if p_user = co.owner_id then return 'The owner cannot be changed'; end if;
  select * into cur from public.company_members where company_id = p_company and user_id = p_user and status = 'active';
  if not found then return 'Not on the team'; end if;
  if p_remove and p_user = auth.uid() then
    update public.company_members set status = 'removed', updated_at = now() where company_id = p_company and user_id = p_user;
    insert into public.company_audit (company_id, actor, action, subject) values (p_company, auth.uid(), 'member.leave', cur.role);
    return 'ok';
  end if;
  if not public.company_can(p_company, 'members', 'rw') then return 'Not allowed'; end if;
  if cur.role in ('director', 'admin') and co.owner_id <> auth.uid() then return 'Only the owner can change a director or admin'; end if;
  if p_remove then
    update public.company_members set status = 'removed', updated_at = now() where company_id = p_company and user_id = p_user;
    insert into public.company_audit (company_id, actor, action, subject, detail) values (p_company, auth.uid(), 'member.remove', cur.role, jsonb_build_object('user', p_user));
    return 'ok';
  end if;
  if p_role is not null then
    if p_role not in ('director', 'admin', 'finance', 'hr', 'dept_head', 'employee', 'accountant', 'consultant', 'custom') then return 'Unknown role'; end if;
    if p_role in ('director', 'admin') and co.owner_id <> auth.uid() then return 'Only the owner can grant this role'; end if;
  end if;
  if p_areas is not null and not public.valid_areas(p_areas) then return 'Unknown access area'; end if;
  update public.company_members set role = coalesce(p_role, role),
      areas = case when coalesce(p_role, role) = 'custom' then coalesce(p_areas, areas) else '{}' end,
      title = left(coalesce(p_title, title), 60), updated_at = now()
    where company_id = p_company and user_id = p_user;
  insert into public.company_audit (company_id, actor, action, subject, detail) values (p_company, auth.uid(), 'member.role', coalesce(p_role, cur.role), jsonb_build_object('user', p_user));
  return 'ok';
end $$;

-- People waiting on a decision, for the owner or admin screen.
create function public.company_team(p_company uuid) returns table (user_id uuid, full_name text, username text, role text, title text, areas text[], status text, ownership_pct numeric)
language sql stable security definer set search_path = public as $$
  select m.user_id, p.full_name, p.username, m.role, m.title, m.areas, m.status, m.ownership_pct
  from public.company_members m join public.profiles p on p.id = m.user_id
  where m.company_id = p_company and m.status <> 'removed' and public.company_can(p_company, 'members', 'r')
  order by case m.role when 'owner' then 0 else 1 end, p.full_name;
$$;

-- Numbers for the founder's command centre and the group view. One row per company, so every figure keeps its source company.
-- A figure is null when your role does not include that area. Amounts are rupees (DEDRO has one currency today).
create function public.venture_summary(p_from date default null, p_to date default null) returns table (
  company_id uuid, income numeric, expense numeric, receivable numeric, pipeline numeric, projects_active int, tasks_open int, tasks_overdue int, team int)
language sql stable security definer set search_path = public as $$
  select c.id,
    case when public.company_can(c.id, 'finance', 'r') then (select coalesce(sum(l.amount_rupees), 0) from public.ledger l where l.company_id = c.id and l.kind = 'income'  and (p_from is null or l.on_date >= p_from) and (p_to is null or l.on_date <= p_to)) end,
    case when public.company_can(c.id, 'finance', 'r') then (select coalesce(sum(l.amount_rupees), 0) from public.ledger l where l.company_id = c.id and l.kind = 'expense' and (p_from is null or l.on_date >= p_from) and (p_to is null or l.on_date <= p_to)) end,
    case when public.company_can(c.id, 'finance', 'r') then (select coalesce(sum(i.amount_rupees), 0) from public.invoices i where i.company_id = c.id and i.status = 'sent') end,
    case when public.company_can(c.id, 'sales', 'r') then (select coalesce(sum(k.value_rupees), 0) from public.crm_contacts k where k.company_id = c.id and k.stage in ('lead', 'contacted', 'proposal')) end,
    case when public.company_can(c.id, 'projects', 'r') then (select count(*)::int from public.projects x where x.company_id = c.id and x.status = 'active') end,
    case when public.company_can(c.id, 'projects', 'r') then (select count(*)::int from public.tasks t where t.company_id = c.id and t.status <> 'done') end,
    case when public.company_can(c.id, 'projects', 'r') then (select count(*)::int from public.tasks t where t.company_id = c.id and t.status <> 'done' and t.due_on < current_date) end,
    (select count(*)::int from public.company_members m where m.company_id = c.id and m.status = 'active')
  from public.companies c
  where public.is_company_member(c.id) and c.archived_at is null;
$$;


-- Your own job title and stated ownership in a company. Shown to others only once the company is verified.
create function public.set_my_company_profile(p_company uuid, p_title text default null, p_pct numeric default null) returns text
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null or public.is_guest() then return 'Create an account first'; end if;
  if p_pct is not null and (p_pct < 0 or p_pct > 100) then return 'Ownership must be between 0 and 100'; end if;
  update public.company_members set title = left(coalesce(p_title, title), 60), ownership_pct = coalesce(p_pct, ownership_pct), updated_at = now()
    where company_id = p_company and user_id = auth.uid() and status = 'active';
  if not found then return 'Not on the team'; end if;
  return 'ok';
end $$;

-- Invitations sent to you and requests you made that are still waiting. Pending companies are not visible by themselves, so this reads them safely.
create function public.my_invitations() returns table (company_id uuid, name text, role text, title text, status text, invited_by_name text, created_at timestamptz)
language sql stable security definer set search_path = public as $$
  select m.company_id, c.name, m.role, m.title, m.status, p.full_name, m.created_at
  from public.company_members m
  join public.companies c on c.id = m.company_id
  left join public.profiles p on p.id = m.invited_by
  where m.user_id = auth.uid() and m.status in ('invited', 'requested')
  order by m.created_at desc;
$$;

-- ---- 9. Who may call what. Signed-out visitors can call none of it. ----
revoke all on function public.valid_areas(text[]), public.role_allows(text, text[], text, text), public.company_can(uuid, text, text), public.is_company_member(uuid),
  public.activate_mode(text, text), public.my_companies(), public.find_similar_companies(text), public.request_company_access(uuid, text, text),
  public.invite_company_member(uuid, uuid, text, text[], text), public.accept_company_invite(uuid, boolean), public.respond_company_access(uuid, uuid, boolean, text),
  public.set_company_member(uuid, uuid, text, text[], text, boolean), public.company_team(uuid), public.venture_summary(date, date),
  public.set_my_company_profile(uuid, text, numeric), public.my_invitations(),
  public.company_owner_member(), public.audit_company_row(), public.audit_company(), public.guard_company_structure(), public.guard_company_duplicate() from public, anon;
grant execute on function public.company_can(uuid, text, text), public.is_company_member(uuid), public.valid_areas(text[]),
  public.activate_mode(text, text), public.my_companies(), public.find_similar_companies(text), public.request_company_access(uuid, text, text),
  public.invite_company_member(uuid, uuid, text, text[], text), public.accept_company_invite(uuid, boolean), public.respond_company_access(uuid, uuid, boolean, text),
  public.set_company_member(uuid, uuid, text, text[], text, boolean), public.company_team(uuid), public.venture_summary(date, date),
  public.set_my_company_profile(uuid, text, numeric), public.my_invitations() to authenticated;

-- Signed-out visitors get no access to the new tables.
revoke all on public.company_members, public.company_audit, public.company_prefs from anon;

-- Guests stay read-only on the new tables too (same rule as every other table).
do $$ declare t text; begin
  foreach t in array array['company_members','company_audit','company_prefs'] loop
    execute format('create policy "guests are read-only (insert)" on public.%I as restrictive for insert to authenticated with check (not public.is_guest())', t);
    execute format('create policy "guests are read-only (update)" on public.%I as restrictive for update to authenticated using (not public.is_guest())', t);
    execute format('create policy "guests are read-only (delete)" on public.%I as restrictive for delete to authenticated using (not public.is_guest())', t);
  end loop;
end $$;

-- ---- keep these last two lines ----
notify pgrst, 'reload schema';
insert into public.schema_migrations (version, name) values ('0009', 'multi_venture');

-- ##### 0010_investor_workspace.sql #####
-- =============================================================================
-- Migration 0010: investor_workspace
-- Run once in Supabase > SQL Editor. It keeps all data. Running it twice is refused. Never edit it after it has run anywhere.
-- =============================================================================
do $$ begin
  if to_regclass('public.schema_migrations') is null then
    raise exception 'Run the earlier migrations first: this database has no migration log yet (run supabase/adopt-baseline.sql once).';
  end if;
  if not exists (select 1 from public.schema_migrations where version = '0009') then
    raise exception 'Run the earlier migrations first: this database is not at 0009 yet.';
  end if;
  if exists (select 1 from public.schema_migrations where version = '0010') then
    raise exception 'Migration 0010 was already applied. Nothing was changed.';
  end if;
end $$;

-- ---- Investor workspace: portfolios, income and cash flows, research notes, deal notes and history ----

-- =============================================================================
-- A. Portfolios. An investor can keep several; each has optional target mix for rebalancing.
-- =============================================================================
create table public.portfolios (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null default auth.uid() references public.profiles(id) on delete cascade,
  name       text not null check (char_length(name) between 2 and 60),
  kind       text not null default 'personal' check (kind in ('personal','family','institutional','other')),
  note       text not null default '' check (char_length(note) <= 500),
  targets    jsonb not null default '{}'::jsonb check (jsonb_typeof(targets) = 'object'),
  created_at timestamptz not null default now(),
  unique (user_id, name)
);
create function public.guard_portfolio() returns trigger
language plpgsql set search_path = public as $$
declare k text; v jsonb; tot numeric := 0;
begin
  if tg_op = 'INSERT' and (select count(*) from public.portfolios where user_id = new.user_id) >= 10 then
    raise exception 'You can keep up to 10 portfolios';
  end if;
  if tg_op = 'UPDATE' and new.user_id <> old.user_id then raise exception 'not allowed'; end if;
  for k, v in select * from jsonb_each(new.targets) loop
    if k not in ('Private company','Equity','Mutual fund','Bonds','Commodity','Other') then raise exception 'Unknown asset type in the target mix'; end if;
    if jsonb_typeof(v) <> 'number' or (v #>> '{}')::numeric < 0 or (v #>> '{}')::numeric > 100 then raise exception 'Target shares must be numbers from 0 to 100'; end if;
    tot := tot + (v #>> '{}')::numeric;
  end loop;
  if tot > 100.01 then raise exception 'The target mix adds up to more than 100 percent'; end if;
  return new;
end $$;
create trigger portfolios_guard before insert or update on public.portfolios for each row execute function public.guard_portfolio();
alter table public.portfolios enable row level security;
create policy "own portfolios" on public.portfolios for all to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());

alter table public.investments add column portfolio_id uuid references public.portfolios(id) on delete set null;
create index investments_portfolio on public.investments (portfolio_id);
create function public.guard_investment_portfolio() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.portfolio_id is not null and not exists (select 1 from public.portfolios where id = new.portfolio_id and user_id = new.user_id) then
    raise exception 'not your portfolio';
  end if;
  return new;
end $$;
create trigger investments_portfolio_guard before insert or update of portfolio_id on public.investments for each row execute function public.guard_investment_portfolio();

-- =============================================================================
-- B. Money received or added after the first investment: income, extra contributions, sale proceeds.
-- =============================================================================
create table public.investment_flows (
  id            uuid primary key default gen_random_uuid(),
  user_id       uuid not null default auth.uid() references public.profiles(id) on delete cascade,
  investment_id uuid not null references public.investments(id) on delete cascade,
  kind          text not null check (kind in ('contribution','dividend','interest','distribution','proceeds')),
  amount        numeric(16,2) not null check (amount > 0 and amount <= 1e12),
  flow_on       date not null check (flow_on <= current_date + 1),
  note          text not null default '' check (char_length(note) <= 200),
  created_at    timestamptz not null default now()
);
create index investment_flows_user on public.investment_flows (user_id, flow_on desc);
create index investment_flows_inv on public.investment_flows (investment_id);
create function public.guard_investment_flow() returns trigger
language plpgsql security definer set search_path = public as $$
declare d date;
begin
  select invested_on into d from public.investments where id = new.investment_id and user_id = new.user_id;
  if d is null then raise exception 'not your investment'; end if;
  if new.flow_on < d then raise exception 'A cash flow cannot be dated before the investment'; end if;
  if tg_op = 'UPDATE' and (new.investment_id <> old.investment_id or new.user_id <> old.user_id) then raise exception 'not allowed'; end if;
  if tg_op = 'INSERT' and (select count(*) from public.investment_flows where investment_id = new.investment_id) >= 500 then
    raise exception 'That investment already has 500 records';
  end if;
  return new;
end $$;
create trigger investment_flows_guard before insert or update on public.investment_flows for each row execute function public.guard_investment_flow();
create trigger investment_flows_rate before insert on public.investment_flows for each row execute function public.rate_limit('user_id', '200', '1 hour');
alter table public.investment_flows enable row level security;
create policy "own flows" on public.investment_flows for all to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());

-- =============================================================================
-- C. Research Centre: notes, theses, reports and an investment journal.
-- =============================================================================
create table public.research_notes (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null default auth.uid() references public.profiles(id) on delete cascade,
  title      text not null check (char_length(title) between 2 and 120),
  body       text not null default '' check (char_length(body) <= 20000),
  kind       text not null default 'note' check (kind in ('note','thesis','report','journal')),
  folder     text not null default '' check (char_length(folder) <= 40),
  company_id uuid references public.companies(id) on delete set null,
  symbol     text check (symbol is null or symbol ~ '^[A-Z0-9]{2,12}$'),
  pinned     boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index research_notes_user on public.research_notes (user_id, updated_at desc);
create index research_notes_company on public.research_notes (company_id);
create function public.guard_research_note() returns trigger
language plpgsql set search_path = public as $$
begin
  if tg_op = 'UPDATE' and new.user_id <> old.user_id then raise exception 'not allowed'; end if;
  if tg_op = 'INSERT' and (select count(*) from public.research_notes where user_id = new.user_id) >= 500 then
    raise exception 'You can keep up to 500 research notes';
  end if;
  if new.company_id is not null and not exists (select 1 from public.companies where id = new.company_id) then
    raise exception 'Company not found';
  end if;
  new.updated_at := now();
  return new;
end $$;
create trigger research_notes_guard before insert or update on public.research_notes for each row execute function public.guard_research_note();
create trigger research_notes_rate before insert on public.research_notes for each row execute function public.rate_limit('user_id', '60', '1 hour');
alter table public.research_notes enable row level security;
create policy "own research" on public.research_notes for all to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());

-- =============================================================================
-- D. Deal pipeline: more stages, a link to the company and round, a decision record, notes and a history.
--    Stages keep their old names so nothing is rewritten:
--    sourced=Discovered, screening, reviewing=Under review, diligence=Due diligence, offer=Negotiation, decision, invested=Closed, passed=Rejected, archived.
-- =============================================================================
do $$ declare cn text; begin
  select conname into cn from pg_constraint where conrelid = 'public.deals'::regclass and contype = 'c' and pg_get_constraintdef(oid) like '%sourced%';
  if cn is not null then execute format('alter table public.deals drop constraint %I', cn); end if;
end $$;
alter table public.deals add constraint deals_stage_check check (stage in ('sourced','screening','reviewing','diligence','offer','decision','invested','passed','archived'));
alter table public.deals
  add column company_id uuid references public.companies(id) on delete set null,
  add column campaign_id uuid references public.campaigns(id) on delete set null,
  add column decision text not null default '' check (char_length(decision) <= 1000),
  add column decided_on date;
create unique index deals_user_campaign on public.deals (user_id, campaign_id) where campaign_id is not null;
create function public.guard_deal_links() returns trigger
language plpgsql set search_path = public as $$
begin
  if new.company_id is not null and not exists (select 1 from public.companies where id = new.company_id) then raise exception 'Company not found'; end if;
  if new.campaign_id is not null and not exists (select 1 from public.campaigns where id = new.campaign_id) then raise exception 'Round not found'; end if;
  return new;
end $$;
create trigger deals_links_guard before insert or update of company_id, campaign_id on public.deals for each row execute function public.guard_deal_links();

alter table public.deal_checks add column category text not null default 'general'
  check (category in ('general','financial','legal','commercial','operational','market','management','risk'));

create table public.deal_notes (
  id         uuid primary key default gen_random_uuid(),
  deal_id    uuid not null references public.deals(id) on delete cascade,
  user_id    uuid not null default auth.uid() references public.profiles(id) on delete cascade,
  body       text not null check (char_length(body) between 1 and 2000),
  created_at timestamptz not null default now()
);
create index deal_notes_deal on public.deal_notes (deal_id, created_at desc);
create function public.guard_deal_note() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if not exists (select 1 from public.deals where id = new.deal_id and user_id = new.user_id) then raise exception 'not your deal'; end if;
  if (select count(*) from public.deal_notes where deal_id = new.deal_id) >= 300 then raise exception 'That deal already has 300 notes'; end if;
  return new;
end $$;
create trigger deal_notes_guard before insert on public.deal_notes for each row execute function public.guard_deal_note();
create trigger deal_notes_rate before insert on public.deal_notes for each row execute function public.rate_limit('user_id', '120', '1 hour');
alter table public.deal_notes enable row level security;
create policy "own deal notes read"   on public.deal_notes for select to authenticated using (user_id = auth.uid());
create policy "own deal notes add"    on public.deal_notes for insert to authenticated with check (user_id = auth.uid());
create policy "own deal notes delete" on public.deal_notes for delete to authenticated using (user_id = auth.uid());
-- Notes are a record: they can be removed but not rewritten.

create table public.deal_events (
  id         bigint generated always as identity primary key,
  deal_id    uuid not null references public.deals(id) on delete cascade,
  user_id    uuid not null references public.profiles(id) on delete cascade,
  kind       text not null check (kind in ('created','stage')),
  from_stage text,
  to_stage   text,
  created_at timestamptz not null default now()
);
create index deal_events_deal on public.deal_events (deal_id, created_at desc);
create function public.log_deal_event() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'INSERT' then
    insert into public.deal_events (deal_id, user_id, kind, to_stage) values (new.id, new.user_id, 'created', new.stage);
  elsif new.stage is distinct from old.stage then
    insert into public.deal_events (deal_id, user_id, kind, from_stage, to_stage) values (new.id, new.user_id, 'stage', old.stage, new.stage);
  end if;
  return null;
end $$;
create trigger deals_log after insert or update of stage on public.deals for each row execute function public.log_deal_event();
alter table public.deal_events enable row level security;
create policy "own deal history" on public.deal_events for select to authenticated using (user_id = auth.uid());
-- No write policies: the history is written only by the trigger above, so nobody can edit it.

-- =============================================================================
-- E. Investor identity (CREDO)
-- =============================================================================
alter table public.investor_profiles
  add column bio         text not null default '' check (char_length(bio) <= 600),
  add column experience  text not null default '' check (char_length(experience) <= 300),
  add column credentials text not null default '' check (char_length(credentials) <= 300);

-- =============================================================================
-- Locks
-- =============================================================================
revoke all on function public.guard_portfolio(), public.guard_investment_portfolio(), public.guard_investment_flow(), public.guard_research_note(),
  public.guard_deal_links(), public.guard_deal_note(), public.log_deal_event() from public, anon;
revoke all on public.portfolios, public.investment_flows, public.research_notes, public.deal_notes, public.deal_events from anon;

do $$ declare t text; begin
  foreach t in array array['portfolios','investment_flows','research_notes','deal_notes','deal_events'] loop
    execute format('create policy "guests are read-only (insert)" on public.%I as restrictive for insert to authenticated with check (not public.is_guest())', t);
    execute format('create policy "guests are read-only (update)" on public.%I as restrictive for update to authenticated using (not public.is_guest())', t);
    execute format('create policy "guests are read-only (delete)" on public.%I as restrictive for delete to authenticated using (not public.is_guest())', t);
  end loop;
end $$;

-- ---- keep these last two lines ----
notify pgrst, 'reload schema';
insert into public.schema_migrations (version, name) values ('0010', 'investor_workspace');

-- ##### 0011_admin_and_safety.sql #####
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

-- ##### 0012_business_intelligence.sql #####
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

-- ##### 0013_test_batches.sql #####
-- =============================================================================
-- Migration 0013: test_batches
-- Run once in Supabase > SQL Editor. It keeps all data. Running it twice is refused. Never edit it after it has run anywhere.
-- =============================================================================
do $$ begin
  if to_regclass('public.schema_migrations') is null then
    raise exception 'Run the earlier migrations first: this database has no migration log yet (run supabase/adopt-baseline.sql once).';
  end if;
  if not exists (select 1 from public.schema_migrations where version = '0012') then
    raise exception 'Run the earlier migrations first: this database is not at 0012 yet.';
  end if;
  if exists (select 1 from public.schema_migrations where version = '0013') then
    raise exception 'Migration 0013 was already applied. Nothing was changed.';
  end if;
end $$;

-- Every invented test record can be traced to its batch and removed again, without touching real people or other demo data.
-- Load a batch with its own file (supabase/test-data/T50.sql). Remove it in the SQL editor with:   select public.test_batch_reset('T50', 'DELETE T50');
create table public.test_batches (
  id         text primary key check (id ~ '^[A-Z0-9-]{2,20}$'),
  label      text not null default '' check (char_length(label) <= 200),
  created_at timestamptz not null default now()
);
-- One line per invented record: which batch, which table, which row, what it is, when it was made.
create table public.test_records (
  test_batch_id    text not null references public.test_batches(id) on delete cascade,
  table_name       text not null,
  record_id        text not null,
  test_record_type text not null default '',
  test_created_at  timestamptz not null default now(),
  primary key (test_batch_id, table_name, record_id)
);
alter table public.test_batches enable row level security; alter table public.test_records enable row level security;
create policy "admins read test batches" on public.test_batches for select to authenticated using (public.is_admin());
create policy "admins read test records" on public.test_records for select to authenticated using (public.is_admin());
do $$ declare t text; begin
  foreach t in array array['test_batches', 'test_records'] loop
    execute format('create policy "guests are read-only (insert)" on public.%I as restrictive for insert to authenticated with check (not public.is_guest())', t);
    execute format('create policy "guests are read-only (update)" on public.%I as restrictive for update to authenticated using (not public.is_guest())', t);
    execute format('create policy "guests are read-only (delete)" on public.%I as restrictive for delete to authenticated using (not public.is_guest())', t);
  end loop;
end $$;
revoke all on public.test_batches, public.test_records from anon, authenticated; grant select on public.test_batches, public.test_records to authenticated;

-- Removes ONE batch and nothing else. Only the database owner can run it (SQL editor), never the app. Returns a report: rows removed per table.
create function public.test_batch_reset(p_batch text, p_confirm text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare people uuid[]; t record; n bigint; before jsonb := '{}'; report jsonb := '{}'; left_over bigint := 0; e text;
begin
  select environment into e from public.app_settings;
  if e = 'production' then raise exception 'STOP: this database is marked as PRODUCTION. Nothing was changed.'; end if;
  if p_confirm is distinct from 'DELETE ' || p_batch then raise exception 'Not confirmed. To remove this batch, the second value must be exactly: DELETE %', p_batch; end if;
  if not exists (select 1 from public.test_batches where id = p_batch) then raise exception 'There is no test batch called %. Nothing was changed.', p_batch; end if;
  select coalesce(array_agg(record_id::uuid), '{}') into people from public.test_records where test_batch_id = p_batch and table_name = 'profiles';
  -- Second lock: every account must be a test account by its own data too, not only by this list.
  if exists (select 1 from auth.users u join public.profiles p on p.id = u.id where u.id = any(people) and (not p.is_demo or p.role = 'admin' or u.email not like '%@example.com')) then
    raise exception 'STOP: an account in this batch does not look like a test account. Nothing was changed.'; end if;

  -- Real people who paid demo money into a test event or an open test round get it back.
  with due as (
    select r.user_id, r.paid_paise as paise from public.registrations r join public.events v on v.id = r.event_id where v.created_by = any(people) and not r.user_id = any(people) and r.paid_paise > 0
    union all
    select i.user_id, i.paid_paise from public.campaign_interests i join public.campaigns c on c.id = i.campaign_id join public.companies k on k.id = c.company_id where k.owner_id = any(people) and not i.user_id = any(people) and i.settled = 'held' and i.paid_paise > 0
  ), sums as (select user_id, sum(paise) as paise from due group by user_id),
  upd as (update public.wallets w set balance_paise = w.balance_paise + s.paise from sums s where w.user_id = s.user_id returning w.user_id, s.paise, w.balance_paise)
  insert into public.wallet_entries (user_id, kind, amount_paise, balance_after, counterparty, note) select user_id, 'refund', paise, balance_paise, 'DEDRO', 'Test data was removed; your demo money is back' from upd;

  for t in select c.relname as name from pg_class c where c.relnamespace = 'public'::regnamespace and c.relkind = 'r' and c.relname not in ('test_batches', 'test_records') order by 1 loop
    execute format('select count(*) from public.%I', t.name) into n; before := before || jsonb_build_object(t.name, n);
    execute format('alter table public.%I disable trigger user', t.name);   -- the app's own rules would, for example, refund tickets a second time
  end loop;
  -- First the listed rows, then the accounts. Everything that hangs on them goes with them through the foreign keys.
  for t in select distinct r.table_name as name from public.test_records r join pg_attribute a on a.attrelid = to_regclass('public.' || quote_ident(r.table_name)) and a.attname = 'id'
            where r.test_batch_id = p_batch and r.table_name <> 'profiles' order by 1 loop
    execute format('delete from public.%I x using public.test_records r where r.test_batch_id = $1 and r.table_name = $2 and x.id::text = r.record_id', t.name) using p_batch, t.name;
  end loop;
  delete from public.company_audit where actor = any(people) or company_id in (select record_id::uuid from public.test_records where test_batch_id = p_batch and table_name = 'companies');   -- lines written after loading, too
  delete from auth.users where id = any(people);
  delete from public.profiles where id = any(people);
  for t in select key as name, value::text::bigint as was from jsonb_each(before) loop
    execute format('alter table public.%I enable trigger user', t.name);
    execute format('select count(*) from public.%I', t.name) into n; if n <> t.was then report := report || jsonb_build_object(t.name, t.was - n); end if;
  end loop;
  select count(*) into left_over from auth.users where id = any(people);
  delete from public.test_batches where id = p_batch;
  return jsonb_build_object('batch', p_batch, 'accounts_removed', cardinality(people), 'accounts_left', left_over, 'rows_removed_by_table', report);
end $$;
revoke all on function public.test_batch_reset(text, text) from public, anon, authenticated;

-- ---- keep these last two lines ----
notify pgrst, 'reload schema';
insert into public.schema_migrations (version, name) values ('0013', 'test_batches');

-- ##### 0014_testing_fixes.sql #####
-- =============================================================================
-- Migration 0014: testing_fixes
-- Run once in Supabase > SQL Editor. It keeps all data. Running it twice is refused. Never edit it after it has run anywhere.
-- =============================================================================
do $$ begin
  if to_regclass('public.schema_migrations') is null then
    raise exception 'Run the earlier migrations first: this database has no migration log yet (run supabase/adopt-baseline.sql once).';
  end if;
  if not exists (select 1 from public.schema_migrations where version = '0013') then
    raise exception 'Run the earlier migrations first: this database is not at 0013 yet.';
  end if;
  if exists (select 1 from public.schema_migrations where version = '0014') then
    raise exception 'Migration 0014 was already applied. Nothing was changed.';
  end if;
end $$;

-- Gaps found by the test with 50 accounts.

-- 1) A company must be approved before it opens a funding round. (Before: the round was stored but hidden, and went live by itself on approval.)
create function public.guard_campaign_new() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if not public.is_trusted() and not exists (select 1 from public.companies where id = new.company_id and status = 'approved') then raise exception 'company_not_approved'; end if;
  return new;
end $$;
create trigger campaigns_new before insert on public.campaigns for each row execute function public.guard_campaign_new();

-- 2) Photos in a post must be your own uploads.
create function public.guard_post_images() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if not public.is_trusted() and (tg_op = 'INSERT' or new.image_paths is distinct from old.image_paths)
     and exists (select 1 from unnest(new.image_paths) x where split_part(x, '/', 1) is distinct from new.author_id::text or x ~ '\.\.' or char_length(x) > 300) then raise exception 'bad_image'; end if;
  return new;
end $$;
create trigger posts_images before insert or update on public.posts for each row execute function public.guard_post_images();

-- 3) When a post is deleted, its photos are deleted too. (Before: only its video and cover were.)
create or replace function public.post_files_gone() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if old.video_path is not null then insert into public.file_cleanup (bucket, path, owner_id) values ('motion-media', old.video_path, old.author_id) on conflict (path) do nothing; end if;
  if old.cover_path is not null then insert into public.file_cleanup (bucket, path, owner_id) values ('public-media', old.cover_path, old.author_id) on conflict (path) do nothing; end if;
  insert into public.file_cleanup (bucket, path, owner_id) select distinct 'public-media', x, old.author_id from unnest(old.image_paths) x where split_part(x, '/', 1) = old.author_id::text on conflict (path) do nothing;
  return old;
end $$;

-- 4) People are told when something happens to them. (Before: no message for comments, replies, reactions, new followers, chats, a cancelled event or a closed round.)
-- One helper: never to yourself, never between people who blocked each other, and not a second time while the first one is still unread.
create function public.tell(p_to uuid, p_from uuid, p_kind text, p_title text, p_body text, p_link text) returns void
language plpgsql security definer set search_path = public as $$
begin
  if p_to is null or p_to = p_from then return; end if;
  if exists (select 1 from public.blocks where (blocker_id = p_to and blocked_id = p_from) or (blocker_id = p_from and blocked_id = p_to)) then return; end if;
  if exists (select 1 from public.notifications where user_id = p_to and read_at is null and link = left(p_link, 200) and title = left(p_title, 160)) then return; end if;
  perform public.notify(p_to, p_kind, p_title, p_body, p_link);
end $$;
create function public.name_of(p uuid) returns text language sql stable security definer set search_path = public as $$ select coalesce(nullif(btrim(full_name), ''), 'Someone') from public.profiles where id = p $$;

create function public.tell_comment() returns trigger language plpgsql security definer set search_path = public as $$
declare author uuid; parent uuid; who text := public.name_of(new.user_id);
begin
  select author_id into author from public.posts where id = new.post_id;
  if new.parent_id is not null then select user_id into parent from public.comments where id = new.parent_id; perform public.tell(parent, new.user_id, 'community', who || ' replied to you', left(new.body, 120), '/post/' || new.post_id); end if;
  if author is distinct from parent then perform public.tell(author, new.user_id, 'community', who || ' commented on your post', left(new.body, 120), '/post/' || new.post_id); end if;
  return new;
end $$;
create trigger comments_tell after insert on public.comments for each row execute function public.tell_comment();

create function public.tell_reaction() returns trigger language plpgsql security definer set search_path = public as $$
declare p public.posts;
begin
  select * into p from public.posts where id = new.post_id;
  -- one message per post until it is read, so a popular post does not flood its writer
  if not exists (select 1 from public.notifications where user_id = p.author_id and read_at is null and link = '/post/' || p.id and title like '% appreciated your post') then
    perform public.tell(p.author_id, new.user_id, 'community', public.name_of(new.user_id) || ' appreciated your post', left(coalesce(nullif(p.title, ''), p.body), 120), '/post/' || p.id); end if;
  return new;
end $$;
create trigger reactions_tell after insert on public.reactions for each row execute function public.tell_reaction();

create function public.tell_follow() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if not exists (select 1 from public.notifications where user_id = new.creator_id and link = '/person/' || new.follower_id and title like '% follows you' and created_at > now() - interval '7 days') then   -- follow, unfollow, follow: one message
    perform public.tell(new.creator_id, new.follower_id, 'network', public.name_of(new.follower_id) || ' follows you', '', '/person/' || new.follower_id); end if;
  return new;
end $$;
create trigger creator_follows_tell after insert on public.creator_follows for each row execute function public.tell_follow();

create function public.tell_message() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'INSERT' then perform public.tell(new.recipient_id, new.sender_id, 'network', 'New message from ' || public.name_of(new.sender_id), '', '/messages/' || new.sender_id);
  elsif new.read_at is not null and old.read_at is null then update public.notifications set read_at = now() where user_id = new.recipient_id and read_at is null and link = '/messages/' || new.sender_id; end if;   -- reading the chat clears its message
  return new;
end $$;
create trigger messages_tell after insert or update of read_at on public.messages for each row execute function public.tell_message();

create function public.tell_event_cancelled() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if old.starts_at > now() then
    insert into public.notifications (user_id, kind, title, body, link) select r.user_id, 'community', left('Cancelled: ' || old.title, 160), case when r.paid_paise > 0 then '₹' || (r.paid_paise / 100) || ' (demo money) is back in your wallet' else 'The host cancelled this event.' end, '/events' from public.registrations r where r.event_id = old.id and r.user_id <> old.created_by;
  end if;
  return old;
end $$;
create trigger events_tell_cancelled before delete on public.events for each row execute function public.tell_event_cancelled();

create function public.tell_round_closed() returns trigger language plpgsql security definer set search_path = public as $$
declare t text;
begin
  if old.settled = 'held' and new.settled in ('released', 'refunded') then select title into t from public.campaigns where id = new.campaign_id;
    perform public.notify(new.user_id, 'finance', case when new.settled = 'released' then 'Round reached its goal: ' else 'Round closed below its goal: ' end || t, case when new.settled = 'released' then 'Your demo pledge went to the company.' else 'Your demo money is back in your wallet.' end, '/campaign/' || new.campaign_id); end if;
  return new;
end $$;
create trigger campaign_interests_tell after update of settled on public.campaign_interests for each row execute function public.tell_round_closed();

revoke all on function public.guard_campaign_new(), public.guard_post_images(), public.post_files_gone(), public.tell(uuid, uuid, text, text, text, text), public.name_of(uuid), public.tell_comment(), public.tell_reaction(), public.tell_follow(), public.tell_message(), public.tell_event_cancelled(), public.tell_round_closed() from public, anon, authenticated;

-- ---- keep these last two lines ----
notify pgrst, 'reload schema';
insert into public.schema_migrations (version, name) values ('0014', 'testing_fixes');

-- ##### 0015_launch_readiness.sql #####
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

-- ##### 0016_prelaunch.sql #####
-- =============================================================================
-- Migration 0016: prelaunch
-- Run once in Supabase > SQL Editor. It keeps all data. Running it twice is refused. Never edit it after it has run anywhere.
-- =============================================================================
do $$ begin
  if to_regclass('public.schema_migrations') is null then
    raise exception 'Run the earlier migrations first: this database has no migration log yet (run supabase/adopt-baseline.sql once).';
  end if;
  if not exists (select 1 from public.schema_migrations where version = '0015') then
    raise exception 'Run the earlier migrations first: this database is not at 0015 yet.';
  end if;
  if exists (select 1 from public.schema_migrations where version = '0016') then
    raise exception 'Migration 0016 was already applied. Nothing was changed.';
  end if;
end $$;

-- The five things to finish before launch: a second sign-in step for admins, e-mails, complaints, status and monitoring.
-- (Making the first download smaller is done in the app, not here.)

-- =============================================================================
-- 1. Second sign-in step (an authenticator app) for admins.
--    A stolen password alone no longer opens the admin console: every admin power needs a sign-in that passed the second step
--    (Supabase marks it "aal2" in the sign-in token, which nobody can forge). Moderators keep their moderator powers without it.
--    Only the SQL editor can switch this off (there is no button for it), for example if the only admin lost every phone; see docs/OPERATIONS.md.
-- =============================================================================
alter table public.app_settings add column admin_second_step boolean not null default true;
create or replace function public.is_admin() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.profiles where id = auth.uid() and role = 'admin')
     and (coalesce(auth.jwt() ->> 'aal', '') = 'aal2' or not coalesce((select s.admin_second_step from public.app_settings s), true));
$$;
-- An admin who signed in with the password only is not a moderator either.
create or replace function public.is_staff() returns boolean language sql stable security definer set search_path = public as $$
  select public.is_admin() or exists (select 1 from public.profiles where id = auth.uid() and role = 'moderator') $$;
-- What the app needs to know about my own second step.
create function public.my_second_step() returns jsonb language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'role', (select role from public.profiles where id = auth.uid()),
    'required', exists (select 1 from public.profiles where id = auth.uid() and role = 'admin') and coalesce((select s.admin_second_step from public.app_settings s), true),
    'level', coalesce(auth.jwt() ->> 'aal', 'aal1'),
    'factors', (select count(*) from auth.mfa_factors f where f.user_id = auth.uid() and f.status = 'verified')) $$;
-- The app reports each step, so the admin log shows sign-ins, wrong codes and changes. Five wrong codes in 15 minutes: wait 15 minutes.
-- (Supabase itself also limits how many codes can be tried; see docs/OPERATIONS.md.)
create function public.log_second_step(p_event text) returns text
language plpgsql security definer set search_path = public as $$
declare n int;
begin
  if not exists (select 1 from public.profiles where id = auth.uid() and role in ('admin', 'moderator')) then return 'not allowed'; end if;
  if p_event not in ('verified', 'failed', 'enrolled', 'removed') then return 'not_found'; end if;
  select count(*) into n from public.admin_log where admin_id = auth.uid() and action like 'second_step_%' and created_at > now() - interval '1 hour';
  if n >= 60 then return 'rate_limited'; end if;
  if p_event = 'failed' then
    select count(*) into n from public.admin_log where admin_id = auth.uid() and action = 'second_step_failed' and created_at > now() - interval '15 minutes';
    if n >= 5 then return 'too_many_codes'; end if;
  end if;
  insert into public.admin_log (admin_id, action, target, detail) values (auth.uid(), 'second_step_' || p_event, 'self', coalesce(auth.jwt() ->> 'aal', 'aal1'));
  if p_event in ('enrolled', 'removed') then
    perform public.notify(auth.uid(), 'account', case when p_event = 'enrolled' then 'Second sign-in step turned on' else 'An authenticator app was removed from your account' end,
      'If this was not you, contact DEDRO at once.', '/security');
  end if;
  return 'ok';
end $$;
create function public.second_step_wait() returns int language sql stable security definer set search_path = public as $$
  select case when count(*) >= 5 then greatest(1, ceil(extract(epoch from (min(created_at) + interval '15 minutes' - now())) / 60)::int) else 0 end
  from public.admin_log where admin_id = auth.uid() and action = 'second_step_failed' and created_at > now() - interval '15 minutes' $$;
-- Admins see which admins and moderators have an authenticator app.
create function public.admin_second_step_report() returns table (id uuid, full_name text, role text, apps bigint, last_sign_in_at timestamptz)
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'not allowed'; end if;
  return query select p.id, p.full_name, p.role, (select count(*) from auth.mfa_factors f where f.user_id = p.id and f.status = 'verified'), u.last_sign_in_at
    from public.profiles p join auth.users u on u.id = p.id where p.role in ('admin', 'moderator') order by p.role, p.full_name;
end $$;

-- =============================================================================
-- 2. Complaints and the grievance officer.
--    Every complaint gets a reference number (DED-2026-000001), dates, a status the person can follow, notes and a resolution.
--    If it is not solved in time, or the person is not happy with the answer, they can escalate it to the grievance officer.
--    The officer's details are settings an admin fills in; nothing is shown until they are (no invented names).
-- =============================================================================
alter table public.app_settings
  add column grievance_name    text not null default '' check (char_length(grievance_name) <= 100),
  add column grievance_title   text not null default '' check (char_length(grievance_title) <= 100),
  add column grievance_email   text not null default '' check (char_length(grievance_email) <= 120),
  add column grievance_phone   text not null default '' check (char_length(grievance_phone) <= 30),
  add column grievance_address text not null default '' check (char_length(grievance_address) <= 300),
  add column complaint_ack_hours   int not null default 24 check (complaint_ack_hours between 1 and 168),
  add column complaint_resolve_days int not null default 15 check (complaint_resolve_days between 1 and 90);
create function public.grievance_contact() returns jsonb language sql stable security definer set search_path = public as $$
  select jsonb_build_object('name', grievance_name, 'title', grievance_title, 'email', grievance_email, 'phone', grievance_phone, 'address', grievance_address,
    'ack_hours', complaint_ack_hours, 'resolve_days', complaint_resolve_days) from public.app_settings $$;
create function public.admin_set_grievance(p_name text, p_title text, p_email text, p_phone text, p_address text, p_ack_hours int, p_resolve_days int) returns text
language plpgsql security definer set search_path = public as $$
begin
  if not public.is_admin() then return 'not allowed'; end if;
  if coalesce(p_email, '') <> '' and p_email !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' then return 'bad_email'; end if;
  update public.app_settings set grievance_name = left(btrim(coalesce(p_name, '')), 100), grievance_title = left(btrim(coalesce(p_title, '')), 100),
    grievance_email = left(btrim(coalesce(p_email, '')), 120), grievance_phone = left(btrim(coalesce(p_phone, '')), 30), grievance_address = left(btrim(coalesce(p_address, '')), 300),
    complaint_ack_hours = coalesce(p_ack_hours, complaint_ack_hours), complaint_resolve_days = coalesce(p_resolve_days, complaint_resolve_days), updated_at = now(), updated_by = auth.uid();
  insert into public.admin_log (admin_id, action, target, detail) values (auth.uid(), 'grievance_details', 'settings', left(coalesce(p_name, ''), 100));
  return 'ok';
end $$;

create sequence public.complaint_number;
create table public.complaints (
  id              uuid primary key default gen_random_uuid(),
  ref             text not null unique,
  user_id         uuid references public.profiles(id) on delete set null default auth.uid(),   -- kept after an account is deleted, as a record
  category        text not null check (category in ('content', 'account', 'privacy', 'money', 'harassment', 'impersonation', 'copyright', 'other')),
  subject         text not null check (char_length(subject) between 5 and 140),
  details         text not null check (char_length(details) between 20 and 4000),
  link            text not null default '' check (char_length(link) <= 300),
  status          text not null default 'received' check (status in ('received', 'in_review', 'resolved', 'rejected', 'escalated', 'closed')),
  resolution      text not null default '' check (char_length(resolution) <= 4000),
  ack_due         timestamptz not null,
  resolve_due     timestamptz not null,
  acknowledged_at timestamptz,
  resolved_at     timestamptz,
  escalated_at    timestamptz,
  escalation_note text not null default '' check (char_length(escalation_note) <= 1000),
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now()
);
create index complaints_user on public.complaints (user_id, created_at desc);
create index complaints_open on public.complaints (status, resolve_due);
create table public.complaint_updates (
  id           bigint generated always as identity primary key,
  complaint_id uuid not null references public.complaints(id) on delete cascade,
  author_id    uuid references public.profiles(id) on delete set null,
  from_staff   boolean not null default false,
  status       text,
  body         text not null default '' check (char_length(body) <= 2000),
  visible      boolean not null default true,   -- false: a note only DEDRO's team sees
  created_at   timestamptz not null default now()
);
create index complaint_updates_complaint on public.complaint_updates (complaint_id, created_at);
create index complaint_updates_author on public.complaint_updates (author_id);
alter table public.complaints enable row level security;
alter table public.complaint_updates enable row level security;
create policy "you and admins read complaints" on public.complaints for select to authenticated using (user_id = auth.uid() or public.is_admin());
create policy "you read the public updates" on public.complaint_updates for select to authenticated
  using (public.is_admin() or (visible and exists (select 1 from public.complaints c where c.id = complaint_id and c.user_id = auth.uid())));

create function public.file_complaint(p_category text, p_subject text, p_details text, p_link text default '') returns text
language plpgsql security definer set search_path = public as $$
declare st public.app_settings; r text; n int; cid uuid;
begin
  if auth.uid() is null or public.is_guest() then raise exception 'sign_in_required'; end if;
  select count(*) into n from public.complaints where user_id = auth.uid() and created_at > now() - interval '1 day';
  if n >= 5 then raise exception 'rate_limited'; end if;
  if p_category not in ('content', 'account', 'privacy', 'money', 'harassment', 'impersonation', 'copyright', 'other') then raise exception 'not_found'; end if;
  if char_length(btrim(coalesce(p_subject, ''))) < 5 or char_length(btrim(coalesce(p_details, ''))) < 20 then raise exception 'complaint_incomplete'; end if;
  select * into st from public.app_settings;
  r := 'DED-' || to_char(now() at time zone 'Asia/Kolkata', 'YYYY') || '-' || lpad(nextval('public.complaint_number')::text, 6, '0');
  insert into public.complaints (ref, user_id, category, subject, details, link, ack_due, resolve_due)
    values (r, auth.uid(), p_category, left(btrim(p_subject), 140), left(btrim(p_details), 4000), left(btrim(coalesce(p_link, '')), 300),
      now() + make_interval(hours => st.complaint_ack_hours), now() + make_interval(days => st.complaint_resolve_days)) returning id into cid;
  insert into public.complaint_updates (complaint_id, author_id, status, body) values (cid, auth.uid(), 'received', 'Complaint received.');
  perform public.notify(auth.uid(), 'account', 'Complaint ' || r || ' received', 'We answer within ' || st.complaint_ack_hours || ' hours and aim to resolve it within ' || st.complaint_resolve_days || ' days.', '/complaints?ref=' || r);
  insert into public.notifications (user_id, kind, title, body, link) select p.id, 'account', left('New complaint ' || r || ': ' || btrim(p_subject), 160), p_category, '/admin?tab=complaints'
    from public.profiles p where p.role = 'admin' and p.id <> auth.uid();
  return r;
end $$;
-- The person adds information, or escalates: allowed once the answer is in (resolved or rejected) or when the time to resolve has passed.
create function public.add_complaint_info(p_ref text, p_body text) returns text
language plpgsql security definer set search_path = public as $$
declare c public.complaints;
begin
  select * into c from public.complaints where ref = p_ref and user_id = auth.uid();
  if not found then return 'not_found'; end if;
  if char_length(btrim(coalesce(p_body, ''))) < 3 then return 'reason_required'; end if;
  if c.status = 'closed' then return 'complaint_closed'; end if;
  if (select count(*) from public.complaint_updates where complaint_id = c.id and author_id = auth.uid() and created_at > now() - interval '1 day') >= 10 then return 'rate_limited'; end if;
  insert into public.complaint_updates (complaint_id, author_id, body) values (c.id, auth.uid(), left(btrim(p_body), 2000));
  update public.complaints set updated_at = now() where id = c.id;
  return 'ok';
end $$;
create function public.escalate_complaint(p_ref text, p_reason text) returns text
language plpgsql security definer set search_path = public as $$
declare c public.complaints;
begin
  select * into c from public.complaints where ref = p_ref and user_id = auth.uid() for update;
  if not found then return 'not_found'; end if;
  if c.status in ('escalated', 'closed') then return 'no_change'; end if;
  if c.status not in ('resolved', 'rejected') and c.resolve_due > now() then return 'escalate_later'; end if;
  if char_length(btrim(coalesce(p_reason, ''))) < 10 then return 'reason_required'; end if;
  update public.complaints set status = 'escalated', escalated_at = now(), escalation_note = left(btrim(p_reason), 1000), updated_at = now() where id = c.id;
  insert into public.complaint_updates (complaint_id, author_id, status, body) values (c.id, auth.uid(), 'escalated', left(btrim(p_reason), 2000));
  insert into public.notifications (user_id, kind, title, body, link) select p.id, 'account', left('Escalated complaint ' || c.ref, 160), left(btrim(p_reason), 400), '/admin?tab=complaints'
    from public.profiles p where p.role = 'admin';
  return 'ok';
end $$;
-- DEDRO's team answers. A visible update tells the person (and sends an e-mail); a hidden one is a note for the team.
create function public.admin_update_complaint(p_id uuid, p_status text, p_body text, p_visible boolean default true) returns text
language plpgsql security definer set search_path = public as $$
declare c public.complaints;
begin
  if not public.is_admin() then return 'not allowed'; end if;
  select * into c from public.complaints where id = p_id for update;
  if not found then return 'not_found'; end if;
  if p_status is not null and p_status not in ('in_review', 'resolved', 'rejected', 'closed') then return 'not_found'; end if;
  if p_status in ('resolved', 'rejected') and char_length(btrim(coalesce(p_body, ''))) < 10 then return 'reason_required'; end if;
  if p_status is null and char_length(btrim(coalesce(p_body, ''))) < 3 then return 'reason_required'; end if;
  update public.complaints set status = coalesce(p_status, status),
    acknowledged_at = coalesce(acknowledged_at, now()),
    resolved_at = case when p_status in ('resolved', 'rejected') then now() else resolved_at end,
    resolution = case when p_status in ('resolved', 'rejected') then left(btrim(p_body), 4000) else resolution end, updated_at = now() where id = p_id;
  insert into public.complaint_updates (complaint_id, author_id, from_staff, status, body, visible) values (p_id, auth.uid(), true, p_status, left(btrim(coalesce(p_body, '')), 2000), coalesce(p_visible, true));
  insert into public.admin_log (admin_id, action, target, detail) values (auth.uid(), 'complaint_' || coalesce(p_status, 'note'), c.ref, left(btrim(coalesce(p_body, '')), 300));
  if coalesce(p_visible, true) and c.user_id is not null then
    perform public.notify(c.user_id, 'account', left('Complaint ' || c.ref || ': ' || case coalesce(p_status, '') when 'in_review' then 'we are looking into it' when 'resolved' then 'resolved'
      when 'rejected' then 'answered' when 'closed' then 'closed' else 'new reply' end, 160), left(btrim(coalesce(p_body, '')), 400), '/complaints?ref=' || c.ref);
  end if;
  return 'ok';
end $$;
create function public.admin_complaints() returns table (id uuid, ref text, category text, subject text, status text, created_at timestamptz, ack_due timestamptz, resolve_due timestamptz,
  acknowledged_at timestamptz, resolved_at timestamptz, escalated_at timestamptz, overdue boolean, who text)
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'not allowed'; end if;
  return query select c.id, c.ref, c.category, c.subject, c.status, c.created_at, c.ack_due, c.resolve_due, c.acknowledged_at, c.resolved_at, c.escalated_at,
    (c.status not in ('resolved', 'rejected', 'closed') and c.resolve_due < now()) or (c.acknowledged_at is null and c.ack_due < now()),
    coalesce(public.name_of(c.user_id), 'Deleted account')
    from public.complaints c order by (c.status in ('resolved', 'rejected', 'closed')), c.status = 'escalated' desc, c.resolve_due limit 300;
end $$;

-- =============================================================================
-- 3. E-mails. Important things are put on an outbox list; a small program on the server (supabase/functions/send-email) sends them
--    through an e-mail service, tries again when sending fails, and writes down what happened. One e-mail per thing (no duplicates).
--    People choose which kinds they want; security e-mails and complaint answers always go out. Test accounts never get e-mails.
--    Signing-up and password e-mails are sent by Supabase itself (templates in supabase/email-templates/).
-- =============================================================================
create table public.email_settings (
  user_id      uuid primary key references public.profiles(id) on delete cascade default auth.uid(),
  applications boolean not null default true,
  membership   boolean not null default true,
  messages     boolean not null default true,
  events       boolean not null default true,
  updated_at   timestamptz not null default now()
);
alter table public.email_settings enable row level security;
create policy "your e-mail choices" on public.email_settings for select to authenticated using (user_id = auth.uid());
create policy "set your e-mail choices" on public.email_settings for insert to authenticated with check (user_id = auth.uid());
create policy "change your e-mail choices" on public.email_settings for update to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
create table public.email_outbox (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid references public.profiles(id) on delete cascade,
  template    text not null check (template in ('security', 'application', 'membership', 'membership_ending', 'message', 'event', 'complaint')),
  subject     text not null check (char_length(subject) between 1 and 200),
  data        jsonb not null default '{}',
  dedupe_key  text not null unique check (char_length(dedupe_key) <= 200),
  status      text not null default 'queued' check (status in ('queued', 'sending', 'sent', 'failed', 'skipped')),
  attempts    int not null default 0,
  next_try_at timestamptz not null default now(),
  last_error  text not null default '' check (char_length(last_error) <= 500),
  provider_id text not null default '' check (char_length(provider_id) <= 200),
  created_at  timestamptz not null default now(),
  sent_at     timestamptz
);
create index email_outbox_due on public.email_outbox (status, next_try_at);
create index email_outbox_user on public.email_outbox (user_id, created_at desc);
alter table public.email_outbox enable row level security;
create policy "admins read the e-mail log" on public.email_outbox for select to authenticated using (public.is_admin());

-- Puts one e-mail on the list, unless the person turned that kind off, has no real address, or it is already there.
create function public.queue_email(p_user uuid, p_template text, p_subject text, p_data jsonb, p_key text) returns void
language plpgsql security definer set search_path = public as $$
declare u record; e public.email_settings; st text := 'queued'; why text := '';
begin
  if p_user is null then return; end if;
  select a.email, a.is_anonymous, p.is_demo into u from auth.users a join public.profiles p on p.id = a.id where a.id = p_user;
  if not found or u.email is null or u.is_anonymous then return; end if;
  select * into e from public.email_settings where user_id = p_user;
  if found and ((p_template = 'application' and not e.applications) or (p_template in ('membership', 'membership_ending') and not e.membership)
     or (p_template = 'message' and not e.messages) or (p_template = 'event' and not e.events)) then return; end if;
  if u.is_demo or u.email ~* '@(example\.(com|org|net)|staging\.test|test\.dedro\.in)$' or u.email ~* '\.(test|invalid|example)$' then st := 'skipped'; why := 'test account: not sent'; end if;
  insert into public.email_outbox (user_id, template, subject, data, dedupe_key, status, last_error) values (p_user, p_template, left(p_subject, 200), coalesce(p_data, '{}'), left(p_key, 200), st, why)
    on conflict (dedupe_key) do nothing;
end $$;
-- Which in-app notices also become an e-mail. Everything else stays in the app only.
create function public.email_from_notice() returns trigger language plpgsql security definer set search_path = public as $$
declare t text; k text := 'n:' || new.id;
begin
  t := case
    when new.kind = 'account' and (new.title in ('Your account is paused', 'Your account is active again', 'You are now a DEDRO admin', 'You are no longer a DEDRO admin',
         'Your wallet was frozen', 'Your wallet is active again', 'Second sign-in step turned on', 'An authenticator app was removed from your account')) then 'security'
    when new.kind = 'account' and new.title like 'Complaint DED-%' then 'complaint'
    when new.kind = 'account' and (new.title like 'Your plan is now %' or new.title like 'You received % for %' or new.title in ('Your demo plan has ended', 'Your renewal did not go through')) then 'membership'
    when new.kind = 'account' and new.title in ('Your KYC is approved', 'Your KYC needs another look') then 'application'
    when new.kind = 'careers' and new.title like 'Your application for % moved to %' then 'application'
    when new.kind = 'business' and (new.title like '% is approved and now public' or new.title like '% was not approved' or new.title like 'We are reading your round: %'
         or new.title like 'More information needed: %' or new.title like 'Your round is live: %' or new.title like 'Your round was not approved: %') then 'application'
    when new.kind = 'network' and new.title like 'New message from %' then 'message'
    when new.kind = 'community' and new.title like 'Cancelled: %' then 'event'
    else null end;
  if t is null then return new; end if;
  if t = 'message' then k := 'msg:' || new.user_id || ':' || new.link || ':' || to_char(now() at time zone 'Asia/Kolkata', 'YYYY-MM-DD'); end if;   -- at most one per person per day
  perform public.queue_email(new.user_id, t, new.title, jsonb_build_object('title', new.title, 'body', new.body, 'link', new.link), k);
  return new;
end $$;
create trigger notifications_email after insert on public.notifications for each row execute function public.email_from_notice();
-- Booking and cancelling a ticket (the person who booked).
create function public.email_booking() returns trigger language plpgsql security definer set search_path = public as $$
declare e public.events;
begin
  select * into e from public.events where id = coalesce(new.event_id, old.event_id);
  if not found then return null; end if;
  if tg_op = 'INSERT' then
    perform public.queue_email(new.user_id, 'event', 'Your ticket: ' || e.title, jsonb_build_object('title', 'Your ticket: ' || e.title, 'body', 'Ticket ' || new.ticket_code || ' · ' ||
      to_char(e.starts_at at time zone 'Asia/Kolkata', 'DD Mon YYYY, HH12:MI AM') || coalesce(' · ' || nullif(e.venue, ''), ''), 'link', '/event/' || e.id), 'book:' || new.event_id || ':' || new.user_id || ':' || new.ticket_code);
  elsif e.starts_at > now() then
    perform public.queue_email(old.user_id, 'event', 'Booking cancelled: ' || e.title, jsonb_build_object('title', 'Booking cancelled: ' || e.title, 'body', 'Your ticket ' || old.ticket_code || ' was cancelled.', 'link', '/event/' || e.id),
      'unbook:' || old.event_id || ':' || old.user_id || ':' || old.ticket_code);
  end if;
  return null;
end $$;
create trigger registrations_email after insert or delete on public.registrations for each row execute function public.email_booking();
-- Things that are due by date (a plan that ends in 7 days and will not renew). The sender runs it every time.
create function public.queue_due_emails() returns int language plpgsql security definer set search_path = public as $$
declare n int := 0; s record;
begin
  if not public.is_trusted() then raise exception 'not allowed'; end if;
  for s in select * from public.subscriptions where status = 'active' and not auto_renew and period_end between now() + interval '6 days' and now() + interval '7 days' loop
    perform public.queue_email(s.user_id, 'membership_ending', 'Your ' || initcap(s.plan) || ' plan ends on ' || to_char(s.period_end at time zone 'Asia/Kolkata', 'DD Mon YYYY'),
      jsonb_build_object('title', 'Your ' || initcap(s.plan) || ' plan ends soon', 'body', 'It ends on ' || to_char(s.period_end at time zone 'Asia/Kolkata', 'DD Mon YYYY') || '. Renew it in Membership if you want to keep it.', 'link', '/membership'),
      'ending:' || s.user_id || ':' || to_char(s.period_end, 'YYYY-MM-DD'));
    n := n + 1;
  end loop;
  return n;
end $$;
-- For the sender only (the server key): take what is due, and say how it went. A failed e-mail is tried again after 5, 10, 20, 40 minutes, then marked failed.
create function public.email_take(p_limit int default 25) returns table (id uuid, template text, subject text, data jsonb, email text, full_name text, attempts int)
language plpgsql security definer set search_path = public as $$
begin
  if not public.is_trusted() then raise exception 'not allowed'; end if;
  update public.email_outbox o set status = 'queued' where o.status = 'sending' and o.next_try_at < now() - interval '15 minutes';   -- a sender that stopped half-way
  return query with due as (select o.id from public.email_outbox o where o.status = 'queued' and o.next_try_at <= now() order by o.created_at limit least(greatest(coalesce(p_limit, 25), 1), 100) for update skip locked)
    update public.email_outbox o set status = 'sending', next_try_at = now(), attempts = o.attempts + 1 from due, auth.users a, public.profiles p
    where o.id = due.id and a.id = o.user_id and p.id = o.user_id
    returning o.id, o.template, o.subject, o.data, a.email::text, p.full_name, o.attempts;
end $$;
create function public.email_done(p_id uuid, p_ok boolean, p_provider_id text default '', p_error text default '') returns text
language plpgsql security definer set search_path = public as $$
declare o public.email_outbox;
begin
  if not public.is_trusted() then raise exception 'not allowed'; end if;
  select * into o from public.email_outbox where id = p_id for update;
  if not found then return 'not_found'; end if;
  if o.status <> 'sending' then return 'no_change'; end if;
  if p_ok then update public.email_outbox set status = 'sent', sent_at = now(), provider_id = left(coalesce(p_provider_id, ''), 200), last_error = '' where id = p_id;
  elsif o.attempts >= 5 then update public.email_outbox set status = 'failed', last_error = left(coalesce(p_error, ''), 500) where id = p_id;
  else update public.email_outbox set status = 'queued', next_try_at = now() + make_interval(mins => 5 * (2 ^ (o.attempts - 1))::int), last_error = left(coalesce(p_error, ''), 500) where id = p_id;
  end if;
  return 'ok';
end $$;

-- =============================================================================
-- 4. Status and monitoring: incidents, checks with their history, and one admin page with the numbers.
-- =============================================================================
alter table public.app_settings add column status_token_hash text;   -- set only in the SQL editor; lets an outside checker (GitHub) record results
create table public.incidents (
  id          uuid primary key default gen_random_uuid(),
  title       text not null check (char_length(title) between 3 and 120),
  impact      text not null default 'minor' check (impact in ('none', 'minor', 'major', 'critical')),
  status      text not null default 'investigating' check (status in ('investigating', 'identified', 'monitoring', 'resolved')),
  body        text not null default '' check (char_length(body) <= 2000),
  published   boolean not null default true,
  started_at  timestamptz not null default now(),
  resolved_at timestamptz,
  created_by  uuid references public.profiles(id) on delete set null,
  updated_at  timestamptz not null default now()
);
create index incidents_recent on public.incidents (started_at desc);
create index incidents_created_by on public.incidents (created_by);
alter table public.incidents enable row level security;
create policy "admins read incidents" on public.incidents for select to authenticated using (public.is_admin());
create table public.status_checks (
  id        bigint generated always as identity primary key,
  component text not null check (component in ('website', 'api', 'database', 'auth', 'storage', 'errors')),
  ok        boolean not null,
  ms        int check (ms between 0 and 120000),
  source    text not null check (source in ('visitor', 'admin', 'scheduler', 'external')),
  user_id   uuid references public.profiles(id) on delete set null,
  detail    text not null default '' check (char_length(detail) <= 200),
  at        timestamptz not null default now()
);
create index status_checks_recent on public.status_checks (component, at desc);
create index status_checks_user on public.status_checks (user_id, at desc);
alter table public.status_checks enable row level security;
create policy "admins read checks" on public.status_checks for select to authenticated using (public.is_admin());

-- Anybody (even signed out) may ask whether the database answers; the reply is tiny.
create function public.status_ping() returns jsonb language sql stable security definer set search_path = public as $$
  select jsonb_build_object('ok', true, 'at', now(), 'maintenance', coalesce((select maintenance_on from public.app_settings), false)) $$;
-- What the public may know: open incidents, the last 14 days of them, and how often each part was working (from the scheduler and the outside checker).
create function public.public_status() returns jsonb language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'incidents', coalesce((select jsonb_agg(jsonb_build_object('title', i.title, 'impact', i.impact, 'status', i.status, 'body', i.body, 'started_at', i.started_at, 'resolved_at', i.resolved_at) order by i.started_at desc)
       from public.incidents i where i.published and (i.resolved_at is null or i.resolved_at > now() - interval '14 days')), '[]'::jsonb),
    'uptime', coalesce((select jsonb_object_agg(component, jsonb_build_object('day', d, 'month', m, 'checks', n, 'last', l)) from (
       select component, round(100.0 * avg(ok::int) filter (where at > now() - interval '1 day'), 2) d, round(100.0 * avg(ok::int), 2) m, count(*) n, max(at) l
       from public.status_checks where source in ('scheduler', 'external') and at > now() - interval '30 days' group by component) x), '{}'::jsonb)) $$;
-- The app measures how long the server took to answer and sends it here (at most once per part per 10 minutes per person).
create function public.record_status_check(p_component text, p_ok boolean, p_ms int) returns text
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null or public.is_guest() then return 'sign_in_required'; end if;
  if p_component not in ('website', 'api', 'auth', 'storage') then return 'not_found'; end if;
  if exists (select 1 from public.status_checks where user_id = auth.uid() and component = p_component and at > now() - interval '10 minutes') then return 'ok'; end if;
  insert into public.status_checks (component, ok, ms, source, user_id) values (p_component, coalesce(p_ok, false), least(greatest(coalesce(p_ms, 0), 0), 120000), case when public.is_admin() then 'admin' else 'visitor' end, auth.uid());
  return 'ok';
end $$;
-- The outside checker (a GitHub workflow) records results with a secret word that only the SQL editor can set.
create function public.record_external_check(p_token text, p_component text, p_ok boolean, p_ms int, p_detail text default '') returns text
language plpgsql security definer set search_path = public as $$
declare h text := (select status_token_hash from public.app_settings);
begin
  if h is null or coalesce(p_token, '') = '' then return 'not allowed'; end if;
  if encode(extensions.digest(p_token, 'sha256'), 'hex') <> h then return 'not allowed'; end if;
  if p_component not in ('website', 'api', 'database', 'auth', 'storage') then return 'not_found'; end if;
  if exists (select 1 from public.status_checks where source = 'external' and component = p_component and at > now() - interval '4 minutes') then return 'ok'; end if;
  insert into public.status_checks (component, ok, ms, source, detail) values (p_component, coalesce(p_ok, false), least(greatest(coalesce(p_ms, 0), 0), 120000), 'external', left(coalesce(p_detail, ''), 200));
  return 'ok';
end $$;
-- Checks from inside the database: it answers, the space used, errors in the app in the last hour. Run on a schedule (pg_cron, see below) or by an admin.
create function public.run_status_checks() returns jsonb language plpgsql security definer set search_path = public as $$
declare t0 timestamptz := clock_timestamp(); db bigint; files bigint; errs int; crashes int; out jsonb;
begin
  if not public.is_trusted() then raise exception 'not allowed'; end if;
  db := pg_database_size(current_database());
  files := coalesce((select sum((metadata->>'size')::bigint) from storage.objects), 0);
  select count(*), count(*) filter (where kind = 'crash') into errs, crashes from public.client_errors where created_at > now() - interval '1 hour';
  insert into public.status_checks (component, ok, ms, source, detail) values
    ('database', db < 0.9 * 524288000, (extract(epoch from clock_timestamp() - t0) * 1000)::int, 'scheduler', round(db / 1048576.0) || ' MB of 500 MB'),
    ('storage', files < 0.9 * 1073741824, null, 'scheduler', round(files / 1048576.0) || ' MB of 1,024 MB'),
    ('errors', crashes < 20 and errs < 200, null, 'scheduler', errs || ' problems, ' || crashes || ' crashes in the last hour');
  delete from public.status_checks where at < now() - interval '90 days';
  out := jsonb_build_object('db_bytes', db, 'file_bytes', files, 'errors', errs, 'crashes', crashes);
  return out;
end $$;
do $$ begin   -- every 10 minutes, where the database has a scheduler (Supabase: Database > Extensions > pg_cron)
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    perform cron.schedule('dedro-status-checks', '*/10 * * * *', 'select public.run_status_checks()');
  end if;
end $$;
create function public.admin_status() returns jsonb language plpgsql stable security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'not allowed'; end if;
  return jsonb_build_object(
    'last', coalesce((select jsonb_object_agg(component, jsonb_build_object('ok', ok, 'ms', ms, 'source', source, 'detail', detail, 'at', at)) from (
       select distinct on (component) component, ok, ms, source, detail, at from public.status_checks order by component, at desc) x), '{}'::jsonb),
    'latency', coalesce((select jsonb_object_agg(component, jsonb_build_object('p50', p50, 'p95', p95, 'n', n)) from (
       select component, percentile_cont(0.5) within group (order by ms)::int p50, percentile_cont(0.95) within group (order by ms)::int p95, count(*) n
       from public.status_checks where source in ('visitor', 'admin') and ms is not null and at > now() - interval '1 day' group by component) y), '{}'::jsonb),
    'history', coalesce((select jsonb_agg(jsonb_build_object('day', d, 'component', component, 'ok', okn, 'all', n) order by d, component) from (
       select date_trunc('day', at at time zone 'Asia/Kolkata')::date d, component, count(*) filter (where ok) okn, count(*) n
       from public.status_checks where at > now() - interval '14 days' group by 1, 2) z), '[]'::jsonb),
    'errors', jsonb_build_object('hour', (select count(*) from public.client_errors where created_at > now() - interval '1 hour'),
       'day', (select count(*) from public.client_errors where created_at > now() - interval '1 day'),
       'crashes_day', (select count(*) from public.client_errors where kind = 'crash' and created_at > now() - interval '1 day')),
    'signins_day', (select count(*) from auth.users where last_sign_in_at > now() - interval '1 day'),
    'email', jsonb_build_object('queued', (select count(*) from public.email_outbox where status in ('queued', 'sending')), 'failed', (select count(*) from public.email_outbox where status = 'failed'),
       'sent_day', (select count(*) from public.email_outbox where status = 'sent' and sent_at > now() - interval '1 day'), 'oldest_queued', (select min(created_at) from public.email_outbox where status = 'queued')),
    'complaints', jsonb_build_object('open', (select count(*) from public.complaints where status not in ('resolved', 'rejected', 'closed')),
       'overdue', (select count(*) from public.complaints where status not in ('resolved', 'rejected', 'closed') and resolve_due < now()),
       'escalated', (select count(*) from public.complaints where status = 'escalated')),
    'scheduler', exists (select 1 from pg_extension where extname = 'pg_cron'),
    'outside_checker', (select status_token_hash is not null from public.app_settings),
    'incidents', coalesce((select jsonb_agg(to_jsonb(i) order by i.started_at desc) from (select * from public.incidents order by started_at desc limit 30) i), '[]'::jsonb));
end $$;
create function public.admin_save_incident(p_id uuid, p_title text, p_impact text, p_status text, p_body text, p_published boolean default true) returns uuid
language plpgsql security definer set search_path = public as $$
declare i uuid;
begin
  if not public.is_admin() then raise exception 'not allowed'; end if;
  if char_length(btrim(coalesce(p_title, ''))) < 3 then raise exception 'reason_required'; end if;
  if p_id is null then
    insert into public.incidents (title, impact, status, body, published, created_by, resolved_at) values (left(btrim(p_title), 120), p_impact, p_status, left(coalesce(p_body, ''), 2000), coalesce(p_published, true), auth.uid(),
      case when p_status = 'resolved' then now() end) returning id into i;
  else
    update public.incidents set title = left(btrim(p_title), 120), impact = p_impact, status = p_status, body = left(coalesce(p_body, ''), 2000), published = coalesce(p_published, true), updated_at = now(),
      resolved_at = case when p_status = 'resolved' then coalesce(resolved_at, now()) else null end where id = p_id returning id into i;
    if i is null then raise exception 'not_found'; end if;
  end if;
  insert into public.admin_log (admin_id, action, target, detail) values (auth.uid(), 'incident_' || p_status, i::text, left(btrim(p_title), 300));
  return i;
end $$;

-- =============================================================================
-- 5. Guests are read-only, and every permission is written out.
-- =============================================================================
do $$ declare t text; begin
  foreach t in array array['complaints', 'complaint_updates', 'email_settings', 'email_outbox', 'incidents', 'status_checks'] loop
    execute format('create policy "guests are read-only (insert)" on public.%I as restrictive for insert to authenticated with check (not public.is_guest())', t);
    execute format('create policy "guests are read-only (update)" on public.%I as restrictive for update to authenticated using (not public.is_guest())', t);
    execute format('create policy "guests are read-only (delete)" on public.%I as restrictive for delete to authenticated using (not public.is_guest())', t);
    execute format('revoke all on public.%I from anon, authenticated', t); execute format('grant select on public.%I to authenticated', t);
  end loop;
end $$;
grant insert (applications, membership, messages, events), update (applications, membership, messages, events, updated_at) on public.email_settings to authenticated;
revoke all on sequence public.complaint_number from anon, authenticated;
do $$ declare f record; begin
  for f in select p.oid::regprocedure::text s from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname in ('my_second_step', 'log_second_step', 'second_step_wait',
    'admin_second_step_report', 'grievance_contact', 'admin_set_grievance', 'file_complaint', 'add_complaint_info', 'escalate_complaint', 'admin_update_complaint', 'admin_complaints',
    'queue_email', 'email_from_notice', 'email_booking', 'queue_due_emails', 'email_take', 'email_done', 'status_ping', 'public_status', 'record_status_check', 'record_external_check',
    'run_status_checks', 'admin_status', 'admin_save_incident') loop
    execute 'revoke all on function ' || f.s || ' from public, anon, authenticated';
  end loop;
end $$;
grant execute on function public.my_second_step(), public.log_second_step(text), public.second_step_wait(), public.admin_second_step_report(), public.admin_set_grievance(text, text, text, text, text, int, int),
  public.file_complaint(text, text, text, text), public.add_complaint_info(text, text), public.escalate_complaint(text, text), public.admin_update_complaint(uuid, text, text, boolean),
  public.admin_complaints(), public.record_status_check(text, boolean, int), public.run_status_checks(), public.admin_status(), public.admin_save_incident(uuid, text, text, text, text, boolean) to authenticated;
grant execute on function public.grievance_contact(), public.status_ping(), public.public_status(), public.record_external_check(text, text, boolean, int, text) to anon, authenticated;
grant execute on function public.queue_due_emails(), public.email_take(int), public.email_done(uuid, boolean, text, text), public.run_status_checks() to service_role;



-- ---- keep these last two lines ----
notify pgrst, 'reload schema';
insert into public.schema_migrations (version, name) values ('0016', 'prelaunch');

-- ##### 0017_exchange.sql #####
-- =============================================================================
-- Migration 0017: exchange (group chats and private communities; first written as 0016, renumbered before it ran anywhere live)
-- Run once in Supabase > SQL Editor. It keeps all data. Running it twice is refused. Never edit it after it has run anywhere.
-- =============================================================================
do $$ begin
  if to_regclass('public.schema_migrations') is null then
    raise exception 'Run the earlier migrations first: this database has no migration log yet (run supabase/adopt-baseline.sql once).';
  end if;
  if not exists (select 1 from public.schema_migrations where version = '0016') then
    raise exception 'Run the earlier migrations first: this database is not at 0016 yet.';
  end if;
  if exists (select 1 from public.schema_migrations where version = '0017') then
    raise exception 'Migration 0017 was already applied. Nothing was changed.';
  end if;
end $$;

-- ---- your changes go here (use alter table / create function; never drop a table that holds users' data) ----
-- Every new table needs: row level security, its rules, the three guest rules, and written permissions, for example:
--   grant select, insert, update, delete on public.my_table to authenticated;
-- Every new function needs: revoke all ... from public, anon;  grant execute ... to authenticated;  (Supabase no longer opens them by itself)



-- Phase 1 of the ecosystem plan (docs/ECOSYSTEM_PLAN.md): talking. Group chats, replies, reactions, polls, files, voice and video messages,
-- message search, private communities, company channels and community topics. One-to-one messages keep their table and their rules;
-- they only gain replies, reactions and files. Nothing existing is removed.

-- =============================================================================
-- 1. Files in chats. A private bucket. Each file lives in the sender's own folder (so the existing limit of 300 files and 150 MB a person
--    counts it), and can be opened only by the people who can read the message it belongs to.
-- =============================================================================
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('chat-files', 'chat-files', false, 15728640, array['image/jpeg','image/png','image/webp','image/gif','application/pdf','text/plain','text/csv',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document','application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  'application/vnd.openxmlformats-officedocument.presentationml.presentation','audio/webm','audio/ogg','audio/mp4','audio/mpeg','audio/aac','video/mp4','video/webm','video/quicktime'])
on conflict (id) do update set public = false, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;
alter table public.file_cleanup drop constraint file_cleanup_bucket_check;
alter table public.file_cleanup add constraint file_cleanup_bucket_check check (bucket in ('private-docs','motion-media','public-media','chat-files'));

-- =============================================================================
-- 2. One-to-one messages gain a reply, a file and nothing else. A message may be only a file.
-- =============================================================================
alter table public.messages add column reply_to uuid references public.messages(id) on delete set null,
  add column file_path text unique check (file_path is null or char_length(file_path) between 10 and 300),
  add column file_kind text check (file_kind in ('image', 'file', 'voice', 'video')),
  add column file_name text check (char_length(file_name) <= 120),
  add column file_size bigint check (file_size > 0 and file_size <= 15728640),
  add column file_seconds int check (file_seconds between 0 and 600),
  add constraint messages_file_complete check ((file_path is null) = (file_kind is null));
alter table public.messages drop constraint messages_body_check;
alter table public.messages add constraint messages_body_check check (char_length(body) <= 2000 and (char_length(btrim(body)) >= 1 or file_path is not null));
create index messages_reply_to on public.messages (reply_to) where reply_to is not null;

-- The file must already be uploaded, into the sender's own folder of chat-files.
create function public.chat_file_ok(p_path text, p_owner uuid) returns boolean
language sql stable security definer set search_path = public, storage as $$
  select p_path is null or (split_part(p_path, '/', 1) = p_owner::text and p_path !~ '\.\.'
    and exists (select 1 from storage.objects o where o.bucket_id = 'chat-files' and o.name = p_path)) $$;

create or replace function public.guard_message() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'INSERT' then
    if not public.is_trusted() then new.sender_id := auth.uid(); new.read_at := null; end if;
    if not public.is_connected(new.sender_id, new.recipient_id) then raise exception 'not_connected'; end if;
    if not public.is_trusted() and not public.chat_file_ok(new.file_path, new.sender_id) then raise exception 'file_missing'; end if;
    if new.reply_to is not null and not exists (select 1 from public.messages m where m.id = new.reply_to
        and least(m.sender_id, m.recipient_id) = least(new.sender_id, new.recipient_id) and greatest(m.sender_id, m.recipient_id) = greatest(new.sender_id, new.recipient_id)) then
      raise exception 'not_found';
    end if;
  else
    if new.body is distinct from old.body or new.sender_id is distinct from old.sender_id or new.recipient_id is distinct from old.recipient_id
       or new.reply_to is distinct from old.reply_to or new.file_path is distinct from old.file_path or new.file_kind is distinct from old.file_kind
       or new.file_name is distinct from old.file_name or new.file_size is distinct from old.file_size or new.file_seconds is distinct from old.file_seconds then
      raise exception 'not allowed';
    end if;
  end if;
  return new;
end $$;

-- The chat list says "Photo" or "Voice message" for a message that is only a file.
create or replace function public.my_chats() returns table (peer uuid, body text, mine boolean, created_at timestamptz, unread bigint)
language sql stable security definer set search_path = public as $$
  with m as (select case when sender_id = auth.uid() then recipient_id else sender_id end p, * from public.messages where (sender_id = auth.uid() or recipient_id = auth.uid()) and not exists (select 1 from public.blocks b where b.blocker_id = auth.uid() and b.blocked_id = sender_id)),
  l as (select distinct on (p) p, case when m.body = '' then case m.file_kind when 'voice' then 'Voice message' when 'video' then 'Video' when 'image' then 'Photo' else 'File' end else m.body end body, m.sender_id = auth.uid() mine, m.created_at from m order by p, m.created_at desc)
  select l.p, l.body, l.mine, l.created_at, (select count(*) from m where m.p = l.p and m.recipient_id = auth.uid() and m.read_at is null) from l order by l.created_at desc limit 200 $$;

-- =============================================================================
-- 3. Group chats. Owner (one), admins and members. Only members read and write; people you blocked are hidden from you.
-- =============================================================================
create table public.conversations (
  id               uuid primary key default gen_random_uuid(),
  title            text not null check (char_length(btrim(title)) between 2 and 80),
  about            text not null default '' check (char_length(about) <= 300),
  created_by       uuid not null references public.profiles(id) on delete cascade default auth.uid(),
  only_admins_post boolean not null default false,
  last_message_at  timestamptz not null default now(),
  created_at       timestamptz not null default now()
);
create table public.conversation_members (
  conversation_id uuid not null references public.conversations(id) on delete cascade,
  user_id         uuid not null references public.profiles(id) on delete cascade,
  role            text not null default 'member' check (role in ('owner', 'admin', 'member')),
  added_by        uuid references public.profiles(id) on delete set null,
  joined_at       timestamptz not null default now(),
  last_read_at    timestamptz not null default now(),
  muted           boolean not null default false,
  primary key (conversation_id, user_id)
);
create index conversation_members_user on public.conversation_members (user_id);
create index conversation_members_added_by on public.conversation_members (added_by);
create index conversations_created_by on public.conversations (created_by);
create unique index conversation_one_owner on public.conversation_members (conversation_id) where role = 'owner';
create table public.group_messages (
  id              uuid primary key default gen_random_uuid(),
  conversation_id uuid not null references public.conversations(id) on delete cascade,
  sender_id       uuid not null references public.profiles(id) on delete cascade default auth.uid(),
  kind            text not null default 'text' check (kind in ('text', 'poll', 'system')),
  body            text not null default '' check (char_length(body) <= 2000),
  reply_to        uuid references public.group_messages(id) on delete set null,
  file_path       text unique check (file_path is null or char_length(file_path) between 10 and 300),
  file_kind       text check (file_kind in ('image', 'file', 'voice', 'video')),
  file_name       text check (char_length(file_name) <= 120),
  file_size       bigint check (file_size > 0 and file_size <= 15728640),
  file_seconds    int check (file_seconds between 0 and 600),
  created_at      timestamptz not null default now(),
  check ((file_path is null) = (file_kind is null)),
  check (kind <> 'text' or char_length(btrim(body)) >= 1 or file_path is not null)
);
create index group_messages_recent on public.group_messages (conversation_id, created_at desc);
create index group_messages_sender on public.group_messages (sender_id);
create index group_messages_reply_to on public.group_messages (reply_to) where reply_to is not null;

create function public.conv_role(p uuid) returns text language sql stable security definer set search_path = public as $$
  select role from public.conversation_members where conversation_id = p and user_id = auth.uid() $$;
create function public.is_conv_member(p uuid) returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.conversation_members where conversation_id = p and user_id = auth.uid()) $$;

alter table public.conversations enable row level security;
alter table public.conversation_members enable row level security;
alter table public.group_messages enable row level security;
create policy "members read the group" on public.conversations for select to authenticated using (public.is_conv_member(id));
create policy "admins change the group" on public.conversations for update to authenticated using (public.conv_role(id) in ('owner', 'admin')) with check (public.conv_role(id) in ('owner', 'admin'));
create policy "the owner deletes the group" on public.conversations for delete to authenticated using (public.conv_role(id) = 'owner');
create policy "members see members" on public.conversation_members for select to authenticated using (public.is_conv_member(conversation_id));
create policy "you change your own reading and sound" on public.conversation_members for update to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy "members read messages" on public.group_messages for select to authenticated using (public.is_conv_member(conversation_id));
create policy "hide people you blocked" on public.group_messages as restrictive for select to authenticated using (not public.i_blocked(sender_id));
create policy "members write" on public.group_messages for insert to authenticated with check (sender_id = auth.uid() and kind = 'text' and public.is_conv_member(conversation_id));
create policy "the sender or an admin deletes" on public.group_messages for delete to authenticated using (sender_id = auth.uid() or public.conv_role(conversation_id) in ('owner', 'admin'));

create function public.guard_conversation() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if not public.is_trusted() and (new.id is distinct from old.id or new.created_by is distinct from old.created_by or new.created_at is distinct from old.created_at
     or (new.last_message_at is distinct from old.last_message_at and coalesce(current_setting('dedro.chat_touch', true), '') <> 'on')) then raise exception 'not allowed'; end if;
  return new;
end $$;
create trigger conversations_guard before update on public.conversations for each row execute function public.guard_conversation();
create function public.guard_conv_member() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if not public.is_trusted() and coalesce(current_setting('dedro.chat_admin', true), '') <> 'on'
     and (new.role is distinct from old.role or new.user_id is distinct from old.user_id or new.conversation_id is distinct from old.conversation_id
          or new.added_by is distinct from old.added_by or new.joined_at is distinct from old.joined_at) then raise exception 'not allowed'; end if;
  if new.last_read_at > now() then new.last_read_at := now(); end if;
  return new;
end $$;
create trigger conversation_members_guard before update on public.conversation_members for each row execute function public.guard_conv_member();
create function public.guard_group_message() returns trigger language plpgsql security definer set search_path = public as $$
declare c public.conversations;
begin
  select * into c from public.conversations where id = new.conversation_id;
  if not public.is_trusted() then
    new.sender_id := auth.uid(); new.created_at := now();
    if c.only_admins_post and coalesce(public.conv_role(new.conversation_id), '') not in ('owner', 'admin') then raise exception 'admins_only'; end if;
    if not public.chat_file_ok(new.file_path, new.sender_id) then raise exception 'file_missing'; end if;
  end if;
  if new.reply_to is not null and not exists (select 1 from public.group_messages m where m.id = new.reply_to and m.conversation_id = new.conversation_id) then raise exception 'not_found'; end if;
  perform set_config('dedro.chat_touch', 'on', true);
  update public.conversations set last_message_at = now() where id = new.conversation_id;
  perform set_config('dedro.chat_touch', 'off', true);
  return new;
end $$;
create trigger group_messages_guard before insert on public.group_messages for each row execute function public.guard_group_message();
create trigger group_messages_rate before insert on public.group_messages for each row execute function public.rate_limit('sender_id', '100', '1 hour');


-- Starting, filling and leaving a group happen only through these functions, so the rules cannot be skipped.
-- You can add only people you are connected with, and nobody who blocked you or whom you blocked. At most 256 members.
create function public.chat_can_add(p_user uuid) returns boolean language sql stable security definer set search_path = public as $$
  select p_user <> auth.uid() and public.is_connected(auth.uid(), p_user) and not public.either_blocked(p_user)
     and not exists (select 1 from public.account_status s where s.user_id = p_user and s.suspended_at is not null) $$;

create function public.create_group(p_title text, p_members uuid[], p_about text default '') returns uuid
language plpgsql security definer set search_path = public as $$
declare g uuid; u uuid; n int := 0;
begin
  if auth.uid() is null or public.is_guest() then raise exception 'sign_in_required'; end if;
  if coalesce(array_length(p_members, 1), 0) = 0 then raise exception 'pick_people'; end if;
  if array_length(p_members, 1) > 255 then raise exception 'too_many_people'; end if;
  insert into public.conversations (title, about, created_by) values (btrim(p_title), left(coalesce(btrim(p_about), ''), 300), auth.uid()) returning id into g;
  insert into public.conversation_members (conversation_id, user_id, role, added_by) values (g, auth.uid(), 'owner', auth.uid());
  foreach u in array (select array_agg(distinct x) from unnest(p_members) x) loop
    if not public.chat_can_add(u) then raise exception 'not_connected'; end if;
    insert into public.conversation_members (conversation_id, user_id, role, added_by) values (g, u, 'member', auth.uid());
    perform public.tell(u, auth.uid(), 'network', public.name_of(auth.uid()) || ' added you to ' || btrim(p_title), '', '/messages/group/' || g);
    n := n + 1;
  end loop;
  insert into public.group_messages (conversation_id, sender_id, kind, body) values (g, auth.uid(), 'system', public.name_of(auth.uid()) || ' started the group');
  return g;
end $$;

create function public.add_group_members(p_conversation uuid, p_members uuid[]) returns int
language plpgsql security definer set search_path = public as $$
declare u uuid; n int := 0; t text;
begin
  if auth.uid() is null or public.is_guest() then raise exception 'sign_in_required'; end if;
  if coalesce(public.conv_role(p_conversation), '') not in ('owner', 'admin') then raise exception 'not allowed'; end if;
  if (select count(*) from public.conversation_members where conversation_id = p_conversation) + coalesce(array_length(p_members, 1), 0) > 256 then raise exception 'too_many_people'; end if;
  select title into t from public.conversations where id = p_conversation;
  foreach u in array (select array_agg(distinct x) from unnest(p_members) x) loop
    if exists (select 1 from public.conversation_members where conversation_id = p_conversation and user_id = u) then continue; end if;
    if not public.chat_can_add(u) then raise exception 'not_connected'; end if;
    insert into public.conversation_members (conversation_id, user_id, role, added_by) values (p_conversation, u, 'member', auth.uid());
    insert into public.group_messages (conversation_id, sender_id, kind, body) values (p_conversation, auth.uid(), 'system', public.name_of(auth.uid()) || ' added ' || public.name_of(u));
    perform public.tell(u, auth.uid(), 'network', public.name_of(auth.uid()) || ' added you to ' || t, '', '/messages/group/' || p_conversation);
    n := n + 1;
  end loop;
  return n;
end $$;

create function public.remove_group_member(p_conversation uuid, p_user uuid) returns text
language plpgsql security definer set search_path = public as $$
declare me text := public.conv_role(p_conversation); them text;
begin
  if auth.uid() is null or public.is_guest() then return 'sign_in_required'; end if;
  select role into them from public.conversation_members where conversation_id = p_conversation and user_id = p_user;
  if them is null then return 'not_found'; end if;
  if p_user = auth.uid() then return 'use_leave'; end if;
  if me = 'owner' or (me = 'admin' and them = 'member') then
    delete from public.conversation_members where conversation_id = p_conversation and user_id = p_user;
    insert into public.group_messages (conversation_id, sender_id, kind, body) values (p_conversation, auth.uid(), 'system', public.name_of(auth.uid()) || ' removed ' || public.name_of(p_user));
    return 'ok';
  end if;
  return 'not allowed';
end $$;

-- Leaving: if the owner leaves, the longest-standing admin (or else member) becomes the owner. The last person to leave deletes the group.
create function public.leave_group(p_conversation uuid) returns text
language plpgsql security definer set search_path = public as $$
declare me text := public.conv_role(p_conversation); heir uuid;
begin
  if me is null then return 'not_found'; end if;
  delete from public.conversation_members where conversation_id = p_conversation and user_id = auth.uid();
  if not exists (select 1 from public.conversation_members where conversation_id = p_conversation) then
    delete from public.conversations where id = p_conversation; return 'ok';
  end if;
  if me = 'owner' then
    select user_id into heir from public.conversation_members where conversation_id = p_conversation order by (role = 'admin') desc, joined_at limit 1;
    perform set_config('dedro.chat_admin', 'on', true);
    update public.conversation_members set role = 'owner' where conversation_id = p_conversation and user_id = heir;
    perform set_config('dedro.chat_admin', 'off', true);
  end if;
  insert into public.group_messages (conversation_id, sender_id, kind, body) values (p_conversation, auth.uid(), 'system', public.name_of(auth.uid()) || ' left');
  return 'ok';
end $$;

create function public.set_group_role(p_conversation uuid, p_user uuid, p_role text) returns text
language plpgsql security definer set search_path = public as $$
begin
  if public.conv_role(p_conversation) is distinct from 'owner' then return 'not allowed'; end if;
  if p_role not in ('admin', 'member', 'owner') or p_user = auth.uid() then return 'not allowed'; end if;
  if not exists (select 1 from public.conversation_members where conversation_id = p_conversation and user_id = p_user) then return 'not_found'; end if;
  perform set_config('dedro.chat_admin', 'on', true);
  if p_role = 'owner' then update public.conversation_members set role = 'admin' where conversation_id = p_conversation and user_id = auth.uid(); end if;
  update public.conversation_members set role = p_role where conversation_id = p_conversation and user_id = p_user;
  perform set_config('dedro.chat_admin', 'off', true);
  return 'ok';
end $$;

-- Your groups, newest activity first, with the last message and how many you have not read.
create function public.my_groups() returns table (id uuid, title text, role text, members bigint, last_body text, last_sender text, last_at timestamptz, unread bigint, muted boolean)
language sql stable security definer set search_path = public as $$
  select c.id, c.title, m.role, (select count(*) from public.conversation_members x where x.conversation_id = c.id),
    l.body, l.sender, coalesce(l.created_at, c.created_at),
    (select count(*) from public.group_messages g where g.conversation_id = c.id and g.created_at > m.last_read_at and g.sender_id <> auth.uid() and g.kind <> 'system' and not public.i_blocked(g.sender_id)),
    m.muted
  from public.conversation_members m join public.conversations c on c.id = m.conversation_id
  left join lateral (select case when g.kind = 'poll' then 'Poll: ' || g.body when g.body = '' then case g.file_kind when 'voice' then 'Voice message' when 'video' then 'Video' when 'image' then 'Photo' else 'File' end else g.body end body,
      case when g.kind = 'system' then null when g.sender_id = auth.uid() then 'You' else public.name_of(g.sender_id) end sender, g.created_at
    from public.group_messages g where g.conversation_id = c.id and not public.i_blocked(g.sender_id) order by g.created_at desc limit 1) l on true
  where m.user_id = auth.uid() order by coalesce(l.created_at, c.created_at) desc limit 200 $$;

-- =============================================================================
-- 4. Reactions (six kinds) on one-to-one and group messages. Only people who can read the message can react.
-- =============================================================================
create table public.chat_reactions (
  id               bigint generated always as identity primary key,
  dm_id            uuid references public.messages(id) on delete cascade,
  group_message_id uuid references public.group_messages(id) on delete cascade,
  user_id          uuid not null references public.profiles(id) on delete cascade default auth.uid(),
  emoji            text not null check (emoji in ('👍', '❤️', '😂', '🎉', '🙏', '👀')),
  created_at       timestamptz not null default now(),
  check (num_nonnulls(dm_id, group_message_id) = 1)
);
create unique index chat_reactions_dm on public.chat_reactions (dm_id, user_id, emoji) where dm_id is not null;
create unique index chat_reactions_group on public.chat_reactions (group_message_id, user_id, emoji) where group_message_id is not null;
create index chat_reactions_user on public.chat_reactions (user_id);
create function public.can_read_chat(p_dm uuid, p_group uuid) returns boolean language sql stable security definer set search_path = public as $$
  select case when p_dm is not null then exists (select 1 from public.messages m where m.id = p_dm and auth.uid() in (m.sender_id, m.recipient_id))
              else exists (select 1 from public.group_messages g where g.id = p_group and public.is_conv_member(g.conversation_id)) end $$;
alter table public.chat_reactions enable row level security;
create policy "readers see reactions" on public.chat_reactions for select to authenticated using (public.can_read_chat(dm_id, group_message_id));
create policy "readers react" on public.chat_reactions for insert to authenticated with check (user_id = auth.uid() and public.can_read_chat(dm_id, group_message_id));
create policy "take your reaction back" on public.chat_reactions for delete to authenticated using (user_id = auth.uid());
create trigger chat_reactions_rate before insert on public.chat_reactions for each row execute function public.rate_limit('user_id', '300', '1 hour');

-- =============================================================================
-- 5. Polls in group chats. One question, 2 to 10 answers, one or several choices, an optional closing time.
-- =============================================================================
create table public.chat_polls (
  message_id uuid primary key references public.group_messages(id) on delete cascade,
  options    text[] not null check (array_length(options, 1) between 2 and 10),
  multiple   boolean not null default false,
  closes_at  timestamptz
);
create table public.chat_poll_votes (
  message_id uuid not null references public.chat_polls(message_id) on delete cascade,
  user_id    uuid not null references public.profiles(id) on delete cascade default auth.uid(),
  option     smallint not null check (option between 0 and 9),
  created_at timestamptz not null default now(),
  primary key (message_id, user_id, option)
);
create index chat_poll_votes_user on public.chat_poll_votes (user_id);
alter table public.chat_polls enable row level security;
alter table public.chat_poll_votes enable row level security;
create policy "members see polls" on public.chat_polls for select to authenticated using (public.can_read_chat(null, message_id));
create policy "members see votes" on public.chat_poll_votes for select to authenticated using (public.can_read_chat(null, message_id));

create function public.send_chat_poll(p_conversation uuid, p_question text, p_options text[], p_multiple boolean default false, p_closes_at timestamptz default null) returns uuid
language plpgsql security definer set search_path = public as $$
declare m uuid; o text[];
begin
  if auth.uid() is null or public.is_guest() then raise exception 'sign_in_required'; end if;
  if not public.is_conv_member(p_conversation) then raise exception 'not allowed'; end if;
  select array_agg(left(btrim(x), 100)) into o from unnest(p_options) x where char_length(btrim(x)) > 0;
  if char_length(btrim(coalesce(p_question, ''))) < 3 or coalesce(array_length(o, 1), 0) not between 2 and 10 then raise exception 'poll_incomplete'; end if;
  if p_closes_at is not null and p_closes_at < now() + interval '5 minutes' then raise exception 'poll_date'; end if;
  insert into public.group_messages (conversation_id, sender_id, kind, body) values (p_conversation, auth.uid(), 'poll', left(btrim(p_question), 200)) returning id into m;
  insert into public.chat_polls (message_id, options, multiple, closes_at) values (m, o, coalesce(p_multiple, false), p_closes_at);
  return m;
end $$;

create function public.vote_chat_poll(p_message uuid, p_options int[]) returns text
language plpgsql security definer set search_path = public as $$
declare p public.chat_polls; x int;
begin
  if auth.uid() is null or public.is_guest() then return 'sign_in_required'; end if;
  select * into p from public.chat_polls where message_id = p_message;
  if not found or not public.can_read_chat(null, p_message) then return 'not_found'; end if;
  if p.closes_at is not null and p.closes_at < now() then return 'poll_closed'; end if;
  if not p.multiple and coalesce(array_length(p_options, 1), 0) > 1 then return 'one_answer'; end if;
  delete from public.chat_poll_votes where message_id = p_message and user_id = auth.uid();
  foreach x in array coalesce(p_options, '{}') loop
    if x < 0 or x >= array_length(p.options, 1) then raise exception 'not_found'; end if;
    insert into public.chat_poll_votes (message_id, user_id, option) values (p_message, auth.uid(), x) on conflict do nothing;
  end loop;
  return 'ok';
end $$;

-- =============================================================================
-- 6. Searching your own messages: one-to-one and groups. Only what you can read; people you blocked are left out.
-- =============================================================================
create function public.search_my_messages(p_q text, p_limit int default 30) returns table (kind text, chat_id uuid, chat_title text, message_id uuid, body text, sender text, created_at timestamptz)
language sql stable security definer set search_path = public as $$
  with w as (select '%' || replace(replace(replace(left(btrim(coalesce(p_q, '')), 60), '\', '\\'), '%', '\%'), '_', '\_') || '%' pat where char_length(btrim(coalesce(p_q, ''))) >= 2 and auth.uid() is not null),
  d as (select 'person'::text kind, case when m.sender_id = auth.uid() then m.recipient_id else m.sender_id end chat_id, m.id, m.body, m.sender_id, m.created_at
        from public.messages m, w where (m.sender_id = auth.uid() or m.recipient_id = auth.uid()) and (m.body ilike w.pat or m.file_name ilike w.pat)
        order by m.created_at desc limit 200),
  g as (select 'group'::text kind, x.conversation_id chat_id, x.id, x.body, x.sender_id, x.created_at
        from public.group_messages x join public.conversation_members cm on cm.conversation_id = x.conversation_id and cm.user_id = auth.uid(), w
        where x.kind <> 'system' and (x.body ilike w.pat or x.file_name ilike w.pat) order by x.created_at desc limit 200)
  select a.kind, a.chat_id, case when a.kind = 'group' then (select title from public.conversations where id = a.chat_id) else public.name_of(a.chat_id) end,
    a.id, a.body, case when a.sender_id = auth.uid() then 'You' else public.name_of(a.sender_id) end, a.created_at
  from (select * from d union all select * from g) a where not public.i_blocked(a.sender_id)
  order by a.created_at desc limit least(greatest(coalesce(p_limit, 30), 1), 100) $$;
do $$ begin
  if exists (select 1 from pg_opclass o join pg_namespace n on n.oid = o.opcnamespace where o.opcname = 'gin_trgm_ops' and n.nspname = 'extensions') then
    execute 'create index if not exists group_messages_body_trgm on public.group_messages using gin (body extensions.gin_trgm_ops)';
    execute 'create index if not exists messages_body_trgm on public.messages using gin (body extensions.gin_trgm_ops)';
  end if;
end $$;

-- =============================================================================
-- 7. Files: who may open them, and the clean-up list when a message goes.
-- =============================================================================
create policy "dedro: chat files into your own folder" on storage.objects for insert to authenticated
  with check (bucket_id = 'chat-files' and (storage.foldername(name))[1] = auth.uid()::text and name !~ '\.\.' and not public.is_guest());
create policy "dedro: chat files for those who can read the message" on storage.objects for select to authenticated
  using (bucket_id = 'chat-files' and ((storage.foldername(name))[1] = auth.uid()::text
    or exists (select 1 from public.messages m where m.file_path = objects.name and auth.uid() in (m.sender_id, m.recipient_id))
    or exists (select 1 from public.group_messages g where g.file_path = objects.name and public.is_conv_member(g.conversation_id))));
create policy "dedro: delete your own chat files" on storage.objects for delete to authenticated
  using (bucket_id = 'chat-files' and (storage.foldername(name))[1] = auth.uid()::text);
create function public.queue_chat_file() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if old.file_path is not null then insert into public.file_cleanup (bucket, path, owner_id) values ('chat-files', old.file_path, old.sender_id) on conflict (path) do nothing; end if;
  return old;
end $$;
create trigger messages_file_cleanup after delete on public.messages for each row execute function public.queue_chat_file();
create trigger group_messages_file_cleanup after delete on public.group_messages for each row execute function public.queue_chat_file();

-- =============================================================================
-- 8. Reporting a chat message. The words are copied into the report when it is made, because DEDRO's team cannot read private chats.
-- =============================================================================
alter table public.reports drop constraint reports_target_type_check;
alter table public.reports add constraint reports_target_type_check check (target_type in ('post', 'comment', 'profile', 'company', 'listing', 'message'));
alter table public.reports add column excerpt text not null default '' check (char_length(excerpt) <= 2000);
create function public.guard_report_excerpt() returns trigger language plpgsql security definer set search_path = public as $$
declare b text;
begin
  if new.target_type = 'message' then
    select coalesce(nullif(m.body, ''), '[' || coalesce(m.file_kind, 'message') || ']') into b from public.messages m where m.id = new.target_id and new.reporter_id in (m.sender_id, m.recipient_id);
    if b is null then select coalesce(nullif(g.body, ''), '[' || coalesce(g.file_kind, 'message') || ']') into b from public.group_messages g
      join public.conversation_members cm on cm.conversation_id = g.conversation_id and cm.user_id = new.reporter_id where g.id = new.target_id; end if;
    if b is null then raise exception 'not_found'; end if;
    new.excerpt := left(b, 2000);
  elsif not public.is_trusted() then new.excerpt := '';
  end if;
  return new;
end $$;
create trigger reports_excerpt before insert on public.reports for each row execute function public.guard_report_excerpt();
-- An admin may remove a reported group message (the report keeps the copied words).
create function public.admin_remove_reported_message(p_report uuid) returns text
language plpgsql security definer set search_path = public as $$
declare r public.reports;
begin
  if not public.is_admin() then return 'not allowed'; end if;
  select * into r from public.reports where id = p_report and target_type = 'message';
  if not found then return 'not_found'; end if;
  delete from public.group_messages where id = r.target_id;
  if not found then delete from public.messages where id = r.target_id; end if;
  update public.reports set status = 'resolved' where id = p_report;
  insert into public.admin_log (admin_id, action, target, detail) values (auth.uid(), 'remove_message', r.target_id::text, left(r.reason, 300));
  return 'ok';
end $$;


-- =============================================================================
-- 9. Communities: private ones, company channels, topics.
--    Private: everybody sees the name and description; only members read the discussions and the member list. People ask to join; the owner
--    or a moderator says yes. A channel belongs to a company: only the company's team starts discussions there, everybody who joined can reply.
-- =============================================================================
alter table public.communities add column visibility text not null default 'public' check (visibility in ('public', 'private')),
  add column company_id uuid references public.companies(id) on delete cascade,
  add column topic text not null default '' check (char_length(topic) <= 40);
create unique index communities_one_channel on public.communities (company_id) where company_id is not null;

create function public.community_open(p uuid) returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.communities c where c.id = p and (c.visibility = 'public' or public.is_member(c.id) or public.can_moderate(c.id))) $$;
-- Who may start a discussion: every member, except in a channel, where only the company's team may (replies are open to members).
create function public.can_start_thread(p uuid) returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.communities c where c.id = p and (c.company_id is null or public.is_company_member(c.company_id) or public.can_moderate(c.id))) $$;

create policy "private discussions for members" on public.threads as restrictive for select to authenticated using (public.community_open(community_id));
create policy "private member lists for members" on public.community_members as restrictive for select to authenticated using (public.community_open(community_id));
create policy "channels: the team starts discussions" on public.threads as restrictive for insert to authenticated with check (parent_id is not null or public.can_start_thread(community_id));
create policy "private: join by request" on public.community_members as restrictive for insert to authenticated
  with check (exists (select 1 from public.communities c where c.id = community_id and (c.visibility = 'public' or c.created_by = auth.uid())) or public.is_trusted());

create function public.guard_community() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if public.is_trusted() then return new; end if;
  if tg_op = 'INSERT' then
    if coalesce(current_setting('dedro.make_channel', true), '') <> 'on' then new.company_id := null; end if;          -- channels are made with create_company_channel only
  elsif new.company_id is distinct from old.company_id then raise exception 'not allowed';
  end if;
  return new;
end $$;
create trigger communities_guard before insert or update on public.communities for each row execute function public.guard_community();

create table public.community_requests (
  community_id uuid not null references public.communities(id) on delete cascade,
  user_id      uuid not null references public.profiles(id) on delete cascade default auth.uid(),
  note         text not null default '' check (char_length(note) <= 300),
  created_at   timestamptz not null default now(),
  primary key (community_id, user_id)
);
create index community_requests_user on public.community_requests (user_id);
alter table public.community_requests enable row level security;
create policy "you and the moderators see a request" on public.community_requests for select to authenticated using (user_id = auth.uid() or public.can_moderate(community_id));
create policy "ask to join a private community" on public.community_requests for insert to authenticated
  with check (user_id = auth.uid() and not public.is_member(community_id) and exists (select 1 from public.communities c where c.id = community_id and c.visibility = 'private'));
create policy "take back or turn down" on public.community_requests for delete to authenticated using (user_id = auth.uid() or public.can_moderate(community_id));
create trigger community_requests_rate before insert on public.community_requests for each row execute function public.rate_limit('user_id', '30', '1 day');
create function public.tell_community_request() returns trigger language plpgsql security definer set search_path = public as $$
declare c public.communities;
begin
  select * into c from public.communities where id = new.community_id;
  perform public.tell(c.created_by, new.user_id, 'community', public.name_of(new.user_id) || ' asks to join ' || c.name, left(new.note, 200), '/community/' || c.id);
  return new;
end $$;
create trigger community_requests_tell after insert on public.community_requests for each row execute function public.tell_community_request();

create function public.answer_join_request(p_community uuid, p_user uuid, p_yes boolean) returns text
language plpgsql security definer set search_path = public as $$
declare c public.communities;
begin
  if not public.can_moderate(p_community) then return 'not allowed'; end if;
  select * into c from public.communities where id = p_community;
  delete from public.community_requests where community_id = p_community and user_id = p_user;
  if not found then return 'not_found'; end if;
  if p_yes then
    insert into public.community_members (community_id, user_id) values (p_community, p_user) on conflict do nothing;
    perform public.notify(p_user, 'community', 'You joined ' || c.name, '', '/community/' || p_community);
  end if;
  return 'ok';
end $$;

-- A company's channel: one per company, made by its owner or a teammate who may edit the company. It does not count as one of your communities.
create function public.create_company_channel(p_company uuid) returns uuid
language plpgsql security definer set search_path = public as $$
declare co public.companies; c uuid; nm text;
begin
  if auth.uid() is null or public.is_guest() then raise exception 'sign_in_required'; end if;
  select * into co from public.companies where id = p_company;
  if not found then raise exception 'not_found'; end if;
  if co.owner_id is distinct from auth.uid() and not public.company_can(p_company, 'profile', 'w') then raise exception 'not allowed'; end if;
  if co.status <> 'approved' then raise exception 'company_not_approved'; end if;
  select id into c from public.communities where company_id = p_company;
  if c is not null then return c; end if;
  nm := left(btrim(co.name), 51) || ' Channel';
  if exists (select 1 from public.communities where lower(name) = lower(nm)) then nm := left(btrim(co.name), 44) || ' Channel ' || left(p_company::text, 6); end if;
  perform set_config('dedro.make_channel', 'on', true);
  insert into public.communities (created_by, name, description, company_id, topic)
  values (auth.uid(), nm, left('News and questions from ' || co.name || '.', 500), p_company, left(coalesce(co.industry, ''), 40)) returning id into c;
  perform set_config('dedro.make_channel', 'off', true);
  insert into public.community_members (community_id, user_id) values (c, auth.uid()) on conflict do nothing;
  return c;
end $$;
-- People who joined a channel hear about each new discussion the company starts (at most 500 people).
create function public.tell_channel_post() returns trigger language plpgsql security definer set search_path = public as $$
declare c public.communities;
begin
  if new.parent_id is not null then return new; end if;
  select * into c from public.communities where id = new.community_id;
  if c.company_id is null then return new; end if;
  insert into public.notifications (user_id, kind, title, body, link)
  select m.user_id, 'business', left(c.name || ': ' || coalesce(nullif(new.title, ''), left(new.body, 80)), 160), '', '/community/' || c.id
  from public.community_members m where m.community_id = c.id and m.user_id <> new.author_id and not exists (select 1 from public.blocks b where b.blocker_id = m.user_id and b.blocked_id = new.author_id) limit 500;
  return new;
end $$;
create trigger threads_tell_channel after insert on public.threads for each row execute function public.tell_channel_post();

-- =============================================================================
-- 10. Plan limits: groups you started count like communities do; company channels do not count as your communities.
-- =============================================================================
insert into public.entitlements (key, audience, label, free_limit, pro_limit, business_limit, sort) values ('group_chats', 'all', 'Group chats you started', 5, 20, 100, 6);
create or replace function public.plan_used(p_user uuid, p_key text) returns bigint
language sql stable security definer set search_path = public as $$
  select case p_key
    when 'ai_questions_day' then (select coalesce(sum(n), 0) from public.ai_usage where user_id = p_user and day = current_date)
    when 'posters_month' then (select coalesce(sum(n), 0) from public.poster_usage where user_id = p_user and month = date_trunc('month', current_date)::date)
    when 'events_open' then (select count(*) from public.events where created_by = p_user and starts_at > now())
    when 'communities' then (select count(*) from public.communities where created_by = p_user and company_id is null)
    when 'group_chats' then (select count(*) from public.conversations where created_by = p_user)
    when 'deals' then (select count(*) from public.deals where user_id = p_user and stage not in ('invested', 'passed', 'archived'))
    when 'portfolios' then (select count(*) from public.portfolios where user_id = p_user)
    when 'watchlist' then (select count(*) from public.watchlist where user_id = p_user)
    when 'research_notes' then (select count(*) from public.research_notes where user_id = p_user)
    when 'companies' then (select count(*) from public.companies where owner_id = p_user and archived_at is null and status <> 'rejected')
    when 'team_members' then (select count(*) from public.company_members m join public.companies c on c.id = m.company_id where c.owner_id = p_user and m.role <> 'owner' and m.status in ('invited', 'active'))
    when 'open_roles' then (select count(*) from public.jobs j join public.companies c on c.id = j.company_id where c.owner_id = p_user and j.is_open)
    when 'open_rounds' then (select count(*) from public.campaigns r join public.companies c on c.id = r.company_id where c.owner_id = p_user and r.status = 'open' and r.review_status <> 'rejected')
    else 0 end::bigint $$;
create trigger conversations_plan_limit before insert on public.conversations for each row execute function public.enforce_plan_limit('group_chats', 'created_by');
drop trigger communities_plan_limit on public.communities;
create trigger communities_plan_limit before insert on public.communities for each row when (new.company_id is null) execute function public.enforce_plan_limit('communities', 'created_by');

-- =============================================================================
-- 11. Guests are read-only, and every permission is written out.
-- =============================================================================
do $$ declare t text; begin
  foreach t in array array['conversations', 'conversation_members', 'group_messages', 'chat_reactions', 'chat_polls', 'chat_poll_votes', 'community_requests'] loop
    execute format('create policy "guests are read-only (insert)" on public.%I as restrictive for insert to authenticated with check (not public.is_guest())', t);
    execute format('create policy "guests are read-only (update)" on public.%I as restrictive for update to authenticated using (not public.is_guest())', t);
    execute format('create policy "guests are read-only (delete)" on public.%I as restrictive for delete to authenticated using (not public.is_guest())', t);
    execute format('revoke all on public.%I from anon, authenticated', t); execute format('grant select on public.%I to authenticated', t);
  end loop;
end $$;
grant update (title, about, only_admins_post) on public.conversations to authenticated;
grant delete on public.conversations to authenticated;
grant update (last_read_at, muted) on public.conversation_members to authenticated;
grant insert (conversation_id, body, reply_to, file_path, file_kind, file_name, file_size, file_seconds), delete on public.group_messages to authenticated;
grant insert (dm_id, group_message_id, emoji), delete on public.chat_reactions to authenticated;
grant insert (community_id, note), delete on public.community_requests to authenticated;
do $$ declare f record; begin
  for f in select p.oid::regprocedure::text s from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname in ('chat_file_ok', 'guard_message', 'conv_role', 'is_conv_member',
    'guard_conversation', 'guard_conv_member', 'guard_group_message', 'chat_can_add', 'create_group', 'add_group_members', 'remove_group_member', 'leave_group', 'set_group_role', 'my_groups',
    'can_read_chat', 'send_chat_poll', 'vote_chat_poll', 'search_my_messages', 'queue_chat_file', 'guard_report_excerpt', 'admin_remove_reported_message', 'community_open', 'can_start_thread',
    'guard_community', 'tell_community_request', 'answer_join_request', 'create_company_channel', 'tell_channel_post', 'plan_used') loop
    execute 'revoke all on function ' || f.s || ' from public, anon, authenticated';
  end loop;
end $$;
grant execute on function public.conv_role(uuid), public.is_conv_member(uuid), public.create_group(text, uuid[], text), public.add_group_members(uuid, uuid[]),
  public.remove_group_member(uuid, uuid), public.leave_group(uuid), public.set_group_role(uuid, uuid, text), public.my_groups(), public.send_chat_poll(uuid, text, text[], boolean, timestamptz),
  public.vote_chat_poll(uuid, int[]), public.search_my_messages(text, int), public.admin_remove_reported_message(uuid), public.community_open(uuid), public.can_start_thread(uuid),
  public.answer_join_request(uuid, uuid, boolean), public.create_company_channel(uuid), public.can_read_chat(uuid, uuid), public.chat_can_add(uuid) to authenticated;

-- ---- keep these last two lines ----
notify pgrst, 'reload schema';
insert into public.schema_migrations (version, name) values ('0017', 'exchange');

-- ##### 0018_find_and_trust.sql #####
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

-- ##### 0019_founder_operations.sql #####
-- =============================================================================
-- Migration 0019: founder_operations
-- Run once in Supabase > SQL Editor. It keeps all data. Running it twice is refused. Never edit it after it has run anywhere.
--
-- What this adds for the FOUNDER environment (EXECUTE + VENTURE + PULSE):
--   people (departments, employees, leave, attendance, reviews, training, onboarding),
--   payroll RECORDS (prepared, approved by a different admin, locked; no money is ever moved by DEDRO),
--   tasks with assignees, dependencies, comments and repeats, approvals, automations (off until an admin turns them on),
--   announcements, meetings, support cases, stock, assets,
--   chart of accounts, reconciliation, budgets, vendors, bills, purchase orders, strategy, goals, risks, governance records,
--   marketing, products, compliance reminders, expansion plans, CRM activity and saved dashboard layouts.
-- Every table belongs to ONE company and is read or changed only through the person's role in that company.
-- =============================================================================
do $$ begin
  if to_regclass('public.schema_migrations') is null then
    raise exception 'Run the earlier migrations first: this database has no migration log yet (run supabase/adopt-baseline.sql once).';
  end if;
  if not exists (select 1 from public.schema_migrations where version = '0018') then
    raise exception 'Run the earlier migrations first: this database is not at 0018 yet.';
  end if;
  if exists (select 1 from public.schema_migrations where version = '0019') then
    raise exception 'Migration 0019 was already applied. Nothing was changed.';
  end if;
end $$;

-- ---- 1. Five new areas of work, and what each role may do in them. ----
-- hr (people records), payroll (salary records), ops (day to day running), procurement (vendors, bills, orders), strategy (plans, goals, risks).
create or replace function public.valid_areas(a text[]) returns boolean
language sql immutable as $$
  select cardinality(a) <= 24 and not exists (select 1 from unnest(a) x where x !~ '^(finance|sales|projects|governance|legal|updates|members|hr|payroll|ops|procurement|strategy):(r|rw)$');
$$;

create or replace function public.role_allows(p_role text, p_areas text[], p_area text, p_lvl text) returns boolean
language sql immutable set search_path = public as $$
  select case
    when p_role in ('owner', 'director', 'admin') then true
    when p_role = 'finance'    then (p_area in ('finance', 'procurement')) or (p_area in ('sales', 'projects', 'payroll') and p_lvl = 'r')
    when p_role = 'dept_head'  then (p_area in ('projects', 'sales', 'ops')) or (p_area in ('procurement', 'strategy') and p_lvl = 'r')
    when p_role = 'hr'         then (p_area in ('hr', 'payroll')) or (p_area in ('projects', 'ops') and p_lvl = 'r')
    when p_role = 'employee'   then p_area in ('projects', 'ops') and p_lvl = 'r'
    when p_role = 'accountant' then p_area in ('finance', 'procurement') and p_lvl = 'r'
    when p_role = 'consultant' then p_area = 'projects' and p_lvl = 'r'
    when p_role = 'custom'     then (p_area || ':rw') = any(p_areas) or (p_lvl = 'r' and (p_area || ':r') = any(p_areas))
    else false end;
$$;

-- Owner, director and admin only. Used for decisions that one person must not make alone (payroll approval, approvals, automations).
create function public.is_company_admin(p uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select auth.uid() is not null and (
    exists (select 1 from public.companies c where c.id = p and c.owner_id = auth.uid())
    or exists (select 1 from public.company_members m where m.company_id = p and m.user_id = auth.uid() and m.status = 'active' and m.role in ('owner', 'director', 'admin')));
$$;

-- ---- 2. Small guards shared by the new tables. ----
-- A record may only point at another record of the SAME company. Arguments come in pairs: column, table.
create function public.guard_same_company() returns trigger
language plpgsql security definer set search_path = public as $$
declare i int := 0; v text; j jsonb := to_jsonb(new); hit int;
begin
  while i < tg_nargs loop
    v := j ->> tg_argv[i];
    if v is not null then
      execute format('select 1 from public.%I where id = $1 and company_id = $2', tg_argv[i + 1]) into hit using v::uuid, new.company_id;
      if hit is null then raise exception 'That record belongs to another company'; end if;
    end if;
    i := i + 2;
  end loop;
  return new;
end $$;

-- A company can hold only so many rows of a kind, so nobody can fill the database by mistake or on purpose.
create function public.limit_company_rows() returns trigger
language plpgsql security definer set search_path = public as $$
declare n bigint;
begin
  if public.is_trusted() then return new; end if;
  execute format('select count(*) from public.%I where company_id = $1', tg_table_name) into n using new.company_id;
  if n >= tg_argv[0]::bigint then raise exception 'limit_reached'; end if;
  return new;
end $$;

-- Gives each row a number that counts up inside its company (cases, purchase orders). The lock stops two people getting the same number.
create function public.set_company_seq() returns trigger
language plpgsql security definer set search_path = public as $$
declare n int;
begin
  perform pg_advisory_xact_lock(hashtext(tg_table_name || new.company_id::text));
  execute format('select coalesce(max(seq), 0) + 1 from public.%I where company_id = $1', tg_table_name) into n using new.company_id;
  new := jsonb_populate_record(new, jsonb_build_object('seq', n));
  return new;
end $$;

-- True when this record is the signed-in person's own employee record.
create function public.is_my_employee(p uuid) returns boolean
language plpgsql stable security definer set search_path = public as $$
begin
  return auth.uid() is not null and p is not null and exists (select 1 from public.employees e where e.id = p and e.user_id = auth.uid());
end $$;

-- True when this payslip is the signed-in person's own AND its payroll has been approved (a draft is never shown to the person).
create function public.is_my_payslip(p_run uuid, p_employee uuid) returns boolean
language plpgsql stable security definer set search_path = public as $$
begin
  return public.is_my_employee(p_employee) and exists (select 1 from public.payroll_runs r where r.id = p_run and r.status in ('approved', 'closed'));
end $$;

-- Switches on row security, adds the usual four policies by area, and attaches the guards. Dropped again at the end of this file.
--   p_read: one area, or several separated by commas (any of them lets you read).   p_write: the area that lets you change.
--   p_ops: which of select(s) insert(i) update(u) delete(d) policies to create. Tables with special rules pass fewer and add their own.
--   p_rate: most inserts one person may make into the table per hour (0 = no limit).
create function public._ops_table(t text, p_read text, p_write text, p_audit boolean default false, p_max int default 5000,
                                  p_refs text[] default '{}', p_ops text default 'siud', p_rate int default 400) returns void
language plpgsql as $$
declare cond text;
begin
  execute format('alter table public.%I enable row level security', t);
  execute format('create index on public.%I (company_id)', t);
  cond := '(' || (select string_agg(format('public.company_can(company_id, %L, ''r'')', x), ' or ') from unnest(string_to_array(p_read, ',')) x) || ')';
  if position('s' in p_ops) > 0 then execute format('create policy "reads" on public.%I for select to authenticated using (%s)', t, cond); end if;
  if position('i' in p_ops) > 0 then execute format('create policy "adds" on public.%I for insert to authenticated with check (public.company_can(company_id, %L, ''rw'') and created_by = auth.uid() and not public.is_guest())', t, p_write); end if;
  if position('u' in p_ops) > 0 then execute format('create policy "edits" on public.%I for update to authenticated using (public.company_can(company_id, %L, ''rw'')) with check (public.company_can(company_id, %L, ''rw''))', t, p_write, p_write); end if;
  if position('d' in p_ops) > 0 then execute format('create policy "deletes" on public.%I for delete to authenticated using (public.company_can(company_id, %L, ''rw''))', t, p_write); end if;
  execute format('create trigger %I before update on public.%I for each row execute function public.guard_company_row()', t || '_move', t);
  execute format('create trigger %I before insert on public.%I for each row execute function public.limit_company_rows(%L)', t || '_cap', t, p_max::text);
  if p_rate > 0 then execute format('create trigger %I before insert on public.%I for each row execute function public.rate_limit(%L, %L, %L)', t || '_rate', t, 'created_by', p_rate::text, '1 hour'); end if;
  if p_audit then execute format('create trigger %I after insert or update or delete on public.%I for each row execute function public.audit_company_row()', t || '_audit', t); end if;
  if cardinality(p_refs) > 0 then
    execute format('create trigger %I before insert or update on public.%I for each row execute function public.guard_same_company(%s)', t || '_refs', t, (select string_agg(quote_literal(x), ', ') from unnest(p_refs) x));
  end if;
  execute format('revoke all on public.%I from anon', t);
end $$;

-- ===========================================================================================================================
-- EXECUTE: people
-- ===========================================================================================================================
create table public.departments (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  created_by uuid default auth.uid() references public.profiles(id) on delete set null,
  name text not null check (char_length(name) between 1 and 80),
  note text not null default '' check (char_length(note) <= 300),
  created_at timestamptz not null default now()
);
create unique index departments_name on public.departments (company_id, lower(name));

create table public.employees (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  created_by uuid default auth.uid() references public.profiles(id) on delete set null,
  user_id uuid references public.profiles(id) on delete set null,                 -- optional: the person's DEDRO account, so they can see their own leave and payslips
  full_name text not null check (char_length(full_name) between 1 and 120),
  work_email text not null default '' check (char_length(work_email) <= 200),
  phone text not null default '' check (char_length(phone) <= 40),
  job_title text not null default '' check (char_length(job_title) <= 80),
  department_id uuid references public.departments(id) on delete set null,
  manager_id uuid references public.employees(id) on delete set null,
  employment_type text not null default 'full_time' check (employment_type in ('full_time', 'part_time', 'contract', 'intern')),
  status text not null default 'active' check (status in ('active', 'on_leave', 'exited')),
  joined_on date,
  exit_on date,
  location text not null default '' check (char_length(location) <= 80),
  leave_allowance numeric(4,1) not null default 0 check (leave_allowance between 0 and 365),
  note text not null default '' check (char_length(note) <= 500),
  created_at timestamptz not null default now(),
  check (manager_id is distinct from id),
  check (exit_on is null or joined_on is null or exit_on >= joined_on)
);
create unique index employees_user on public.employees (company_id, user_id) where user_id is not null;
create index on public.employees (department_id);

-- A person cannot report to themselves through any chain, and a linked account must belong to someone already on the team.
create function public.guard_employee() returns trigger
language plpgsql security definer set search_path = public as $$
declare cur uuid; hops int := 0;
begin
  if new.manager_id is not null then
    cur := new.manager_id;
    while cur is not null and hops < 40 loop
      if cur = new.id then raise exception 'A person cannot report to themselves, even through other people'; end if;
      select manager_id into cur from public.employees where id = cur;
      hops := hops + 1;
    end loop;
  end if;
  if new.user_id is not null and (tg_op = 'INSERT' or new.user_id is distinct from old.user_id) and not public.is_trusted()
     and not public.is_company_member_of(new.company_id, new.user_id) then
    raise exception 'That person is not on your team yet';
  end if;
  return new;
end $$;
create function public.is_company_member_of(p uuid, u uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.companies c where c.id = p and c.owner_id = u)
      or exists (select 1 from public.company_members m where m.company_id = p and m.user_id = u and m.status = 'active');
$$;
create trigger employees_guard before insert or update on public.employees for each row execute function public.guard_employee();

create table public.employee_notes (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  created_by uuid default auth.uid() references public.profiles(id) on delete set null,
  employee_id uuid not null references public.employees(id) on delete cascade,
  kind text not null default 'note' check (kind in ('note', 'praise', 'warning', 'other')),
  body text not null check (char_length(body) between 1 and 1000),
  created_at timestamptz not null default now()
);
create index on public.employee_notes (employee_id);

create table public.employee_checks (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  created_by uuid default auth.uid() references public.profiles(id) on delete set null,
  employee_id uuid not null references public.employees(id) on delete cascade,
  phase text not null default 'onboarding' check (phase in ('onboarding', 'offboarding')),
  item text not null check (char_length(item) between 1 and 160),
  done boolean not null default false,
  done_on date,
  created_at timestamptz not null default now()
);
create index on public.employee_checks (employee_id);

create table public.attendance (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  created_by uuid default auth.uid() references public.profiles(id) on delete set null,
  employee_id uuid not null references public.employees(id) on delete cascade,
  on_date date not null,
  status text not null default 'present' check (status in ('present', 'absent', 'half_day', 'remote', 'leave', 'holiday')),
  hours numeric(4,2) check (hours between 0 and 24),
  note text not null default '' check (char_length(note) <= 200),
  created_at timestamptz not null default now(),
  unique (employee_id, on_date)
);

create table public.reviews (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  created_by uuid default auth.uid() references public.profiles(id) on delete set null,
  employee_id uuid not null references public.employees(id) on delete cascade,
  period text not null check (char_length(period) between 1 and 40),
  rating int not null check (rating between 1 and 5),
  summary text not null default '' check (char_length(summary) <= 1500),
  goals text not null default '' check (char_length(goals) <= 1000),
  reviewed_on date not null default current_date,
  created_at timestamptz not null default now()
);
create index on public.reviews (employee_id);

create table public.trainings (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  created_by uuid default auth.uid() references public.profiles(id) on delete set null,
  employee_id uuid not null references public.employees(id) on delete cascade,
  title text not null check (char_length(title) between 1 and 160),
  provider text not null default '' check (char_length(provider) <= 120),
  status text not null default 'planned' check (status in ('planned', 'done')),
  due_on date,
  completed_on date,
  certificate_expires_on date,
  created_at timestamptz not null default now()
);
create index on public.trainings (employee_id);

-- Leave. A person asks for their own leave; HR decides. Nobody edits a request directly: the functions below do it, so the record of who decided is true.
create table public.leave_requests (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  created_by uuid default auth.uid() references public.profiles(id) on delete set null,
  user_id uuid references public.profiles(id) on delete cascade,
  employee_id uuid references public.employees(id) on delete set null,
  kind text not null default 'annual' check (kind in ('annual', 'sick', 'casual', 'unpaid', 'other')),
  starts_on date not null,
  ends_on date not null,
  days numeric(4,1) not null check (days between 0.5 and 365),
  reason text not null default '' check (char_length(reason) <= 300),
  status text not null default 'pending' check (status in ('pending', 'approved', 'rejected', 'cancelled')),
  decided_by uuid references public.profiles(id) on delete set null,
  decided_at timestamptz,
  decision_note text not null default '' check (char_length(decision_note) <= 300),
  created_at timestamptz not null default now(),
  check (ends_on >= starts_on),
  check (days <= (ends_on - starts_on) + 1),
  check (user_id is not null or employee_id is not null)
);
create index on public.leave_requests (user_id);
create index on public.leave_requests (employee_id);

create function public.guard_leave() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'INSERT' then
    if new.status <> 'pending' then raise exception 'A new request starts as pending'; end if;
    new.decided_by := null; new.decided_at := null; new.decision_note := '';
    if new.user_id is not null then
      new.employee_id := (select id from public.employees where company_id = new.company_id and user_id = new.user_id);
    end if;
  end if;
  return new;
end $$;
create trigger leave_guard before insert on public.leave_requests for each row execute function public.guard_leave();

-- Who may see a leave request: the person who asked, and HR. Who may ask: any team member for themselves, or HR on someone's behalf.
alter table public.leave_requests enable row level security;
create policy "reads leave" on public.leave_requests for select to authenticated
  using (user_id = auth.uid() or public.company_can(company_id, 'hr', 'r'));
create policy "asks for leave" on public.leave_requests for insert to authenticated
  with check (created_by = auth.uid() and not public.is_guest() and status = 'pending'
    and ((user_id = auth.uid() and public.is_company_member(company_id)) or (public.company_can(company_id, 'hr', 'rw') and user_id is null and employee_id is not null)));

create function public.decide_leave(p_id uuid, p_approve boolean, p_note text default '') returns text
language plpgsql security definer set search_path = public as $$
declare r public.leave_requests;
begin
  if auth.uid() is null or public.is_guest() then return 'Create an account first'; end if;
  select * into r from public.leave_requests where id = p_id for update;
  if not found then return 'Not found'; end if;
  if not public.company_can(r.company_id, 'hr', 'rw') then return 'Not allowed'; end if;
  if (r.user_id = auth.uid() or public.is_my_employee(r.employee_id)) and not exists (select 1 from public.companies c where c.id = r.company_id and c.owner_id = auth.uid()) then
    return 'You cannot decide your own leave';
  end if;
  if r.status <> 'pending' then return 'Already decided'; end if;
  update public.leave_requests set status = case when p_approve then 'approved' else 'rejected' end, decided_by = auth.uid(), decided_at = now(),
    decision_note = left(coalesce(p_note, ''), 300) where id = p_id;
  if r.user_id is not null then
    perform public.notify(r.user_id, 'business', case when p_approve then 'Leave approved' else 'Leave not approved' end,
      to_char(r.starts_on, 'DD Mon') || ' to ' || to_char(r.ends_on, 'DD Mon') || coalesce(nullif(': ' || left(coalesce(p_note, ''), 200), ': '), ''), '/ws/leave');
  end if;
  return 'ok';
end $$;

create function public.cancel_leave(p_id uuid) returns text
language plpgsql security definer set search_path = public as $$
declare r public.leave_requests;
begin
  if auth.uid() is null or public.is_guest() then return 'Create an account first'; end if;
  select * into r from public.leave_requests where id = p_id for update;
  if not found then return 'Not found'; end if;
  if not (r.user_id = auth.uid() or public.company_can(r.company_id, 'hr', 'rw')) then return 'Not allowed'; end if;
  if r.status <> 'pending' then return 'Only a waiting request can be cancelled'; end if;
  update public.leave_requests set status = 'cancelled' where id = p_id;
  return 'ok';
end $$;

-- ===========================================================================================================================
-- EXECUTE: payroll RECORDS. DEDRO prepares the figures you type and keeps the approval trail. It never moves money and never works
-- out tax, PF or ESI: deductions are numbers you enter. Closing a run records "paid outside DEDRO".
-- ===========================================================================================================================
create table public.compensation (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  created_by uuid default auth.uid() references public.profiles(id) on delete set null,
  employee_id uuid not null references public.employees(id) on delete cascade,
  effective_from date not null default current_date,
  monthly_rupees numeric(12,2) not null check (monthly_rupees >= 0 and monthly_rupees < 100000000),
  allowances_rupees numeric(12,2) not null default 0 check (allowances_rupees >= 0 and allowances_rupees < 100000000),
  deductions_rupees numeric(12,2) not null default 0 check (deductions_rupees >= 0 and deductions_rupees < 100000000),
  note text not null default '' check (char_length(note) <= 200),
  created_at timestamptz not null default now(),
  unique (employee_id, effective_from),
  check (deductions_rupees <= monthly_rupees + allowances_rupees)
);
create index on public.compensation (employee_id);

create table public.payroll_runs (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  created_by uuid default auth.uid() references public.profiles(id) on delete set null,
  period text not null check (period ~ '^[0-9]{4}-(0[1-9]|1[0-2])$'),
  status text not null default 'draft' check (status in ('draft', 'approved', 'closed')),
  approved_by uuid references public.profiles(id) on delete set null,
  approved_at timestamptz,
  amounts_changed_by uuid references public.profiles(id) on delete set null,
  closed_by uuid references public.profiles(id) on delete set null,
  closed_at timestamptz,
  total_gross numeric(14,2) not null default 0,
  total_deductions numeric(14,2) not null default 0,
  total_net numeric(14,2) not null default 0,
  note text not null default '' check (char_length(note) <= 300),
  created_at timestamptz not null default now(),
  unique (company_id, period)
);

create table public.payslips (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  created_by uuid default auth.uid() references public.profiles(id) on delete set null,
  run_id uuid not null references public.payroll_runs(id) on delete cascade,
  employee_id uuid not null references public.employees(id),                      -- no cascade: a person who was paid is marked as left, not deleted
  employee_name text not null check (char_length(employee_name) between 1 and 120),
  gross_rupees numeric(12,2) not null check (gross_rupees >= 0 and gross_rupees < 1000000000),
  deductions_rupees numeric(12,2) not null default 0 check (deductions_rupees >= 0),
  net_rupees numeric(12,2) generated always as (gross_rupees - deductions_rupees) stored,
  note text not null default '' check (char_length(note) <= 200),
  created_at timestamptz not null default now(),
  unique (run_id, employee_id),
  check (deductions_rupees <= gross_rupees)
);
create index on public.payslips (run_id);
create index on public.payslips (employee_id);

-- A payslip can change only while its run is a draft. After approval it is frozen.
create function public.guard_payslip() returns trigger
language plpgsql security definer set search_path = public as $$
declare st text;
begin
  -- (the company itself is being deleted: everything of it goes, locked or not)
  if tg_op = 'DELETE' and not exists (select 1 from public.companies where id = old.company_id) then return old; end if;
  select status into st from public.payroll_runs where id = coalesce(old.run_id, new.run_id);
  if st is not null and st <> 'draft' then raise exception 'This payroll is locked'; end if;
  if tg_op = 'UPDATE' and (new.run_id <> old.run_id or new.employee_id <> old.employee_id or new.employee_name <> old.employee_name or new.company_id <> old.company_id) then
    raise exception 'Only the amounts and the note can change';
  end if;
  if tg_op = 'DELETE' then return old; end if;
  if (new.gross_rupees, new.deductions_rupees) is distinct from (old.gross_rupees, old.deductions_rupees) and auth.uid() is not null then
    update public.payroll_runs set amounts_changed_by = auth.uid() where id = old.run_id;
  end if;
  return new;
end $$;
create trigger payslips_guard before update or delete on public.payslips for each row execute function public.guard_payslip();

create function public.payroll_totals() returns trigger
language plpgsql security definer set search_path = public as $$
declare rid uuid := coalesce(new.run_id, old.run_id);
begin
  update public.payroll_runs r set
    total_gross = coalesce((select sum(gross_rupees) from public.payslips where run_id = rid), 0),
    total_deductions = coalesce((select sum(deductions_rupees) from public.payslips where run_id = rid), 0),
    total_net = coalesce((select sum(net_rupees) from public.payslips where run_id = rid), 0)
  where r.id = rid;
  return null;
end $$;
create trigger payslips_totals after insert or update or delete on public.payslips for each row execute function public.payroll_totals();

alter table public.compensation enable row level security;
alter table public.payroll_runs enable row level security;
alter table public.payslips enable row level security;
create policy "reads payroll runs" on public.payroll_runs for select to authenticated using (public.company_can(company_id, 'payroll', 'r'));
create policy "reads payslips" on public.payslips for select to authenticated using (
  public.company_can(company_id, 'payroll', 'r') or public.is_my_payslip(run_id, employee_id));
create policy "edits draft payslips" on public.payslips for update to authenticated
  using (public.company_can(company_id, 'payroll', 'rw')) with check (public.company_can(company_id, 'payroll', 'rw'));

-- Makes a draft run from the latest salary record of every person who is working in that month. Nothing is paid.
create function public.prepare_payroll(p_company uuid, p_period text) returns text
language plpgsql security definer set search_path = public as $$
declare rid uuid; n int; month_end date;
begin
  if auth.uid() is null or public.is_guest() then return 'Create an account first'; end if;
  if not public.company_can(p_company, 'payroll', 'rw') then return 'Not allowed'; end if;
  if p_period !~ '^[0-9]{4}-(0[1-9]|1[0-2])$' then return 'Choose a month'; end if;
  if exists (select 1 from public.payroll_runs where company_id = p_company and period = p_period) then return 'This month already has a payroll'; end if;
  month_end := ((p_period || '-01')::date + interval '1 month' - interval '1 day')::date;
  select count(*) into n from public.employees e
  where e.company_id = p_company and (e.joined_on is null or e.joined_on <= month_end)
    and ((e.status in ('active', 'on_leave') and (e.exit_on is null or e.exit_on >= (p_period || '-01')::date))
      or (e.status = 'exited' and e.exit_on >= (p_period || '-01')::date))
    and exists (select 1 from public.compensation x where x.employee_id = e.id and x.effective_from <= month_end);
  if n = 0 then return 'Add salary records for your people first'; end if;
  insert into public.payroll_runs (company_id, created_by, period) values (p_company, auth.uid(), p_period) returning id into rid;
  insert into public.payslips (company_id, created_by, run_id, employee_id, employee_name, gross_rupees, deductions_rupees, note)
  select e.company_id, auth.uid(), rid, e.id, e.full_name, c.monthly_rupees + c.allowances_rupees, c.deductions_rupees,
    case when e.exit_on <= month_end then 'Left on ' || to_char(e.exit_on, 'DD Mon') || ': check the amount' else '' end
  from public.employees e
  join lateral (select * from public.compensation x where x.employee_id = e.id and x.effective_from <= month_end order by x.effective_from desc limit 1) c on true
  where e.company_id = p_company and (e.joined_on is null or e.joined_on <= month_end)
    and ((e.status in ('active', 'on_leave') and (e.exit_on is null or e.exit_on >= (p_period || '-01')::date))
      or (e.status = 'exited' and e.exit_on >= (p_period || '-01')::date));
  return 'ok';
end $$;

create function public.discard_payroll(p_run uuid) returns text
language plpgsql security definer set search_path = public as $$
declare r public.payroll_runs;
begin
  if auth.uid() is null or public.is_guest() then return 'Create an account first'; end if;
  select * into r from public.payroll_runs where id = p_run for update;
  if not found then return 'Not found'; end if;
  if not public.company_can(r.company_id, 'payroll', 'rw') then return 'Not allowed'; end if;
  if r.status <> 'draft' then return 'Only a draft can be discarded'; end if;
  delete from public.payroll_runs where id = p_run;
  return 'ok';
end $$;

-- Approval needs an owner, director or admin. If you prepared the run yourself, a different admin must approve it (the owner may approve their own).
create function public.approve_payroll(p_run uuid) returns text
language plpgsql security definer set search_path = public as $$
declare r public.payroll_runs; n int;
begin
  if auth.uid() is null or public.is_guest() then return 'Create an account first'; end if;
  select * into r from public.payroll_runs where id = p_run for update;
  if not found then return 'Not found'; end if;
  if not public.is_company_admin(r.company_id) then return 'Only an owner, director or admin can approve payroll'; end if;
  if r.status <> 'draft' then return 'Already approved'; end if;
  select count(*) into n from public.payslips where run_id = p_run;
  if n = 0 then return 'There are no payslips to approve'; end if;
  if auth.uid() in (r.created_by, r.amounts_changed_by) and not exists (select 1 from public.companies c where c.id = r.company_id and c.owner_id = auth.uid()) then
    return 'A different admin must approve a payroll you prepared or changed';
  end if;
  update public.payroll_runs set status = 'approved', approved_by = auth.uid(), approved_at = now() where id = p_run;
  return 'ok';
end $$;

-- Closing says: "this was paid outside DEDRO". It also writes one expense line in your books for the net total.
create function public.close_payroll(p_run uuid) returns text
language plpgsql security definer set search_path = public as $$
declare r public.payroll_runs;
begin
  if auth.uid() is null or public.is_guest() then return 'Create an account first'; end if;
  select * into r from public.payroll_runs where id = p_run for update;
  if not found then return 'Not found'; end if;
  if not public.is_company_admin(r.company_id) then return 'Only an owner, director or admin can close payroll'; end if;
  if r.status <> 'approved' then return 'Approve the payroll first'; end if;
  update public.payroll_runs set status = 'closed', closed_by = auth.uid(), closed_at = now() where id = p_run;
  if r.total_net > 0 then
    insert into public.ledger (company_id, created_by, kind, amount_rupees, category, note, on_date)
    values (r.company_id, auth.uid(), 'expense', r.total_net, 'Payroll', 'Payroll ' || r.period || ' (recorded as paid outside DEDRO)', current_date);
  end if;
  return 'ok';
end $$;

-- ===========================================================================================================================
-- EXECUTE: projects, tasks, approvals, automations, collaboration, support, stock, assets
-- ===========================================================================================================================
alter table public.projects
  add column description text not null default '' check (char_length(description) <= 1000),
  add column owner_employee_id uuid references public.employees(id) on delete set null,
  add column starts_on date,
  add column priority text not null default 'normal' check (priority in ('low', 'normal', 'high')),
  add column budget_rupees numeric(14,2) not null default 0 check (budget_rupees >= 0 and budget_rupees < 100000000000),
  add constraint projects_dates check (starts_on is null or due_on is null or due_on >= starts_on);

alter table public.tasks
  add column description text not null default '' check (char_length(description) <= 1000),
  add column assignee_id uuid references public.employees(id) on delete set null,
  add column starts_on date,
  add column recurrence text not null default 'none' check (recurrence in ('none', 'daily', 'weekly', 'monthly')),
  add column done_on date,
  add column spawned boolean not null default false,
  add constraint tasks_dates check (starts_on is null or due_on is null or due_on >= starts_on);
create index on public.tasks (assignee_id);
create index on public.tasks (company_id, status, due_on);

create trigger projects_refs before insert or update on public.projects for each row execute function public.guard_same_company('owner_employee_id', 'employees');
create trigger tasks_refs before insert or update on public.tasks for each row execute function public.guard_same_company('assignee_id', 'employees');

create table public.task_deps (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  created_by uuid default auth.uid() references public.profiles(id) on delete set null,
  task_id uuid not null references public.tasks(id) on delete cascade,
  depends_on_id uuid not null references public.tasks(id) on delete cascade,
  created_at timestamptz not null default now(),
  unique (task_id, depends_on_id),
  check (task_id <> depends_on_id)
);
create index on public.task_deps (depends_on_id);

-- A task can wait for another task of the same company, and the chain may not loop back.
create function public.guard_task_dep() returns trigger
language plpgsql security definer set search_path = public as $$
declare todo uuid[] := array[new.depends_on_id]; cur uuid; seen int := 0;
begin
  while cardinality(todo) > 0 and seen < 200 loop
    cur := todo[1]; todo := todo[2:];
    if cur = new.task_id then raise exception 'These tasks would wait for each other'; end if;
    todo := todo || array(select depends_on_id from public.task_deps where task_id = cur);
    seen := seen + 1;
  end loop;
  return new;
end $$;
create trigger task_deps_loop before insert on public.task_deps for each row execute function public.guard_task_dep();

create table public.task_comments (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  created_by uuid default auth.uid() references public.profiles(id) on delete set null,
  task_id uuid not null references public.tasks(id) on delete cascade,
  body text not null check (char_length(body) between 1 and 1000),
  created_at timestamptz not null default now()
);
create index on public.task_comments (task_id);

-- Task rules: finishing a task needs the tasks it waits for to be done first; a repeating task creates its next one once;
-- someone who is only assigned a task (cannot edit projects) may change nothing but its status.
create function public.guard_task_ops() returns trigger
language plpgsql set search_path = public as $$
begin
  if current_user in ('authenticated', 'anon') and not public.company_can(new.company_id, 'projects', 'rw')
     and (to_jsonb(new) - 'status' - 'done_on' - 'spawned') <> (to_jsonb(old) - 'status' - 'done_on' - 'spawned') then
    raise exception 'You can only change the status of a task assigned to you';
  end if;
  return new;
end $$;
create trigger tasks_ops_guard before update on public.tasks for each row execute function public.guard_task_ops();

create function public.guard_task_done() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  new.spawned := old.spawned;
  if new.status = 'done' and old.status <> 'done' then
    if exists (select 1 from public.task_deps d join public.tasks t on t.id = d.depends_on_id where d.task_id = new.id and t.status <> 'done') then
      raise exception 'Finish the tasks this one waits for first';
    end if;
    new.done_on := current_date;
    if new.recurrence <> 'none' then new.spawned := true; end if;
  elsif new.status <> 'done' and old.status = 'done' then
    new.done_on := null;
  end if;
  return new;
end $$;
create trigger tasks_done_guard before update on public.tasks for each row execute function public.guard_task_done();

create function public.task_next_copy() returns trigger
language plpgsql security definer set search_path = public as $$
declare step interval; nxt date;
begin
  if new.status = 'done' and old.status <> 'done' and new.spawned and not old.spawned then
    step := case new.recurrence when 'daily' then interval '1 day' when 'weekly' then interval '7 days' else interval '1 month' end;
    nxt := coalesce(new.due_on, current_date);
    for i in 1..400 loop exit when nxt > current_date; nxt := (nxt + step)::date; end loop;
    insert into public.tasks (company_id, created_by, project_id, title, priority, owner_note, description, assignee_id, recurrence, due_on, starts_on)
    values (new.company_id, new.created_by, new.project_id, new.title, new.priority, new.owner_note, new.description, new.assignee_id, new.recurrence, nxt,
            case when new.starts_on is not null and new.due_on is not null then (nxt - (new.due_on - new.starts_on))::date end);
  end if;
  return null;
end $$;
create trigger tasks_next_copy after update on public.tasks for each row execute function public.task_next_copy();

create policy "assigned person moves their task" on public.tasks for update to authenticated
  using (public.is_my_employee(assignee_id) and public.company_can(company_id, 'projects', 'r'))
  with check (public.is_my_employee(assignee_id) and public.company_can(company_id, 'projects', 'r'));

-- Approvals. Anyone on the team can ask; owner, director or admin decide. Nobody edits a request directly.
create table public.approval_requests (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  created_by uuid default auth.uid() references public.profiles(id) on delete set null,
  kind text not null default 'other' check (kind in ('purchase', 'expense', 'invoice', 'document', 'hiring', 'other')),
  title text not null check (char_length(title) between 1 and 160),
  detail text not null default '' check (char_length(detail) <= 500),
  amount_rupees numeric(14,2) not null default 0 check (amount_rupees >= 0 and amount_rupees < 100000000000),
  status text not null default 'pending' check (status in ('pending', 'approved', 'rejected', 'cancelled')),
  decided_by uuid references public.profiles(id) on delete set null,
  decided_at timestamptz,
  decision_note text not null default '' check (char_length(decision_note) <= 300),
  ref_table text check (ref_table in ('purchase_orders')),
  ref_id uuid,
  created_at timestamptz not null default now()
);
create index on public.approval_requests (company_id, status);

create table public.purchase_orders (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  created_by uuid default auth.uid() references public.profiles(id) on delete set null,
  seq int not null default 0,
  vendor_id uuid,
  title text not null check (char_length(title) between 1 and 160),
  amount_rupees numeric(14,2) not null default 0 check (amount_rupees >= 0 and amount_rupees < 100000000000),
  status text not null default 'draft' check (status in ('draft', 'pending_approval', 'approved', 'ordered', 'received', 'cancelled')),
  expected_on date,
  approval_id uuid references public.approval_requests(id) on delete set null,
  note text not null default '' check (char_length(note) <= 500),
  created_at timestamptz not null default now(),
  unique (company_id, seq)
);

alter table public.approval_requests enable row level security;
create policy "reads approvals" on public.approval_requests for select to authenticated
  using ((created_by = auth.uid() and public.is_company_member(company_id)) or public.is_company_admin(company_id));
create policy "asks for approval" on public.approval_requests for insert to authenticated
  with check (created_by = auth.uid() and not public.is_guest() and status = 'pending' and ref_table is null and ref_id is null
    and decided_by is null and decided_at is null and decision_note = '' and public.is_company_member(company_id));

create function public.decide_approval(p_id uuid, p_approve boolean, p_note text default '') returns text
language plpgsql security definer set search_path = public as $$
declare r public.approval_requests;
begin
  if auth.uid() is null or public.is_guest() then return 'Create an account first'; end if;
  select * into r from public.approval_requests where id = p_id for update;
  if not found then return 'Not found'; end if;
  if not public.is_company_admin(r.company_id) then return 'Only an owner, director or admin can decide'; end if;
  if r.created_by = auth.uid() and not exists (select 1 from public.companies c where c.id = r.company_id and c.owner_id = auth.uid()) then
    return 'You cannot decide your own request';
  end if;
  if r.status <> 'pending' then return 'Already decided'; end if;
  update public.approval_requests set status = case when p_approve then 'approved' else 'rejected' end, decided_by = auth.uid(), decided_at = now(),
    decision_note = left(coalesce(p_note, ''), 300) where id = p_id;
  if r.ref_table = 'purchase_orders' and r.ref_id is not null then
    update public.purchase_orders set status = case when p_approve then 'approved' else 'draft' end where id = r.ref_id and approval_id = p_id and status = 'pending_approval';
  end if;
  perform public.notify(r.created_by, 'business', case when p_approve then 'Request approved' else 'Request not approved' end,
    left(r.title, 120) || coalesce(nullif(': ' || left(coalesce(p_note, ''), 200), ': '), ''), '/ws/approvals');
  return 'ok';
end $$;

create function public.cancel_approval(p_id uuid) returns text
language plpgsql security definer set search_path = public as $$
declare r public.approval_requests;
begin
  if auth.uid() is null or public.is_guest() then return 'Create an account first'; end if;
  select * into r from public.approval_requests where id = p_id for update;
  if not found then return 'Not found'; end if;
  if r.created_by <> auth.uid() and not public.is_company_admin(r.company_id) then return 'Not allowed'; end if;
  if r.status <> 'pending' then return 'Only a waiting request can be cancelled'; end if;
  update public.approval_requests set status = 'cancelled' where id = p_id;
  if r.ref_table = 'purchase_orders' and r.ref_id is not null then
    update public.purchase_orders set status = 'draft' where id = r.ref_id and approval_id = p_id and status = 'pending_approval';
  end if;
  return 'ok';
end $$;

-- Automations. They do nothing until an owner, director or admin creates one AND switches it on. They run when the admin taps "Run now"
-- or opens PULSE; there is no background clock. Each finding is acted on once (the log remembers it).
create table public.automations (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  created_by uuid default auth.uid() references public.profiles(id) on delete set null,
  name text not null check (char_length(name) between 1 and 80),
  trigger_kind text not null check (trigger_kind in ('task_overdue', 'invoice_due', 'compliance_due', 'contract_renewal', 'leave_pending', 'approval_pending', 'stock_low')),
  action_kind text not null default 'notify_owner' check (action_kind in ('notify_owner', 'create_task')),
  days int not null default 0 check (days between 0 and 365),
  enabled boolean not null default false,
  last_run_at timestamptz,
  created_at timestamptz not null default now()
);
create table public.automation_log (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  automation_id uuid not null references public.automations(id) on delete cascade,
  subject_key text not null check (char_length(subject_key) <= 80),
  message text not null default '' check (char_length(message) <= 200),
  created_at timestamptz not null default now(),
  unique (automation_id, subject_key)
);
create index on public.automation_log (company_id, created_at desc);

alter table public.automations enable row level security;
alter table public.automation_log enable row level security;
create policy "admins read automations" on public.automations for select to authenticated using (public.is_company_admin(company_id));
create policy "admins add automations" on public.automations for insert to authenticated with check (public.is_company_admin(company_id) and created_by = auth.uid() and not public.is_guest() and enabled = false);
create policy "admins edit automations" on public.automations for update to authenticated using (public.is_company_admin(company_id)) with check (public.is_company_admin(company_id));
create policy "admins delete automations" on public.automations for delete to authenticated using (public.is_company_admin(company_id));
create policy "admins read the automation log" on public.automation_log for select to authenticated using (public.is_company_admin(company_id));

-- Announcements and meetings: the team's internal board. Everyone on the team reads announcements.
create table public.announcements (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  created_by uuid default auth.uid() references public.profiles(id) on delete set null,
  title text not null check (char_length(title) between 1 and 120),
  body text not null default '' check (char_length(body) <= 2000),
  pinned boolean not null default false,
  created_at timestamptz not null default now()
);
create table public.meetings (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  created_by uuid default auth.uid() references public.profiles(id) on delete set null,
  title text not null check (char_length(title) between 1 and 120),
  starts_at timestamptz not null,
  location text not null default '' check (char_length(location) <= 120),
  attendees text not null default '' check (char_length(attendees) <= 300),
  agenda text not null default '' check (char_length(agenda) <= 1500),
  minutes text not null default '' check (char_length(minutes) <= 4000),
  created_at timestamptz not null default now()
);
create table public.meeting_actions (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  created_by uuid default auth.uid() references public.profiles(id) on delete set null,
  meeting_id uuid not null references public.meetings(id) on delete cascade,
  title text not null check (char_length(title) between 1 and 160),
  owner_note text not null default '' check (char_length(owner_note) <= 80),
  due_on date,
  done boolean not null default false,
  created_at timestamptz not null default now()
);
create index on public.meeting_actions (meeting_id);

-- Customer support cases. These are RECORDS of what customers told you; DEDRO does not email or message them.
create table public.support_cases (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  created_by uuid default auth.uid() references public.profiles(id) on delete set null,
  seq int not null default 0,
  title text not null check (char_length(title) between 1 and 160),
  customer_name text not null default '' check (char_length(customer_name) <= 120),
  customer_contact text not null default '' check (char_length(customer_contact) <= 200),
  channel text not null default 'email' check (channel in ('email', 'phone', 'chat', 'in_person', 'other')),
  priority text not null default 'normal' check (priority in ('low', 'normal', 'high', 'urgent')),
  status text not null default 'open' check (status in ('open', 'in_progress', 'waiting', 'resolved', 'closed')),
  assignee_id uuid references public.employees(id) on delete set null,
  opened_on date not null default current_date,
  resolved_on date,
  resolution text not null default '' check (char_length(resolution) <= 1000),
  created_at timestamptz not null default now(),
  unique (company_id, seq)
);
create table public.case_notes (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  created_by uuid default auth.uid() references public.profiles(id) on delete set null,
  case_id uuid not null references public.support_cases(id) on delete cascade,
  body text not null check (char_length(body) between 1 and 1000),
  created_at timestamptz not null default now()
);
create index on public.case_notes (case_id);
create trigger support_cases_seq before insert on public.support_cases for each row execute function public.set_company_seq();

-- Stock. The quantity on an item is changed only by recording a movement, and can never go below zero.
create table public.inventory_items (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  created_by uuid default auth.uid() references public.profiles(id) on delete set null,
  sku text not null default '' check (char_length(sku) <= 40),
  name text not null check (char_length(name) between 1 and 120),
  unit text not null default 'pcs' check (char_length(unit) between 1 and 20),
  qty numeric(12,2) not null default 0 check (qty >= 0),
  reorder_level numeric(12,2) not null default 0 check (reorder_level >= 0),
  unit_cost_rupees numeric(12,2) not null default 0 check (unit_cost_rupees >= 0 and unit_cost_rupees < 1000000000),
  location text not null default '' check (char_length(location) <= 80),
  vendor_id uuid,
  note text not null default '' check (char_length(note) <= 300),
  created_at timestamptz not null default now()
);
create unique index inventory_sku on public.inventory_items (company_id, lower(sku)) where sku <> '';
create table public.stock_moves (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  created_by uuid default auth.uid() references public.profiles(id) on delete set null,
  item_id uuid not null references public.inventory_items(id) on delete cascade,
  kind text not null check (kind in ('in', 'out', 'adjust')),
  change numeric(12,2) not null check (change <> 0 and abs(change) < 1000000000),
  note text not null default '' check (char_length(note) <= 200),
  on_date date not null default current_date,
  created_at timestamptz not null default now(),
  check ((kind = 'in' and change > 0) or (kind = 'out' and change < 0) or kind = 'adjust')
);
create index on public.stock_moves (item_id);

create function public.guard_inventory_item() returns trigger
language plpgsql set search_path = public as $$
begin
  if current_user in ('authenticated', 'anon') then
    if tg_op = 'INSERT' and new.qty <> 0 then raise exception 'Add stock by recording a movement'; end if;
    if tg_op = 'UPDATE' and new.qty <> old.qty then raise exception 'Change stock by recording a movement'; end if;
  end if;
  return new;
end $$;
create trigger inventory_items_guard before insert or update on public.inventory_items for each row execute function public.guard_inventory_item();

create function public.apply_stock_move() returns trigger
language plpgsql security definer set search_path = public as $$
declare q numeric;
begin
  select qty into q from public.inventory_items where id = new.item_id and company_id = new.company_id for update;
  if not found then raise exception 'That record belongs to another company'; end if;
  if q + new.change < 0 then raise exception 'Not enough stock'; end if;
  update public.inventory_items set qty = q + new.change where id = new.item_id;
  return new;
end $$;
create trigger stock_moves_apply before insert on public.stock_moves for each row execute function public.apply_stock_move();

-- Company assets (laptops, furniture, vehicles).
create table public.assets (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  created_by uuid default auth.uid() references public.profiles(id) on delete set null,
  name text not null check (char_length(name) between 1 and 120),
  tag text not null default '' check (char_length(tag) <= 40),
  category text not null default '' check (char_length(category) <= 40),
  serial text not null default '' check (char_length(serial) <= 80),
  purchased_on date,
  cost_rupees numeric(14,2) not null default 0 check (cost_rupees >= 0 and cost_rupees < 100000000000),
  assigned_employee_id uuid references public.employees(id) on delete set null,
  status text not null default 'in_use' check (status in ('in_use', 'in_store', 'repair', 'retired')),
  warranty_until date,
  note text not null default '' check (char_length(note) <= 300),
  created_at timestamptz not null default now()
);
create table public.asset_logs (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  created_by uuid default auth.uid() references public.profiles(id) on delete set null,
  asset_id uuid not null references public.assets(id) on delete cascade,
  event text not null default 'note' check (event in ('assigned', 'returned', 'repair', 'note')),
  note text not null default '' check (char_length(note) <= 300),
  on_date date not null default current_date,
  created_at timestamptz not null default now()
);
create index on public.asset_logs (asset_id);

-- ===========================================================================================================================
-- VENTURE: finance and accounting, procurement
-- ===========================================================================================================================
create table public.accounts (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  created_by uuid default auth.uid() references public.profiles(id) on delete set null,
  code text not null check (char_length(code) between 1 and 12),
  name text not null check (char_length(name) between 1 and 80),
  type text not null check (type in ('asset', 'liability', 'equity', 'income', 'expense')),
  created_at timestamptz not null default now(),
  unique (company_id, code)
);

-- Books: a ledger line can name its account, can be marked as seen on the bank statement, and a paid bill writes its own line.
alter table public.ledger
  add column account_id uuid references public.accounts(id) on delete set null,
  add column cleared_on date,
  add column bill_id uuid;
create index on public.ledger (account_id) where account_id is not null;
create trigger ledger_refs before insert or update on public.ledger for each row execute function public.guard_same_company('account_id', 'accounts');

create table public.reconciliations (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  created_by uuid default auth.uid() references public.profiles(id) on delete set null,
  label text not null default 'Bank' check (char_length(label) between 1 and 60),
  statement_on date not null default current_date,
  statement_balance_rupees numeric(14,2) not null check (abs(statement_balance_rupees) < 100000000000),
  books_balance_rupees numeric(14,2) not null check (abs(books_balance_rupees) < 100000000000),
  difference_rupees numeric(14,2) generated always as (statement_balance_rupees - books_balance_rupees) stored,
  note text not null default '' check (char_length(note) <= 300),
  created_at timestamptz not null default now()
);

create table public.budgets (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  created_by uuid default auth.uid() references public.profiles(id) on delete set null,
  period text not null check (period ~ '^[0-9]{4}-(0[1-9]|1[0-2])$'),
  kind text not null default 'expense' check (kind in ('income', 'expense')),
  category text not null check (char_length(category) between 1 and 60),
  amount_rupees numeric(14,2) not null check (amount_rupees >= 0 and amount_rupees < 100000000000),
  created_at timestamptz not null default now(),
  unique (company_id, period, kind, category)
);

create table public.vendors (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  created_by uuid default auth.uid() references public.profiles(id) on delete set null,
  name text not null check (char_length(name) between 1 and 120),
  contact text not null default '' check (char_length(contact) <= 120),
  email text not null default '' check (char_length(email) <= 200),
  phone text not null default '' check (char_length(phone) <= 40),
  category text not null default '' check (char_length(category) <= 60),
  payment_terms_days int not null default 30 check (payment_terms_days between 0 and 365),
  status text not null default 'active' check (status in ('active', 'inactive', 'blocked')),
  note text not null default '' check (char_length(note) <= 500),
  created_at timestamptz not null default now()
);
create unique index vendors_name on public.vendors (company_id, lower(name));
alter table public.purchase_orders add constraint purchase_orders_vendor foreign key (vendor_id) references public.vendors(id) on delete set null;
alter table public.inventory_items add constraint inventory_items_vendor foreign key (vendor_id) references public.vendors(id) on delete set null;
create trigger purchase_orders_seq before insert on public.purchase_orders for each row execute function public.set_company_seq();

create table public.bills (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  created_by uuid default auth.uid() references public.profiles(id) on delete set null,
  vendor_id uuid references public.vendors(id) on delete set null,
  number text not null default '' check (char_length(number) <= 40),
  description text not null default '' check (char_length(description) <= 300),
  amount_rupees numeric(14,2) not null check (amount_rupees > 0 and amount_rupees < 100000000000),
  issued_on date not null default current_date,
  due_on date not null default (current_date + 30),
  status text not null default 'open' check (status in ('open', 'paid', 'void')),
  paid_on date,
  created_at timestamptz not null default now(),
  check (due_on >= issued_on)
);
create index on public.bills (company_id, status, due_on);

-- (Runs as the caller, not the owner: that is what lets it tell a person's own request from a trusted function's.)
create or replace function public.guard_ledger() returns trigger
language plpgsql set search_path = public as $$
begin
  if tg_op = 'UPDATE' and (new.company_id <> old.company_id or new.invoice_id is distinct from old.invoice_id or new.bill_id is distinct from old.bill_id) then raise exception 'not allowed'; end if;
  if tg_op = 'INSERT' and (new.invoice_id is not null or new.bill_id is not null) and current_user in ('authenticated','anon') then raise exception 'not allowed'; end if;
  return new;
end $$;
drop policy "deletes ledger" on public.ledger;
create policy "deletes ledger" on public.ledger for delete to authenticated using (public.company_can(company_id, 'finance', 'rw') and invoice_id is null and bill_id is null);

create function public.guard_bill() returns trigger
language plpgsql set search_path = public as $$
begin
  if tg_op = 'INSERT' then
    if new.status <> 'open' and current_user in ('authenticated', 'anon') then raise exception 'A new bill starts as open'; end if;
  else
    if old.status in ('paid', 'void') and (new.status <> old.status or new.amount_rupees <> old.amount_rupees) then raise exception 'bill is final'; end if;
    if new.status = 'paid' and old.status <> 'paid' and new.paid_on is null then new.paid_on := current_date; end if;
  end if;
  return new;
end $$;
create trigger bills_guard before insert or update on public.bills for each row execute function public.guard_bill();

create function public.bill_paid() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.status = 'paid' and old.status <> 'paid' then
    insert into public.ledger (company_id, created_by, kind, amount_rupees, category, note, on_date, bill_id)
    values (new.company_id, coalesce(auth.uid(), new.created_by), 'expense', new.amount_rupees, 'Bills',
            left('Bill ' || coalesce(nullif(new.number, ''), left(new.id::text, 8)) || coalesce(nullif(' - ' || new.description, ' - '), ''), 300), coalesce(new.paid_on, current_date), new.id);
  end if;
  return null;
end $$;
create trigger bills_paid after update on public.bills for each row execute function public.bill_paid();

-- Purchase orders: you cannot jump the approval. "Ask for approval" is the only way to leave draft.
create function public.guard_po() returns trigger
language plpgsql set search_path = public as $$
begin
  if current_user in ('authenticated', 'anon') then
    if tg_op = 'INSERT' then
      if new.status <> 'draft' or new.approval_id is not null then raise exception 'A new order starts as a draft'; end if;
    else
      if new.approval_id is distinct from old.approval_id then raise exception 'not allowed'; end if;
      if new.status is distinct from old.status then
        if new.status in ('pending_approval', 'approved') then raise exception 'Use "Ask for approval"'; end if;
        if new.status = 'ordered' and old.status <> 'approved' then raise exception 'An order needs approval first'; end if;
        if new.status = 'received' and old.status <> 'ordered' then raise exception 'Only an ordered item can be received'; end if;
        if old.status in ('received', 'cancelled') then raise exception 'order is final'; end if;
        if old.status = 'pending_approval' and new.status <> 'cancelled' then raise exception 'Waiting for approval'; end if;
      end if;
      if old.status <> 'draft' and (new.amount_rupees <> old.amount_rupees or new.title <> old.title or new.vendor_id is distinct from old.vendor_id) then
        raise exception 'The amount, title and vendor are locked once approval is asked';
      end if;
    end if;
  end if;
  return new;
end $$;
create trigger purchase_orders_guard before insert or update on public.purchase_orders for each row execute function public.guard_po();

create function public.request_po_approval(p_po uuid) returns text
language plpgsql security definer set search_path = public as $$
declare po public.purchase_orders; aid uuid;
begin
  if auth.uid() is null or public.is_guest() then return 'Create an account first'; end if;
  select * into po from public.purchase_orders where id = p_po for update;
  if not found then return 'Not found'; end if;
  if not public.company_can(po.company_id, 'procurement', 'rw') then return 'Not allowed'; end if;
  if po.status <> 'draft' then return 'Only a draft can be sent for approval'; end if;
  if po.amount_rupees <= 0 then return 'Put the amount on the order first'; end if;
  insert into public.approval_requests (company_id, created_by, kind, title, detail, amount_rupees, ref_table, ref_id)
  values (po.company_id, auth.uid(), 'purchase', left('PO-' || po.seq || ': ' || po.title, 160), '', po.amount_rupees, 'purchase_orders', po.id) returning id into aid;
  update public.purchase_orders set status = 'pending_approval', approval_id = aid where id = p_po;
  return 'ok';
end $$;

-- ===========================================================================================================================
-- VENTURE: strategy, goals, risks, governance, marketing, products, compliance, expansion, CRM history, saved dashboards
-- ===========================================================================================================================
create table public.strategy_docs (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  created_by uuid default auth.uid() references public.profiles(id) on delete set null,
  kind text not null check (kind in ('model', 'products', 'revenue', 'customers', 'positioning', 'competitors', 'plan', 'growth', 'expansion', 'brand')),
  title text not null check (char_length(title) between 1 and 120),
  body text not null default '' check (char_length(body) <= 8000),
  updated_at timestamptz not null default now(),
  created_at timestamptz not null default now()
);
create index on public.strategy_docs (company_id, kind);
create function public.touch_updated_at() returns trigger language plpgsql as $$ begin new.updated_at := now(); return new; end $$;
create trigger strategy_docs_touch before update on public.strategy_docs for each row execute function public.touch_updated_at();

create table public.objectives (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  created_by uuid default auth.uid() references public.profiles(id) on delete set null,
  title text not null check (char_length(title) between 1 and 160),
  period text not null default '' check (char_length(period) <= 20),
  owner_note text not null default '' check (char_length(owner_note) <= 80),
  status text not null default 'on_track' check (status in ('on_track', 'at_risk', 'off_track', 'done')),
  due_on date,
  created_at timestamptz not null default now()
);
create table public.key_results (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  created_by uuid default auth.uid() references public.profiles(id) on delete set null,
  objective_id uuid not null references public.objectives(id) on delete cascade,
  title text not null check (char_length(title) between 1 and 160),
  target numeric(16,2) not null check (target > 0 and target < 1000000000000),
  current numeric(16,2) not null default 0 check (current >= 0 and current < 1000000000000),
  unit text not null default '' check (char_length(unit) <= 20),
  created_at timestamptz not null default now()
);
create index on public.key_results (objective_id);

create table public.risks (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  created_by uuid default auth.uid() references public.profiles(id) on delete set null,
  title text not null check (char_length(title) between 1 and 160),
  category text not null default 'other' check (category in ('market', 'financial', 'operational', 'legal', 'people', 'technology', 'other')),
  likelihood int not null default 3 check (likelihood between 1 and 5),
  impact int not null default 3 check (impact between 1 and 5),
  score int generated always as (likelihood * impact) stored,
  mitigation text not null default '' check (char_length(mitigation) <= 500),
  owner_note text not null default '' check (char_length(owner_note) <= 80),
  status text not null default 'open' check (status in ('open', 'mitigating', 'accepted', 'closed')),
  created_at timestamptz not null default now()
);

-- Records about how the company is run. These are YOUR notes, not filings: nothing here is sent to any registry. Never put ID numbers in them.
create table public.governance_records (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  created_by uuid default auth.uid() references public.profiles(id) on delete set null,
  kind text not null check (kind in ('board_meeting', 'resolution', 'director', 'approval', 'policy', 'decision')),
  title text not null check (char_length(title) between 1 and 160),
  held_on date,
  body text not null default '' check (char_length(body) <= 4000),
  status text not null default 'draft' check (status in ('draft', 'recorded')),
  created_at timestamptz not null default now()
);
create table public.equity_events (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  created_by uuid default auth.uid() references public.profiles(id) on delete set null,
  kind text not null check (kind in ('issue', 'transfer', 'option_grant', 'buyback', 'conversion', 'note')),
  holder_name text not null check (char_length(holder_name) between 1 and 120),
  shares numeric(16,2) not null default 0 check (shares >= 0 and shares < 1000000000000),
  price_rupees numeric(14,2) check (price_rupees >= 0 and price_rupees < 100000000000),
  on_date date not null default current_date,
  note text not null default '' check (char_length(note) <= 300),
  created_at timestamptz not null default now()
);

create table public.marketing_campaigns (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  created_by uuid default auth.uid() references public.profiles(id) on delete set null,
  name text not null check (char_length(name) between 1 and 120),
  channel text not null default 'social' check (channel in ('social', 'email', 'ads', 'events', 'content', 'other')),
  status text not null default 'planned' check (status in ('planned', 'running', 'paused', 'done')),
  budget_rupees numeric(14,2) not null default 0 check (budget_rupees >= 0 and budget_rupees < 100000000000),
  spent_rupees numeric(14,2) not null default 0 check (spent_rupees >= 0 and spent_rupees < 100000000000),
  leads int not null default 0 check (leads between 0 and 100000000),
  starts_on date,
  ends_on date,
  note text not null default '' check (char_length(note) <= 500),
  created_at timestamptz not null default now(),
  check (starts_on is null or ends_on is null or ends_on >= starts_on)
);
create table public.products (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  created_by uuid default auth.uid() references public.profiles(id) on delete set null,
  name text not null check (char_length(name) between 1 and 120),
  kind text not null default 'product' check (kind in ('product', 'service')),
  status text not null default 'idea' check (status in ('idea', 'development', 'live', 'retired')),
  price_rupees numeric(14,2) not null default 0 check (price_rupees >= 0 and price_rupees < 100000000000),
  cost_rupees numeric(14,2) not null default 0 check (cost_rupees >= 0 and cost_rupees < 100000000000),
  launched_on date,
  description text not null default '' check (char_length(description) <= 1000),
  created_at timestamptz not null default now()
);
create table public.product_feedback (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  created_by uuid default auth.uid() references public.profiles(id) on delete set null,
  product_id uuid not null references public.products(id) on delete cascade,
  rating int check (rating between 1 and 5),
  source text not null default '' check (char_length(source) <= 60),
  body text not null check (char_length(body) between 1 and 500),
  created_at timestamptz not null default now()
);
create index on public.product_feedback (product_id);

-- Compliance reminders. A reminder only: ticking one off files nothing with any authority.
alter table public.legal_items drop constraint legal_items_kind_check;
alter table public.legal_items add constraint legal_items_kind_check
  check (kind in ('contract', 'licence', 'agreement', 'ip', 'tax', 'other', 'trademark', 'patent', 'regulatory', 'correspondence'));
create table public.compliance_items (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  created_by uuid default auth.uid() references public.profiles(id) on delete set null,
  title text not null check (char_length(title) between 1 and 160),
  category text not null default 'other' check (category in ('tax', 'gst', 'licence', 'registration', 'labour', 'data_privacy', 'other')),
  due_on date not null,
  repeat text not null default 'none' check (repeat in ('none', 'monthly', 'quarterly', 'yearly')),
  status text not null default 'open' check (status in ('open', 'done')),
  done_on date,
  spawned boolean not null default false,
  note text not null default '' check (char_length(note) <= 500),
  created_at timestamptz not null default now()
);
create index on public.compliance_items (company_id, status, due_on);

create function public.guard_compliance() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  new.spawned := old.spawned;
  if new.status = 'done' and old.status <> 'done' then
    new.done_on := current_date;
    if new.repeat <> 'none' then new.spawned := true; end if;
  elsif new.status = 'open' and old.status = 'done' then
    new.done_on := null;
  end if;
  return new;
end $$;
create trigger compliance_guard before update on public.compliance_items for each row execute function public.guard_compliance();
create function public.compliance_next_copy() returns trigger
language plpgsql security definer set search_path = public as $$
declare step interval; nxt date;
begin
  if new.status = 'done' and old.status <> 'done' and new.spawned and not old.spawned then
    step := case new.repeat when 'monthly' then interval '1 month' when 'quarterly' then interval '3 months' else interval '1 year' end;
    nxt := new.due_on;
    for i in 1..400 loop exit when nxt > current_date; nxt := (nxt + step)::date; end loop;
    insert into public.compliance_items (company_id, created_by, title, category, due_on, repeat, note)
    values (new.company_id, new.created_by, new.title, new.category, nxt, new.repeat, new.note);
  end if;
  return null;
end $$;
create trigger compliance_next_copy after update on public.compliance_items for each row execute function public.compliance_next_copy();

create table public.expansion_items (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  created_by uuid default auth.uid() references public.profiles(id) on delete set null,
  kind text not null default 'market' check (kind in ('market', 'location', 'partnership', 'acquisition', 'other')),
  title text not null check (char_length(title) between 1 and 160),
  status text not null default 'idea' check (status in ('idea', 'researching', 'planning', 'launched', 'dropped')),
  target_on date,
  budget_rupees numeric(14,2) not null default 0 check (budget_rupees >= 0 and budget_rupees < 100000000000),
  note text not null default '' check (char_length(note) <= 1000),
  created_at timestamptz not null default now()
);

alter table public.crm_contacts
  add column segment text not null default '' check (char_length(segment) <= 40),
  add column source text not null default '' check (char_length(source) <= 40);
create table public.crm_activities (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  created_by uuid default auth.uid() references public.profiles(id) on delete set null,
  contact_id uuid not null references public.crm_contacts(id) on delete cascade,
  kind text not null default 'note' check (kind in ('call', 'email', 'meeting', 'note')),
  body text not null check (char_length(body) between 1 and 500),
  on_date date not null default current_date,
  created_at timestamptz not null default now()
);
create index on public.crm_activities (contact_id);

-- Documents: a folder name and an expiry date (for contracts, licences, certificates).
alter table public.documents
  add column folder text not null default '' check (char_length(folder) <= 60),
  add column expires_on date;

-- Your own saved PULSE layout: which cards, which period, for all companies or one.
create function public.valid_widgets(w text[]) returns boolean
language sql immutable as $$
  select cardinality(w) <= 20 and not exists (select 1 from unnest(w) x where x !~ '^[a-z_]{1,32}$');
$$;
create table public.dashboard_prefs (
  user_id uuid not null default auth.uid() references public.profiles(id) on delete cascade,
  scope text not null check (scope = 'all' or scope ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'),
  widgets text[] not null default '{}' check (public.valid_widgets(widgets)),
  period text not null default 'month' check (period in ('month', 'quarter', 'year', 'all')),
  updated_at timestamptz not null default now(),
  primary key (user_id, scope)
);
alter table public.dashboard_prefs enable row level security;
create policy "reads own layout" on public.dashboard_prefs for select to authenticated using (user_id = auth.uid());
create policy "saves own layout" on public.dashboard_prefs for insert to authenticated
  with check (user_id = auth.uid() and (scope = 'all' or public.is_company_member(scope::uuid)));
create policy "changes own layout" on public.dashboard_prefs for update to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid() and (scope = 'all' or public.is_company_member(scope::uuid)));
create policy "deletes own layout" on public.dashboard_prefs for delete to authenticated using (user_id = auth.uid());
create trigger dashboard_prefs_touch before update on public.dashboard_prefs for each row execute function public.touch_updated_at();

-- ===========================================================================================================================
-- Automation engine and the PULSE numbers
-- ===========================================================================================================================
create function public._auto_fire(a public.automations, k text, msg text, lnk text) returns boolean
language plpgsql security definer set search_path = public as $$
declare ins uuid; own uuid;
begin
  insert into public.automation_log (company_id, automation_id, subject_key, message) values (a.company_id, a.id, left(k, 80), left(msg, 200))
  on conflict do nothing returning id into ins;
  if ins is null then return false; end if;
  if a.action_kind = 'notify_owner' then
    select owner_id into own from public.companies where id = a.company_id;
    perform public.notify(own, 'business', a.name, msg, lnk);
  else
    insert into public.tasks (company_id, created_by, title, priority, due_on, description)
    values (a.company_id, auth.uid(), left('Follow up: ' || msg, 200), 'high', current_date + 3, left('Made by the automation "' || a.name || '"', 1000));
  end if;
  return true;
end $$;

-- Looks at your records once, for every automation that an admin switched on. Returns how many things it acted on (at most 50 per run).
create function public.run_automations(p_company uuid) returns int
language plpgsql security definer set search_path = public as $$
declare a public.automations; s record; n int := 0;
begin
  if auth.uid() is null or public.is_guest() then raise exception 'Create an account first'; end if;
  if not public.is_company_admin(p_company) then raise exception 'Only an owner, director or admin can run automations'; end if;
  for a in select * from public.automations where company_id = p_company and enabled order by created_at loop
    exit when n >= 50;
    if a.trigger_kind = 'task_overdue' then
      for s in select id, title from public.tasks where company_id = p_company and status <> 'done' and due_on is not null and due_on < current_date - a.days loop
        exit when n >= 50; if public._auto_fire(a, 'task:' || s.id, 'Task is overdue: ' || s.title, '/work') then n := n + 1; end if;
      end loop;
    elsif a.trigger_kind = 'invoice_due' then
      for s in select id, number from public.invoices where company_id = p_company and status = 'sent' and due_on < current_date - a.days loop
        exit when n >= 50; if public._auto_fire(a, 'inv:' || s.id, 'Invoice ' || s.number || ' is still unpaid', '/books') then n := n + 1; end if;
      end loop;
    elsif a.trigger_kind = 'compliance_due' then
      for s in select id, title from public.compliance_items where company_id = p_company and status = 'open' and due_on <= current_date + a.days loop
        exit when n >= 50; if public._auto_fire(a, 'comp:' || s.id, 'Reminder due: ' || s.title, '/ws/compliance') then n := n + 1; end if;
      end loop;
    elsif a.trigger_kind = 'contract_renewal' then
      for s in select id, title from public.legal_items where company_id = p_company and status = 'active' and renews_on is not null and renews_on <= current_date + a.days loop
        exit when n >= 50; if public._auto_fire(a, 'legal:' || s.id, 'Renewal coming up: ' || s.title, '/legal') then n := n + 1; end if;
      end loop;
    elsif a.trigger_kind = 'leave_pending' then
      for s in select id from public.leave_requests where company_id = p_company and status = 'pending' and created_at < now() - make_interval(days => a.days) loop
        exit when n >= 50; if public._auto_fire(a, 'leave:' || s.id, 'A leave request is waiting for a decision', '/ws/leave') then n := n + 1; end if;
      end loop;
    elsif a.trigger_kind = 'approval_pending' then
      for s in select id, title from public.approval_requests where company_id = p_company and status = 'pending' and created_at < now() - make_interval(days => a.days) loop
        exit when n >= 50; if public._auto_fire(a, 'appr:' || s.id, 'Waiting for approval: ' || s.title, '/ws/approvals') then n := n + 1; end if;
      end loop;
    elsif a.trigger_kind = 'stock_low' then
      for s in select id, name from public.inventory_items where company_id = p_company and reorder_level > 0 and qty <= reorder_level loop
        exit when n >= 50; if public._auto_fire(a, 'stock:' || s.id || ':' || to_char(current_date, 'IYYY-IW'), 'Stock is low: ' || s.name, '/ws/inventory') then n := n + 1; end if;
      end loop;
    end if;
    update public.automations set last_run_at = now() where id = a.id;
  end loop;
  insert into public.company_audit (company_id, actor, action, subject, detail) values (p_company, auth.uid(), 'automations.run', '', jsonb_build_object('acted', n));
  return n;
end $$;

-- One row per company you belong to, with a number only where your role may see that area (the others are null).
create function public.ops_summary() returns table (
  company_id uuid, employees int, leave_pending int, approvals_pending int, payables numeric, bills_overdue int, compliance_due int, cases_open int,
  low_stock int, risks_open int, meetings_upcoming int, objectives_off_track int, payroll_status text, contracts_renewing int)
language sql stable security definer set search_path = public as $$
  select c.id,
    case when public.company_can(c.id, 'ops', 'r') or public.company_can(c.id, 'hr', 'r') then (select count(*)::int from public.employees e where e.company_id = c.id and e.status <> 'exited') end,
    case when public.company_can(c.id, 'hr', 'r') then (select count(*)::int from public.leave_requests l where l.company_id = c.id and l.status = 'pending') end,
    case when public.is_company_admin(c.id) then (select count(*)::int from public.approval_requests r where r.company_id = c.id and r.status = 'pending') end,
    case when public.company_can(c.id, 'finance', 'r') then (select coalesce(sum(b.amount_rupees), 0) from public.bills b where b.company_id = c.id and b.status = 'open') end,
    case when public.company_can(c.id, 'finance', 'r') then (select count(*)::int from public.bills b where b.company_id = c.id and b.status = 'open' and b.due_on < current_date) end,
    case when public.company_can(c.id, 'legal', 'r') then (select count(*)::int from public.compliance_items k where k.company_id = c.id and k.status = 'open' and k.due_on <= current_date + 30) end,
    case when public.company_can(c.id, 'ops', 'r') then (select count(*)::int from public.support_cases s where s.company_id = c.id and s.status in ('open', 'in_progress', 'waiting')) end,
    case when public.company_can(c.id, 'ops', 'r') then (select count(*)::int from public.inventory_items i where i.company_id = c.id and i.reorder_level > 0 and i.qty <= i.reorder_level) end,
    case when public.company_can(c.id, 'strategy', 'r') then (select count(*)::int from public.risks x where x.company_id = c.id and x.status in ('open', 'mitigating')) end,
    case when public.company_can(c.id, 'ops', 'r') then (select count(*)::int from public.meetings m where m.company_id = c.id and m.starts_at >= now() and m.starts_at < now() + interval '7 days') end,
    case when public.company_can(c.id, 'strategy', 'r') then (select count(*)::int from public.objectives o where o.company_id = c.id and o.status in ('at_risk', 'off_track')) end,
    case when public.company_can(c.id, 'payroll', 'r') then (select r.status from public.payroll_runs r where r.company_id = c.id order by r.period desc limit 1) end,
    case when public.company_can(c.id, 'legal', 'r') then (select count(*)::int from public.legal_items g where g.company_id = c.id and g.status = 'active' and g.renews_on is not null and g.renews_on <= current_date + 30) end
  from public.companies c
  where public.is_company_member(c.id) and c.archived_at is null;
$$;

-- The payroll trail: one audit line per step (prepared, approved, closed), not one per payslip.
create function public.audit_payroll() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'INSERT' then
    insert into public.company_audit (company_id, actor, action, subject) values (new.company_id, auth.uid(), 'payroll.prepared', new.period);
  elsif tg_op = 'DELETE' then
    insert into public.company_audit (company_id, actor, action, subject) values (old.company_id, auth.uid(), 'payroll.discarded', old.period);
  elsif new.status is distinct from old.status then
    insert into public.company_audit (company_id, actor, action, subject, detail) values (new.company_id, auth.uid(), 'payroll.' || new.status, new.period, jsonb_build_object('net', new.total_net));
  end if;
  return null;
end $$;
create trigger payroll_runs_audit after insert or update or delete on public.payroll_runs for each row execute function public.audit_payroll();

-- ===========================================================================================================================
-- Switch the rules on for every new table.
-- ===========================================================================================================================
-- people
select public._ops_table('departments',      'ops,hr',          'hr', false, 200);
select public._ops_table('employees',        'hr,payroll',  'hr', true,  1000, array['department_id', 'departments', 'manager_id', 'employees']);
select public._ops_table('employee_notes',   'hr', 'hr', false, 10000, array['employee_id', 'employees']);
select public._ops_table('employee_checks',  'hr', 'hr', false, 10000, array['employee_id', 'employees']);
select public._ops_table('attendance',       'hr', 'hr', false, 100000, array['employee_id', 'employees'], 'siud', 0);
select public._ops_table('reviews',          'hr', 'hr', false, 10000, array['employee_id', 'employees']);
select public._ops_table('trainings',        'hr', 'hr', false, 10000, array['employee_id', 'employees']);
select public._ops_table('leave_requests',   'hr', 'hr', true,  20000, array['employee_id', 'employees'], '');
-- payroll (policies written above; payslips and runs change only through the functions)
select public._ops_table('compensation',     'payroll', 'payroll', true, 5000, array['employee_id', 'employees']);
select public._ops_table('payroll_runs',     'payroll', 'payroll', false, 600, '{}', '');
select public._ops_table('payslips',         'payroll', 'payroll', false, 50000, array['run_id', 'payroll_runs', 'employee_id', 'employees'], '', 0);
-- work
select public._ops_table('task_deps',        'projects', 'projects', false, 20000, array['task_id', 'tasks', 'depends_on_id', 'tasks'], 'sid');
select public._ops_table('task_comments',    'projects', 'projects', false, 50000, array['task_id', 'tasks'], 's');
create policy "team comments" on public.task_comments for insert to authenticated
  with check (public.company_can(company_id, 'projects', 'r') and created_by = auth.uid() and not public.is_guest());
create policy "remove own comments" on public.task_comments for delete to authenticated
  using ((created_by = auth.uid() and public.is_company_member(company_id)) or public.company_can(company_id, 'projects', 'rw'));
select public._ops_table('approval_requests', 'ops', 'ops', true, 5000, '{}', '');
select public._ops_table('automations',      'ops', 'ops', true, 40, '{}', '');
select public._ops_table('announcements',    'ops', 'ops', false, 1000, '{}', 'iud');
create policy "team reads announcements" on public.announcements for select to authenticated using (public.is_company_member(company_id));
select public._ops_table('meetings',         'ops', 'ops', false, 5000);
select public._ops_table('meeting_actions',  'ops', 'ops', false, 20000, array['meeting_id', 'meetings']);
select public._ops_table('support_cases',    'ops', 'ops', false, 50000, array['assignee_id', 'employees']);
select public._ops_table('case_notes',       'ops', 'ops', false, 100000, array['case_id', 'support_cases']);
select public._ops_table('inventory_items',  'ops', 'ops', false, 5000, array['vendor_id', 'vendors']);
select public._ops_table('stock_moves',      'ops', 'ops', true, 200000, array['item_id', 'inventory_items'], 'si');
select public._ops_table('assets',           'ops', 'ops', false, 5000, array['assigned_employee_id', 'employees']);
select public._ops_table('asset_logs',       'ops', 'ops', false, 50000, array['asset_id', 'assets']);
-- money and procurement
select public._ops_table('accounts',         'finance', 'finance', true, 500);
select public._ops_table('reconciliations',  'finance', 'finance', true, 5000, '{}', 'sid');
select public._ops_table('budgets',          'finance', 'finance', false, 10000);
select public._ops_table('vendors',          'procurement,finance', 'procurement', true, 2000);
select public._ops_table('bills',            'finance', 'finance', true, 50000, array['vendor_id', 'vendors'], 'siu');
create policy "deletes open bills" on public.bills for delete to authenticated using (public.company_can(company_id, 'finance', 'rw') and status = 'open');
select public._ops_table('purchase_orders',  'procurement', 'procurement', true, 20000, array['vendor_id', 'vendors'], 'siu');
create policy "deletes unapproved orders" on public.purchase_orders for delete to authenticated
  using (public.company_can(company_id, 'procurement', 'rw') and status in ('draft', 'cancelled'));
-- strategy and governance
select public._ops_table('strategy_docs',    'strategy', 'strategy', false, 500);
select public._ops_table('objectives',       'strategy', 'strategy', false, 1000);
select public._ops_table('key_results',      'strategy', 'strategy', false, 5000, array['objective_id', 'objectives']);
select public._ops_table('risks',            'strategy', 'strategy', false, 2000);
select public._ops_table('expansion_items',  'strategy', 'strategy', false, 2000);
select public._ops_table('governance_records', 'governance', 'governance', true, 5000);
select public._ops_table('equity_events',    'governance', 'governance', true, 10000);
-- sales and legal
select public._ops_table('marketing_campaigns', 'sales', 'sales', false, 2000);
select public._ops_table('products',         'sales', 'sales', false, 2000);
select public._ops_table('product_feedback', 'sales', 'sales', false, 20000, array['product_id', 'products']);
select public._ops_table('crm_activities',   'sales', 'sales', false, 100000, array['contact_id', 'crm_contacts']);
select public._ops_table('compliance_items', 'legal', 'legal', true, 5000);

-- The helper has done its job.
drop function public._ops_table(text, text, text, boolean, int, text[], text, int);

-- ===========================================================================================================================
-- Locks
-- ===========================================================================================================================
revoke all on function public.is_company_admin(uuid), public.is_my_employee(uuid), public.is_my_payslip(uuid, uuid), public.valid_widgets(text[]),
  public.decide_leave(uuid, boolean, text), public.cancel_leave(uuid), public.prepare_payroll(uuid, text), public.discard_payroll(uuid),
  public.approve_payroll(uuid), public.close_payroll(uuid), public.decide_approval(uuid, boolean, text), public.cancel_approval(uuid),
  public.request_po_approval(uuid), public.run_automations(uuid), public.ops_summary() from public, anon;
grant execute on function public.is_company_admin(uuid), public.is_my_employee(uuid), public.is_my_payslip(uuid, uuid), public.valid_widgets(text[]),
  public.decide_leave(uuid, boolean, text), public.cancel_leave(uuid), public.prepare_payroll(uuid, text), public.discard_payroll(uuid),
  public.approve_payroll(uuid), public.close_payroll(uuid), public.decide_approval(uuid, boolean, text), public.cancel_approval(uuid),
  public.request_po_approval(uuid), public.run_automations(uuid), public.ops_summary() to authenticated;
revoke all on function public.is_company_member_of(uuid, uuid), public._auto_fire(public.automations, text, text, text), public.guard_same_company(),
  public.limit_company_rows(), public.set_company_seq(), public.guard_employee(), public.guard_leave(), public.guard_payslip(), public.payroll_totals(),
  public.guard_task_dep(), public.guard_task_ops(), public.guard_task_done(), public.task_next_copy(), public.guard_inventory_item(), public.apply_stock_move(), public.guard_bill(),
  public.bill_paid(), public.guard_po(), public.guard_compliance(), public.compliance_next_copy(), public.audit_payroll(), public.touch_updated_at()
  from public, anon, authenticated;

-- Signed-out visitors get nothing, and guests stay read-only (same rule as every other table).
do $$ declare t text; begin
  foreach t in array array['departments','employees','employee_notes','employee_checks','attendance','reviews','trainings','leave_requests','compensation',
    'payroll_runs','payslips','task_deps','task_comments','approval_requests','purchase_orders','automations','automation_log','announcements','meetings',
    'meeting_actions','support_cases','case_notes','inventory_items','stock_moves','assets','asset_logs','accounts','reconciliations','budgets','vendors',
    'bills','strategy_docs','objectives','key_results','risks','governance_records','equity_events','marketing_campaigns','products','product_feedback',
    'compliance_items','expansion_items','crm_activities','dashboard_prefs'] loop
    execute format('revoke all on public.%I from anon', t);
    execute format('create policy "guests are read-only (insert)" on public.%I as restrictive for insert to authenticated with check (not public.is_guest())', t);
    execute format('create policy "guests are read-only (update)" on public.%I as restrictive for update to authenticated using (not public.is_guest())', t);
    execute format('create policy "guests are read-only (delete)" on public.%I as restrictive for delete to authenticated using (not public.is_guest())', t);
  end loop;
end $$;

-- ===========================================================================================================================
-- Own record, and a name list for giving people work
-- ===========================================================================================================================
create policy "reads own record" on public.employees for select to authenticated using (user_id = auth.uid());

-- People who plan work need names and job titles only, never phone numbers, notes or leave.
create function public.team_directory(p_company uuid) returns table (id uuid, full_name text, job_title text, department_id uuid, user_id uuid)
language sql stable security definer set search_path = public as $$
  select e.id, e.full_name, e.job_title, e.department_id, e.user_id from public.employees e
  where e.company_id = p_company and e.status <> 'exited'
    and (public.company_can(p_company, 'projects', 'r') or public.company_can(p_company, 'ops', 'r'))
  order by e.full_name;
$$;
revoke all on function public.team_directory(uuid) from public, anon;
grant execute on function public.team_directory(uuid) to authenticated;

-- ===========================================================================================================================
-- HR and salary powers count only when an owner, director or admin gave the role.
-- (Inviting people and changing roles works exactly as before; this only decides who may open the new private records.)
-- ===========================================================================================================================
alter table public.company_members add column people_access boolean not null default false;

create function public.guard_people_access() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'INSERT' or new.role is distinct from old.role or new.areas is distinct from old.areas
     or (old.status in ('requested', 'removed') and new.status is distinct from old.status) then
    new.people_access := new.status <> 'requested' and (public.is_trusted() or public.is_company_admin(new.company_id));
  else
    new.people_access := old.people_access;
  end if;
  return new;
end $$;
revoke all on function public.guard_people_access() from public, anon, authenticated;
create trigger company_members_people before insert or update on public.company_members for each row execute function public.guard_people_access();

create or replace function public.company_can(p uuid, p_area text, p_lvl text default 'r') returns boolean
language sql stable security definer set search_path = public as $$
  select auth.uid() is not null and (
    exists (select 1 from public.companies c where c.id = p and c.owner_id = auth.uid())
    or exists (select 1 from public.company_members m where m.company_id = p and m.user_id = auth.uid() and m.status = 'active'
               and public.role_allows(m.role, m.areas, p_area, p_lvl)
               and (p_area not in ('hr', 'payroll') or m.people_access or m.role in ('owner', 'director', 'admin'))));
$$;

-- ===========================================================================================================================
-- "Download my data": for the new company records, someone who is not an owner, director or admin of that company gets only
-- the fact that they entered a record, never its contents (salaries, reviews and notes are other people's).
-- Everything that was in the download before is unchanged.
-- ===========================================================================================================================
create or replace function public.export_my_data() returns jsonb
language plpgsql stable security definer set search_path = public, auth as $$
declare me uuid := auth.uid(); r record; part jsonb; out jsonb;
  company_records constant text[] := array['departments','employees','employee_notes','employee_checks','attendance','reviews','trainings','leave_requests',
    'compensation','payroll_runs','payslips','task_deps','purchase_orders','automations','meetings','meeting_actions','support_cases','case_notes',
    'inventory_items','stock_moves','assets','asset_logs','accounts','reconciliations','budgets','vendors','bills','strategy_docs','objectives','key_results',
    'risks','governance_records','equity_events','marketing_campaigns','products','product_feedback','compliance_items','expansion_items','crm_activities','announcements'];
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
    if r.rel = any(company_records) and r.col <> 'user_id' then
      execute format('select coalesce(jsonb_agg(case when public.is_company_admin(t.company_id) then to_jsonb(t)
                        else jsonb_build_object(''id'', t.id, ''company_id'', t.company_id, ''created_at'', t.created_at) end), ''[]''::jsonb)
                      from (select * from public.%I where %I = $1 limit 2000) t', r.rel, r.col) into part using me;
    else
      execute format('select coalesce(jsonb_agg(to_jsonb(t)), ''[]''::jsonb) from (select * from public.%I where %I = $1 limit 2000) t', r.rel, r.col) into part using me;
    end if;
    if part <> '[]'::jsonb then out := out || jsonb_build_object(r.rel || '.' || r.col, part); end if;
  end loop;
  return out;
end $$;
revoke all on function public.export_my_data() from public, anon;
grant execute on function public.export_my_data() to authenticated;

-- ===========================================================================================================================
-- Written permissions (new tables are closed until opened) and the second sign-in step on every new table
-- ===========================================================================================================================
do $$ declare t text; p record; ops text; begin
  foreach t in array array['departments','employees','employee_notes','employee_checks','attendance','reviews','trainings','leave_requests','compensation',
    'payroll_runs','payslips','task_deps','task_comments','approval_requests','purchase_orders','automations','automation_log','announcements','meetings',
    'meeting_actions','support_cases','case_notes','inventory_items','stock_moves','assets','asset_logs','accounts','reconciliations','budgets','vendors',
    'bills','strategy_docs','objectives','key_results','risks','governance_records','equity_events','marketing_campaigns','products','product_feedback',
    'compliance_items','expansion_items','crm_activities','dashboard_prefs'] loop
    execute format('revoke all on public.%I from anon, authenticated', t);
    -- exactly the actions that have a row rule, and nothing more
    select string_agg(distinct v, ', ') into ops from (
      select case cmd when 'SELECT' then 'select' when 'INSERT' then 'insert' when 'UPDATE' then 'update' when 'DELETE' then 'delete' end as v
      from pg_policies where schemaname = 'public' and tablename = t and permissive = 'PERMISSIVE') x where v is not null;
    if ops is not null then execute format('grant %s on public.%I to authenticated', ops, t); end if;
    execute format('grant all on public.%I to service_role', t);
    execute format('create policy "second step" on public.%I as restrictive for all to authenticated using ((select public.second_step_ok())) with check ((select public.second_step_ok()))', t);
  end loop;
end $$;
-- a payslip: only the amounts and the note can ever be typed over
revoke update on public.payslips from authenticated;
grant update (gross_rupees, deductions_rupees, note) on public.payslips to authenticated;

-- An index for every new link between tables, so lists and deletes stay quick.
do $$ declare f record; begin
  for f in select cl.relname as rel, a.attname as col from pg_constraint c join pg_class cl on cl.oid = c.conrelid
             join pg_attribute a on a.attrelid = c.conrelid and a.attnum = c.conkey[1]
           where c.contype = 'f' and c.connamespace = 'public'::regnamespace
             and not exists (select 1 from pg_index i where i.indrelid = c.conrelid and i.indkey[0] = c.conkey[1]) loop
    execute format('create index if not exists %I on public.%I (%I)', left(f.rel || '_' || f.col || '_link', 63), f.rel, f.col);
  end loop;
end $$;

-- ---- keep these last two lines ----
notify pgrst, 'reload schema';
insert into public.schema_migrations (version, name) values ('0019', 'founder_operations');

-- ##### 0020_investor_and_record_keeping.sql #####
-- =============================================================================
-- Migration 0020: investor_and_record_keeping
-- Run once in Supabase > SQL Editor. It keeps all data. Running it twice is refused. Never edit it after it has run anywhere.
-- =============================================================================
do $$ begin
  if to_regclass('public.schema_migrations') is null then
    raise exception 'Run the earlier migrations first: this database has no migration log yet (run supabase/adopt-baseline.sql once).';
  end if;
  if not exists (select 1 from public.schema_migrations where version = '0019') then
    raise exception 'Run the earlier migrations first: this database is not at 0019 yet.';
  end if;
  if exists (select 1 from public.schema_migrations where version = '0020') then
    raise exception 'Migration 0020 was already applied. Nothing was changed.';
  end if;
end $$;

-- =============================================================================
-- 1. Company records stay with the company when a staff member deletes their account.
--    Before this, the records they had typed in were deleted with them. Now only their name is taken off.
--    (When the OWNER deletes their account the company goes, and everything in it, as before.)
-- =============================================================================
do $$ declare t text; con text; begin
  foreach t in array array['cap_holders','company_updates','crm_contacts','documents','invoices','ledger','legal_items','projects','tasks'] loop
    select c.conname into con from pg_constraint c
      join pg_attribute a on a.attrelid = c.conrelid and a.attnum = c.conkey[1]
      where c.conrelid = ('public.' || t)::regclass and c.contype = 'f' and a.attname = 'created_by';
    execute format('alter table public.%I alter column created_by drop not null', t);
    execute format('alter table public.%I drop constraint %I', t, con);
    execute format('alter table public.%I add constraint %I foreign key (created_by) references public.profiles(id) on delete set null', t, con);
  end loop;
end $$;

-- =============================================================================
-- 2. "Download my data": a former staff member no longer gets the contents of the company records they typed in.
-- =============================================================================
create or replace function public.export_my_data() returns jsonb
language plpgsql stable security definer set search_path = public, auth as $$
declare me uuid := auth.uid(); r record; part jsonb; out jsonb;
  company_records constant text[] := array['departments','employees','employee_notes','employee_checks','attendance','reviews','trainings','leave_requests',
    'compensation','payroll_runs','payslips','task_deps','purchase_orders','automations','meetings','meeting_actions','support_cases','case_notes',
    'inventory_items','stock_moves','assets','asset_logs','accounts','reconciliations','budgets','vendors','bills','strategy_docs','objectives','key_results',
    'risks','governance_records','equity_events','marketing_campaigns','products','product_feedback','compliance_items','expansion_items','crm_activities','announcements'];
  older_company_records constant text[] := array['cap_holders','company_updates','crm_contacts','documents','invoices','ledger','legal_items','projects','tasks'];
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
    if r.rel = any(company_records) and r.col <> 'user_id' then
      execute format('select coalesce(jsonb_agg(case when public.is_company_admin(t.company_id) then to_jsonb(t)
                        else jsonb_build_object(''id'', t.id, ''company_id'', t.company_id, ''created_at'', t.created_at) end), ''[]''::jsonb)
                      from (select * from public.%I where %I = $1 limit 2000) t', r.rel, r.col) into part using me;
    elsif r.rel = any(older_company_records) and r.col <> 'user_id' then
      -- the same rule for the records that existed before: full contents only while you are still in that company
      execute format('select coalesce(jsonb_agg(case when public.is_company_member(t.company_id) then to_jsonb(t)
                        else jsonb_build_object(''id'', t.id, ''company_id'', t.company_id, ''created_at'', t.created_at) end), ''[]''::jsonb)
                      from (select * from public.%I where %I = $1 limit 2000) t', r.rel, r.col) into part using me;
    else
      execute format('select coalesce(jsonb_agg(to_jsonb(t)), ''[]''::jsonb) from (select * from public.%I where %I = $1 limit 2000) t', r.rel, r.col) into part using me;
    end if;
    if part <> '[]'::jsonb then out := out || jsonb_build_object(r.rel || '.' || r.col, part); end if;
  end loop;
  return out;
end $$;
revoke all on function public.export_my_data() from public, anon;
grant execute on function public.export_my_data() to authenticated;

-- =============================================================================
-- 3. Investor: a private deal room (questions, meetings, terms discussed), where a holding is, and the cost of a part sold.
--    All of it is the investor's own private record. Nothing here is shared, signed or binding.
-- =============================================================================
create table public.deal_records (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null default auth.uid() references public.profiles(id) on delete cascade,
  deal_id    uuid not null references public.deals(id) on delete cascade,
  kind       text not null check (kind in ('question', 'meeting', 'term')),
  title      text not null check (char_length(btrim(title)) between 1 and 160),
  detail     text not null default '' check (char_length(detail) <= 2000),
  answer     text not null default '' check (char_length(answer) <= 2000),
  on_date    date,
  status     text not null default 'open' check (status in ('open', 'answered', 'done', 'proposed', 'agreed', 'declined')),
  created_at timestamptz not null default now()
);
create index on public.deal_records (deal_id);
create index on public.deal_records (user_id);
alter table public.deal_records enable row level security;
create policy "reads own deal room" on public.deal_records for select to authenticated using (user_id = auth.uid());
create policy "adds to own deal room" on public.deal_records for insert to authenticated
  with check (user_id = auth.uid() and not public.is_guest() and exists (select 1 from public.deals d where d.id = deal_id and d.user_id = auth.uid()));
create policy "edits own deal room" on public.deal_records for update to authenticated using (user_id = auth.uid())
  with check (user_id = auth.uid() and exists (select 1 from public.deals d where d.id = deal_id and d.user_id = auth.uid()));
create policy "removes from own deal room" on public.deal_records for delete to authenticated using (user_id = auth.uid());
create policy "guests are read-only (insert)" on public.deal_records as restrictive for insert to authenticated with check (not public.is_guest());
create policy "guests are read-only (update)" on public.deal_records as restrictive for update to authenticated using (not public.is_guest());
create policy "guests are read-only (delete)" on public.deal_records as restrictive for delete to authenticated using (not public.is_guest());
create policy "second step" on public.deal_records as restrictive for all to authenticated using ((select public.second_step_ok())) with check ((select public.second_step_ok()));
create trigger deal_records_rate before insert on public.deal_records for each row execute function public.rate_limit('user_id', '300', '1 hour');
revoke all on public.deal_records from anon, authenticated;
grant select, insert, update, delete on public.deal_records to authenticated;
grant all on public.deal_records to service_role;

alter table public.investments add column region text not null default '' check (char_length(region) <= 60);
alter table public.investment_flows add column cost_rupees numeric(16,2) check (cost_rupees >= 0 and cost_rupees <= 1e12);

-- ---- keep these last two lines ----
notify pgrst, 'reload schema';
insert into public.schema_migrations (version, name) values ('0020', 'investor_and_record_keeping');
