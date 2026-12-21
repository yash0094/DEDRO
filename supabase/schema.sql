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

-- ##### 0011_founder_operations.sql #####
-- =============================================================================
-- Migration 0011: founder_operations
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
  if not exists (select 1 from public.schema_migrations where version = '0010') then
    raise exception 'Run the earlier migrations first: this database is not at 0010 yet.';
  end if;
  if exists (select 1 from public.schema_migrations where version = '0011') then
    raise exception 'Migration 0011 was already applied. Nothing was changed.';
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
  created_by uuid not null default auth.uid() references public.profiles(id) on delete cascade,
  name text not null check (char_length(name) between 1 and 80),
  note text not null default '' check (char_length(note) <= 300),
  created_at timestamptz not null default now()
);
create unique index departments_name on public.departments (company_id, lower(name));

create table public.employees (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  created_by uuid not null default auth.uid() references public.profiles(id) on delete cascade,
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
  created_by uuid not null default auth.uid() references public.profiles(id) on delete cascade,
  employee_id uuid not null references public.employees(id) on delete cascade,
  kind text not null default 'note' check (kind in ('note', 'praise', 'warning', 'other')),
  body text not null check (char_length(body) between 1 and 1000),
  created_at timestamptz not null default now()
);
create index on public.employee_notes (employee_id);

create table public.employee_checks (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  created_by uuid not null default auth.uid() references public.profiles(id) on delete cascade,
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
  created_by uuid not null default auth.uid() references public.profiles(id) on delete cascade,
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
  created_by uuid not null default auth.uid() references public.profiles(id) on delete cascade,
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
  created_by uuid not null default auth.uid() references public.profiles(id) on delete cascade,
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
  created_by uuid not null default auth.uid() references public.profiles(id) on delete cascade,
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
    if new.employee_id is null and new.user_id is not null then
      select id into new.employee_id from public.employees where company_id = new.company_id and user_id = new.user_id;
    end if;
  end if;
  return new;
end $$;
create trigger leave_guard before insert on public.leave_requests for each row execute function public.guard_leave();

-- Who may see a leave request: the person who asked, and HR. Who may ask: any team member for themselves, or HR on someone's behalf.
alter table public.leave_requests enable row level security;
create policy "reads leave" on public.leave_requests for select to authenticated
  using (user_id = auth.uid() or created_by = auth.uid() or public.company_can(company_id, 'hr', 'r'));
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
  if r.user_id = auth.uid() and not exists (select 1 from public.companies c where c.id = r.company_id and c.owner_id = auth.uid()) then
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
  created_by uuid not null default auth.uid() references public.profiles(id) on delete cascade,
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
  created_by uuid not null default auth.uid() references public.profiles(id) on delete cascade,
  period text not null check (period ~ '^[0-9]{4}-(0[1-9]|1[0-2])$'),
  status text not null default 'draft' check (status in ('draft', 'approved', 'closed')),
  approved_by uuid references public.profiles(id) on delete set null,
  approved_at timestamptz,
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
  created_by uuid not null default auth.uid() references public.profiles(id) on delete cascade,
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
  select status into st from public.payroll_runs where id = coalesce(old.run_id, new.run_id);
  if st is not null and st <> 'draft' then raise exception 'This payroll is locked'; end if;
  if tg_op = 'UPDATE' and (new.run_id <> old.run_id or new.employee_id <> old.employee_id or new.employee_name <> old.employee_name or new.company_id <> old.company_id) then
    raise exception 'Only the amounts and the note can change';
  end if;
  if tg_op = 'DELETE' then return old; end if;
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
  where e.company_id = p_company and e.status in ('active', 'on_leave') and (e.joined_on is null or e.joined_on <= month_end) and (e.exit_on is null or e.exit_on > month_end)
    and exists (select 1 from public.compensation x where x.employee_id = e.id and x.effective_from <= month_end);
  if n = 0 then return 'Add salary records for your people first'; end if;
  insert into public.payroll_runs (company_id, created_by, period) values (p_company, auth.uid(), p_period) returning id into rid;
  insert into public.payslips (company_id, created_by, run_id, employee_id, employee_name, gross_rupees, deductions_rupees)
  select e.company_id, auth.uid(), rid, e.id, e.full_name, c.monthly_rupees + c.allowances_rupees, c.deductions_rupees
  from public.employees e
  join lateral (select * from public.compensation x where x.employee_id = e.id and x.effective_from <= month_end order by x.effective_from desc limit 1) c on true
  where e.company_id = p_company and e.status in ('active', 'on_leave') and (e.joined_on is null or e.joined_on <= month_end) and (e.exit_on is null or e.exit_on > month_end);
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
  if r.created_by = auth.uid() and not exists (select 1 from public.companies c where c.id = r.company_id and c.owner_id = auth.uid()) then
    return 'A different admin must approve a payroll you prepared';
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
  created_by uuid not null default auth.uid() references public.profiles(id) on delete cascade,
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
  created_by uuid not null default auth.uid() references public.profiles(id) on delete cascade,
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
  created_by uuid not null default auth.uid() references public.profiles(id) on delete cascade,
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
  created_by uuid not null default auth.uid() references public.profiles(id) on delete cascade,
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
  using (created_by = auth.uid() or public.is_company_admin(company_id));
create policy "asks for approval" on public.approval_requests for insert to authenticated
  with check (created_by = auth.uid() and not public.is_guest() and status = 'pending' and ref_table is null and ref_id is null and public.is_company_member(company_id));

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
  created_by uuid not null default auth.uid() references public.profiles(id) on delete cascade,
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
  created_by uuid not null default auth.uid() references public.profiles(id) on delete cascade,
  title text not null check (char_length(title) between 1 and 120),
  body text not null default '' check (char_length(body) <= 2000),
  pinned boolean not null default false,
  created_at timestamptz not null default now()
);
create table public.meetings (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  created_by uuid not null default auth.uid() references public.profiles(id) on delete cascade,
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
  created_by uuid not null default auth.uid() references public.profiles(id) on delete cascade,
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
  created_by uuid not null default auth.uid() references public.profiles(id) on delete cascade,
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
  created_by uuid not null default auth.uid() references public.profiles(id) on delete cascade,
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
  created_by uuid not null default auth.uid() references public.profiles(id) on delete cascade,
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
  created_by uuid not null default auth.uid() references public.profiles(id) on delete cascade,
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
  created_by uuid not null default auth.uid() references public.profiles(id) on delete cascade,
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
  created_by uuid not null default auth.uid() references public.profiles(id) on delete cascade,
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
  created_by uuid not null default auth.uid() references public.profiles(id) on delete cascade,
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
  created_by uuid not null default auth.uid() references public.profiles(id) on delete cascade,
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
  created_by uuid not null default auth.uid() references public.profiles(id) on delete cascade,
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
  created_by uuid not null default auth.uid() references public.profiles(id) on delete cascade,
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
  created_by uuid not null default auth.uid() references public.profiles(id) on delete cascade,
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
      if old.status <> 'draft' and new.amount_rupees <> old.amount_rupees then raise exception 'The amount is locked once approval is asked'; end if;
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
  created_by uuid not null default auth.uid() references public.profiles(id) on delete cascade,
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
  created_by uuid not null default auth.uid() references public.profiles(id) on delete cascade,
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
  created_by uuid not null default auth.uid() references public.profiles(id) on delete cascade,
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
  created_by uuid not null default auth.uid() references public.profiles(id) on delete cascade,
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
  created_by uuid not null default auth.uid() references public.profiles(id) on delete cascade,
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
  created_by uuid not null default auth.uid() references public.profiles(id) on delete cascade,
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
  created_by uuid not null default auth.uid() references public.profiles(id) on delete cascade,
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
  created_by uuid not null default auth.uid() references public.profiles(id) on delete cascade,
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
  created_by uuid not null default auth.uid() references public.profiles(id) on delete cascade,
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
  created_by uuid not null default auth.uid() references public.profiles(id) on delete cascade,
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
  created_by uuid not null default auth.uid() references public.profiles(id) on delete cascade,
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
  created_by uuid not null default auth.uid() references public.profiles(id) on delete cascade,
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
select public._ops_table('employees',        'ops,hr,payroll',  'hr', true,  1000, array['department_id', 'departments', 'manager_id', 'employees']);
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
  using (created_by = auth.uid() or public.company_can(company_id, 'projects', 'rw'));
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

-- ---- keep these last two lines ----
notify pgrst, 'reload schema';
insert into public.schema_migrations (version, name) values ('0011', 'founder_operations');
