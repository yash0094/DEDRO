-- DEDRO — initial schema
-- Non-destructive: creates objects only. Run with `supabase db push`.
-- Every table has Row Level Security ON. Admin/premium flags can only be
-- changed by an admin (enforced in the database, not the app).

create extension if not exists "pgcrypto";

-- ---------------------------------------------------------------------------
-- PROFILES
-- ---------------------------------------------------------------------------
create table public.profiles (
  id          uuid primary key references auth.users(id) on delete cascade,
  full_name   text not null default '' check (char_length(full_name) <= 80),
  username    text unique check (username ~ '^[a-z0-9_.]{3,30}$'),
  headline    text default '' check (char_length(headline) <= 120),
  bio         text default '' check (char_length(bio) <= 500),
  avatar_path text,
  role        text not null default 'user' check (role in ('user','admin')),
  is_premium  boolean not null default false,
  created_at  timestamptz not null default now()
);

create or replace function public.is_admin()
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.profiles where id = auth.uid() and role = 'admin');
$$;

-- True for admins, and for trusted server roles (dashboard SQL editor,
-- service_role). App users arrive as "anon"/"authenticated" and are never trusted.
-- Guards below are SECURITY INVOKER so current_user is the caller's role.
create or replace function public.is_trusted()
returns boolean language sql stable set search_path = public as $$
  select public.is_admin() or current_user not in ('anon', 'authenticated');
$$;

-- Create a profile row whenever someone signs up.
create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles (id, full_name)
  values (new.id, coalesce(left(new.raw_user_meta_data->>'full_name', 80), ''));
  return new;
end $$;

create trigger on_auth_user_created
  after insert on auth.users for each row execute function public.handle_new_user();

-- Users may edit their own profile but never their role or premium flag.
create or replace function public.guard_profile_privileges()
returns trigger language plpgsql set search_path = public as $$
begin
  if (new.role is distinct from old.role or new.is_premium is distinct from old.is_premium)
      and not public.is_trusted() then
    raise exception 'Only an admin can change role or premium status';
  end if;
  return new;
end $$;

create trigger profiles_guard before update on public.profiles
  for each row execute function public.guard_profile_privileges();

alter table public.profiles enable row level security;
create policy "profiles readable by signed-in users" on public.profiles
  for select to authenticated using (true);
create policy "users update own profile" on public.profiles
  for update to authenticated using (id = auth.uid()) with check (id = auth.uid());

-- ---------------------------------------------------------------------------
-- COMPANIES (registered with DEDRO; approved + verified by admins)
-- ---------------------------------------------------------------------------
create table public.companies (
  id                    uuid primary key default gen_random_uuid(),
  owner_id              uuid not null references public.profiles(id) on delete cascade,
  name                  text not null check (char_length(name) between 2 and 80),
  tagline               text default '' check (char_length(tagline) <= 120),
  short_description     text default '' check (char_length(short_description) <= 400),
  description           text default '' check (char_length(description) <= 4000),
  problem_solved        text default '' check (char_length(problem_solved) <= 2000),
  future_ventures       text default '' check (char_length(future_ventures) <= 2000),
  location              text default '',
  branches              text[] not null default '{}',
  established_year      int check (established_year between 1800 and 2100),
  total_revenue         numeric(18,2) check (total_revenue >= 0),
  last_year_performance text default '' check (char_length(last_year_performance) <= 2000),
  share_value_info      text default '' check (char_length(share_value_info) <= 1000),
  contact_email         text default '',
  contact_phone         text default '',
  website               text default '' check (website = '' or website ~ '^https://'),
  logo_path             text,
  status                text not null default 'pending' check (status in ('pending','approved','rejected')),
  verified              boolean not null default false,
  created_at            timestamptz not null default now()
);
create index on public.companies (owner_id);

create or replace function public.is_company_owner(cid uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.companies where id = cid and owner_id = auth.uid());
$$;

create or replace function public.guard_company_admin_fields()
returns trigger language plpgsql set search_path = public as $$
begin
  if tg_op = 'INSERT' then
    if not public.is_trusted() then
      new.status := 'pending';
      new.verified := false;
    end if;
  elsif (new.status is distinct from old.status or new.verified is distinct from old.verified
         or new.owner_id is distinct from old.owner_id)
        and not public.is_trusted() then
    raise exception 'Only an admin can change status, verification or ownership';
  end if;
  return new;
end $$;

create trigger companies_guard before insert or update on public.companies
  for each row execute function public.guard_company_admin_fields();

alter table public.companies enable row level security;
create policy "approved companies are public; owners/admins see their own" on public.companies
  for select to authenticated using (status = 'approved' or owner_id = auth.uid() or public.is_admin());
create policy "users register companies they own" on public.companies
  for insert to authenticated with check (owner_id = auth.uid());
create policy "owners/admins update" on public.companies
  for update to authenticated using (owner_id = auth.uid() or public.is_admin());
create policy "owners/admins delete" on public.companies
  for delete to authenticated using (owner_id = auth.uid() or public.is_admin());

create table public.company_founders (
  id          uuid primary key default gen_random_uuid(),
  company_id  uuid not null references public.companies(id) on delete cascade,
  name        text not null check (char_length(name) between 2 and 80),
  title       text default '',
  bio         text default '' check (char_length(bio) <= 500),
  photo_path  text,
  created_at  timestamptz not null default now()
);
alter table public.company_founders enable row level security;
create policy "founders visible with their company" on public.company_founders
  for select to authenticated using (exists (select 1 from public.companies c where c.id = company_id));
create policy "company owner manages founders" on public.company_founders
  for all to authenticated using (public.is_company_owner(company_id)) with check (public.is_company_owner(company_id));

-- ---------------------------------------------------------------------------
-- HOME FEED: image-only advertisement posts
-- ---------------------------------------------------------------------------
create table public.posts (
  id          uuid primary key default gen_random_uuid(),
  company_id  uuid not null references public.companies(id) on delete cascade,
  author_id   uuid not null references public.profiles(id) on delete cascade,
  image_path  text not null,
  caption     text default '' check (char_length(caption) <= 600),
  label       text not null default 'sponsored'
              check (label in ('sponsored','business_update','venture','announcement')),
  created_at  timestamptz not null default now()
);
create index on public.posts (created_at desc);
alter table public.posts enable row level security;
create policy "posts of approved companies are visible" on public.posts
  for select to authenticated using (exists (select 1 from public.companies c where c.id = company_id));
create policy "company owner creates posts" on public.posts
  for insert to authenticated with check (author_id = auth.uid() and public.is_company_owner(company_id));
create policy "company owner/admin deletes posts" on public.posts
  for delete to authenticated using (public.is_company_owner(company_id) or public.is_admin());

create table public.post_likes (
  post_id    uuid references public.posts(id) on delete cascade,
  user_id    uuid references public.profiles(id) on delete cascade default auth.uid(),
  created_at timestamptz not null default now(),
  primary key (post_id, user_id)
);
alter table public.post_likes enable row level security;
create policy "likes readable" on public.post_likes for select to authenticated using (true);
create policy "like as yourself" on public.post_likes for insert to authenticated with check (user_id = auth.uid());
create policy "unlike your own" on public.post_likes for delete to authenticated using (user_id = auth.uid());

create table public.post_comments (
  id         uuid primary key default gen_random_uuid(),
  post_id    uuid not null references public.posts(id) on delete cascade,
  user_id    uuid not null references public.profiles(id) on delete cascade default auth.uid(),
  body       text not null check (char_length(body) between 1 and 500),
  created_at timestamptz not null default now()
);
alter table public.post_comments enable row level security;
create policy "comments readable" on public.post_comments for select to authenticated using (true);
create policy "comment as yourself" on public.post_comments for insert to authenticated with check (user_id = auth.uid());
create policy "delete own comment" on public.post_comments for delete to authenticated using (user_id = auth.uid() or public.is_admin());

-- ---------------------------------------------------------------------------
-- FOLLOW / CONNECT with companies
-- ---------------------------------------------------------------------------
create table public.follows (
  user_id    uuid references public.profiles(id) on delete cascade default auth.uid(),
  company_id uuid references public.companies(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_id, company_id)
);
alter table public.follows enable row level security;
create policy "see own follows; owners see their followers" on public.follows
  for select to authenticated using (user_id = auth.uid() or public.is_company_owner(company_id));
create policy "follow as yourself" on public.follows for insert to authenticated with check (user_id = auth.uid());
create policy "unfollow" on public.follows for delete to authenticated using (user_id = auth.uid());

create or replace function public.company_follower_count(cid uuid)
returns bigint language sql stable security definer set search_path = public as $$
  select count(*) from public.follows where company_id = cid;
$$;

-- ---------------------------------------------------------------------------
-- INVEST & EARN — NO PAYMENTS IN THE APP.
-- 1) investment_interests: user sends details; company is notified and
--    handles the process off-platform.
-- 2) investments: after paying the company directly, the user records
--    what they invested so DEDRO can show it in the portfolio.
-- ---------------------------------------------------------------------------
create table public.investment_interests (
  id               uuid primary key default gen_random_uuid(),
  user_id          uuid not null references public.profiles(id) on delete cascade default auth.uid(),
  company_id       uuid not null references public.companies(id) on delete cascade,
  full_name        text not null check (char_length(full_name) between 2 and 80),
  email            text not null check (email ~* '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
  phone            text default '',
  intended_amount  numeric(18,2) check (intended_amount >= 0),
  message          text default '' check (char_length(message) <= 1000),
  status           text not null default 'new' check (status in ('new','contacted','closed')),
  created_at       timestamptz not null default now()
);
alter table public.investment_interests enable row level security;
create policy "investor and company owner read" on public.investment_interests
  for select to authenticated using (user_id = auth.uid() or public.is_company_owner(company_id) or public.is_admin());
create policy "send interest as yourself" on public.investment_interests
  for insert to authenticated with check (user_id = auth.uid());
create policy "company owner updates status" on public.investment_interests
  for update to authenticated using (public.is_company_owner(company_id));

create table public.investments (
  id                 uuid primary key default gen_random_uuid(),
  user_id            uuid not null references public.profiles(id) on delete cascade default auth.uid(),
  company_id         uuid not null references public.companies(id) on delete restrict,
  amount_invested    numeric(18,2) not null check (amount_invested > 0),
  invested_on        date not null check (invested_on <= current_date),
  payment_method     text default '' check (char_length(payment_method) <= 60),
  payment_reference  text default '' check (char_length(payment_reference) <= 120),
  notes              text default '' check (char_length(notes) <= 500),
  created_at         timestamptz not null default now()
);
alter table public.investments enable row level security;
create policy "investor manages own records" on public.investments
  for all to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy "company owner sees records about them" on public.investments
  for select to authenticated using (public.is_company_owner(company_id));

create table public.investment_valuations (
  id             uuid primary key default gen_random_uuid(),
  investment_id  uuid not null references public.investments(id) on delete cascade,
  valued_on      date not null,
  value          numeric(18,2) not null check (value >= 0),
  created_at     timestamptz not null default now(),
  unique (investment_id, valued_on)
);
alter table public.investment_valuations enable row level security;
create policy "investor manages own valuations" on public.investment_valuations
  for all to authenticated
  using (exists (select 1 from public.investments i where i.id = investment_id and i.user_id = auth.uid()))
  with check (exists (select 1 from public.investments i where i.id = investment_id and i.user_id = auth.uid()));

-- ---------------------------------------------------------------------------
-- WORK & EARN (internships / jobs)
-- ---------------------------------------------------------------------------
create table public.jobs (
  id             uuid primary key default gen_random_uuid(),
  company_id     uuid not null references public.companies(id) on delete cascade,
  title          text not null check (char_length(title) between 2 and 100),
  description    text not null check (char_length(description) between 10 and 4000),
  work_mode      text not null check (work_mode in ('remote','onsite','hybrid')),
  stipend        text default '' check (char_length(stipend) <= 60),
  working_hours  text default '' check (char_length(working_hours) <= 60),
  location       text default '',
  ad_image_path  text,
  is_open        boolean not null default true,
  created_at     timestamptz not null default now()
);
alter table public.jobs enable row level security;
create policy "jobs visible" on public.jobs
  for select to authenticated using (exists (select 1 from public.companies c where c.id = company_id and c.status = 'approved') or public.is_company_owner(company_id));
create policy "company owner manages jobs" on public.jobs
  for all to authenticated using (public.is_company_owner(company_id)) with check (public.is_company_owner(company_id));

create table public.job_applications (
  id            uuid primary key default gen_random_uuid(),
  job_id        uuid not null references public.jobs(id) on delete cascade,
  applicant_id  uuid not null references public.profiles(id) on delete cascade default auth.uid(),
  full_name     text not null check (char_length(full_name) between 2 and 80),
  email         text not null check (email ~* '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
  phone         text default '',
  resume_path   text,
  cover_note    text default '' check (char_length(cover_note) <= 2000),
  status        text not null default 'submitted' check (status in ('submitted','shortlisted','rejected','hired')),
  created_at    timestamptz not null default now(),
  unique (job_id, applicant_id)
);
alter table public.job_applications enable row level security;
create policy "applicant and hiring company read" on public.job_applications
  for select to authenticated using (
    applicant_id = auth.uid()
    or exists (select 1 from public.jobs j where j.id = job_id and public.is_company_owner(j.company_id)));
create policy "apply as yourself" on public.job_applications
  for insert to authenticated with check (applicant_id = auth.uid());
create policy "hiring company updates status" on public.job_applications
  for update to authenticated using (exists (select 1 from public.jobs j where j.id = job_id and public.is_company_owner(j.company_id)));

-- ---------------------------------------------------------------------------
-- COMMUNITY: events, bookings, startup pitches
-- ---------------------------------------------------------------------------
create table public.events (
  id                 uuid primary key default gen_random_uuid(),
  created_by         uuid not null references public.profiles(id) on delete cascade default auth.uid(),
  organizer_name     text not null check (char_length(organizer_name) between 2 and 80),
  title              text not null check (char_length(title) between 2 and 120),
  short_description  text not null check (char_length(short_description) <= 300),
  details            text default '' check (char_length(details) <= 4000),
  category           text not null default 'general' check (category in ('general','dedro_special')),
  is_trending        boolean not null default false,
  starts_at          timestamptz not null,
  venue              text default '',
  capacity           int check (capacity > 0),
  cover_path         text,
  created_at         timestamptz not null default now()
);
create or replace function public.guard_event_admin_fields()
returns trigger language plpgsql set search_path = public as $$
begin
  if not public.is_trusted() then
    if tg_op = 'INSERT' then
      if new.category = 'dedro_special' or new.is_trending then
        raise exception 'Only DEDRO admins can create special or trending events';
      end if;
    elsif new.category is distinct from old.category or new.is_trending is distinct from old.is_trending then
      raise exception 'Only DEDRO admins can change category or trending';
    end if;
  end if;
  return new;
end $$;
create trigger events_guard before insert or update on public.events
  for each row execute function public.guard_event_admin_fields();
alter table public.events enable row level security;
create policy "events visible" on public.events for select to authenticated using (true);
create policy "create events as yourself" on public.events for insert to authenticated with check (created_by = auth.uid());
create policy "organizer/admin edits" on public.events for update to authenticated using (created_by = auth.uid() or public.is_admin());
create policy "organizer/admin deletes" on public.events for delete to authenticated using (created_by = auth.uid() or public.is_admin());

create table public.event_bookings (
  id         uuid primary key default gen_random_uuid(),
  event_id   uuid not null references public.events(id) on delete cascade,
  user_id    uuid not null references public.profiles(id) on delete cascade default auth.uid(),
  created_at timestamptz not null default now(),
  unique (event_id, user_id)
);
alter table public.event_bookings enable row level security;
create policy "attendee and organizer read" on public.event_bookings
  for select to authenticated using (user_id = auth.uid() or exists (select 1 from public.events e where e.id = event_id and e.created_by = auth.uid()));
create policy "book as yourself" on public.event_bookings for insert to authenticated with check (user_id = auth.uid());
create policy "cancel own booking" on public.event_bookings for delete to authenticated using (user_id = auth.uid());

create or replace function public.event_booking_count(eid uuid)
returns bigint language sql stable security definer set search_path = public as $$
  select count(*) from public.event_bookings where event_id = eid;
$$;

-- Enforce capacity in the database.
create or replace function public.enforce_event_capacity()
returns trigger language plpgsql security definer set search_path = public as $$
declare cap int;
begin
  select capacity into cap from public.events where id = new.event_id for update;
  if cap is not null and (select count(*) from public.event_bookings where event_id = new.event_id) >= cap then
    raise exception 'This event is full';
  end if;
  return new;
end $$;
create trigger event_capacity before insert on public.event_bookings
  for each row execute function public.enforce_event_capacity();

create table public.pitches (
  id             uuid primary key default gen_random_uuid(),
  user_id        uuid not null references public.profiles(id) on delete cascade default auth.uid(),
  startup_name   text not null check (char_length(startup_name) between 2 and 80),
  problem        text not null check (char_length(problem) between 10 and 2000),
  solution       text not null check (char_length(solution) between 10 and 2000),
  plan           text default '' check (char_length(plan) <= 4000),
  stage          text default 'idea' check (stage in ('idea','prototype','revenue','scaling')),
  contact_email  text not null check (contact_email ~* '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
  contact_phone  text default '',
  deck_path      text,
  status         text not null default 'submitted' check (status in ('submitted','reviewing','accepted','declined')),
  created_at     timestamptz not null default now()
);
alter table public.pitches enable row level security;
create policy "founder and admins read pitches" on public.pitches
  for select to authenticated using (user_id = auth.uid() or public.is_admin());
create policy "pitch as yourself" on public.pitches for insert to authenticated with check (user_id = auth.uid());
create policy "admins update pitch status" on public.pitches for update to authenticated using (public.is_admin());

-- ---------------------------------------------------------------------------
-- CONNECTIONS + CHAT (LinkedIn-style)
-- ---------------------------------------------------------------------------
create table public.connections (
  id            uuid primary key default gen_random_uuid(),
  requester_id  uuid not null references public.profiles(id) on delete cascade default auth.uid(),
  addressee_id  uuid not null references public.profiles(id) on delete cascade,
  status        text not null default 'pending' check (status in ('pending','accepted','declined')),
  created_at    timestamptz not null default now(),
  check (requester_id <> addressee_id)
);
create unique index connections_pair on public.connections
  (least(requester_id, addressee_id), greatest(requester_id, addressee_id));
alter table public.connections enable row level security;
create policy "participants read" on public.connections
  for select to authenticated using (auth.uid() in (requester_id, addressee_id));
create policy "request as yourself" on public.connections
  for insert to authenticated with check (requester_id = auth.uid() and status = 'pending');
create policy "addressee responds" on public.connections
  for update to authenticated using (addressee_id = auth.uid()) with check (addressee_id = auth.uid());
create policy "either side removes" on public.connections
  for delete to authenticated using (auth.uid() in (requester_id, addressee_id));

create table public.messages (
  id             uuid primary key default gen_random_uuid(),
  connection_id  uuid not null references public.connections(id) on delete cascade,
  sender_id      uuid not null references public.profiles(id) on delete cascade default auth.uid(),
  body           text not null check (char_length(body) between 1 and 2000),
  created_at     timestamptz not null default now()
);
create index on public.messages (connection_id, created_at);
alter table public.messages enable row level security;
create policy "participants read messages" on public.messages
  for select to authenticated using (exists (
    select 1 from public.connections c where c.id = connection_id and auth.uid() in (c.requester_id, c.addressee_id)));
create policy "participants send in accepted connections" on public.messages
  for insert to authenticated with check (sender_id = auth.uid() and exists (
    select 1 from public.connections c where c.id = connection_id and c.status = 'accepted'
      and auth.uid() in (c.requester_id, c.addressee_id)));

-- ---------------------------------------------------------------------------
-- SUPPORT, LOGOUT FEEDBACK, NEWS
-- ---------------------------------------------------------------------------
create table public.support_tickets (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null references public.profiles(id) on delete cascade default auth.uid(),
  kind       text not null default 'query' check (kind in ('query','feedback','bug')),
  subject    text not null check (char_length(subject) between 3 and 120),
  message    text not null check (char_length(message) between 5 and 4000),
  status     text not null default 'open' check (status in ('open','answered','closed')),
  created_at timestamptz not null default now()
);
alter table public.support_tickets enable row level security;
create policy "owner and admins read tickets" on public.support_tickets
  for select to authenticated using (user_id = auth.uid() or public.is_admin());
create policy "open ticket as yourself" on public.support_tickets for insert to authenticated with check (user_id = auth.uid());
create policy "admins update tickets" on public.support_tickets for update to authenticated using (public.is_admin());

create table public.logout_feedback (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null references public.profiles(id) on delete cascade default auth.uid(),
  reason     text not null check (char_length(reason) between 1 and 300),
  created_at timestamptz not null default now()
);
alter table public.logout_feedback enable row level security;
create policy "leave feedback as yourself" on public.logout_feedback for insert to authenticated with check (user_id = auth.uid());
create policy "admins read feedback" on public.logout_feedback for select to authenticated using (public.is_admin());

-- Written only by the news-ingest Edge Function (service role).
create table public.news_articles (
  id            uuid primary key default gen_random_uuid(),
  title         text not null,
  source_name   text not null,
  source_url    text not null unique,
  published_at  timestamptz,
  summary       text not null,
  created_at    timestamptz not null default now()
);
alter table public.news_articles enable row level security;
create policy "news readable" on public.news_articles for select to authenticated using (true);

-- ---------------------------------------------------------------------------
-- NOTIFICATIONS — every request/action lands here (the "database receives
-- all notifications" requirement). Rows are written only by triggers.
-- ---------------------------------------------------------------------------
create table public.notifications (
  id            uuid primary key default gen_random_uuid(),
  recipient_id  uuid not null references public.profiles(id) on delete cascade,
  actor_id      uuid references public.profiles(id) on delete set null,
  type          text not null,
  title         text not null,
  body          text default '',
  entity_table  text not null,
  entity_id     uuid not null,
  read_at       timestamptz,
  created_at    timestamptz not null default now()
);
create index on public.notifications (recipient_id, created_at desc);
alter table public.notifications enable row level security;
create policy "read own notifications" on public.notifications
  for select to authenticated using (recipient_id = auth.uid());
create policy "mark own notifications read" on public.notifications
  for update to authenticated using (recipient_id = auth.uid()) with check (recipient_id = auth.uid());

create or replace function public.notify(recipient uuid, ntype text, ntitle text, nbody text, tbl text, eid uuid)
returns void language sql security definer set search_path = public as $$
  insert into public.notifications (recipient_id, actor_id, type, title, body, entity_table, entity_id)
  select recipient, auth.uid(), ntype, ntitle, coalesce(nbody, ''), tbl, eid
  where recipient is not null;
$$;
revoke execute on function public.notify(uuid, text, text, text, text, uuid) from public, anon, authenticated;

create or replace function public.notify_admins(ntype text, ntitle text, nbody text, tbl text, eid uuid)
returns void language sql security definer set search_path = public as $$
  insert into public.notifications (recipient_id, actor_id, type, title, body, entity_table, entity_id)
  select p.id, auth.uid(), ntype, ntitle, coalesce(nbody, ''), tbl, eid from public.profiles p where p.role = 'admin';
$$;
revoke execute on function public.notify_admins(text, text, text, text, uuid) from public, anon, authenticated;

create or replace function public.on_activity_notify()
returns trigger language plpgsql security definer set search_path = public as $$
declare owner uuid; cname text;
begin
  if tg_table_name = 'follows' then
    select owner_id, name into owner, cname from companies where id = new.company_id;
    perform notify(owner, 'follow', 'New follower', 'Someone started following ' || cname, 'companies', new.company_id);
  elsif tg_table_name = 'investment_interests' then
    select owner_id, name into owner, cname from companies where id = new.company_id;
    perform notify(owner, 'investment_interest', 'New investment interest',
      new.full_name || ' wants to invest in ' || cname, 'investment_interests', new.id);
    perform notify_admins('investment_interest', 'Investment interest: ' || cname, new.full_name, 'investment_interests', new.id);
  elsif tg_table_name = 'job_applications' then
    select c.owner_id, j.title into owner, cname from jobs j join companies c on c.id = j.company_id where j.id = new.job_id;
    perform notify(owner, 'job_application', 'New application', new.full_name || ' applied for ' || cname, 'job_applications', new.id);
  elsif tg_table_name = 'event_bookings' then
    select created_by, title into owner, cname from events where id = new.event_id;
    perform notify(owner, 'event_booking', 'New booking', 'A slot was booked for ' || cname, 'event_bookings', new.id);
  elsif tg_table_name = 'pitches' then
    perform notify_admins('pitch', 'New startup pitch', new.startup_name, 'pitches', new.id);
  elsif tg_table_name = 'support_tickets' then
    perform notify_admins('support', 'Support: ' || new.subject, left(new.message, 140), 'support_tickets', new.id);
  elsif tg_table_name = 'post_comments' then
    select c.owner_id into owner from posts p join companies c on c.id = p.company_id where p.id = new.post_id;
    perform notify(owner, 'comment', 'New comment on your post', left(new.body, 140), 'posts', new.post_id);
  elsif tg_table_name = 'companies' then
    perform notify_admins('company_registration', 'Company awaiting approval', new.name, 'companies', new.id);
  elsif tg_table_name = 'connections' then
    if tg_op = 'INSERT' then
      perform notify(new.addressee_id, 'connection_request', 'New connection request', '', 'connections', new.id);
    elsif new.status = 'accepted' and old.status <> 'accepted' then
      perform notify(new.requester_id, 'connection_accepted', 'Connection accepted', '', 'connections', new.id);
    end if;
  elsif tg_table_name = 'messages' then
    select case when c.requester_id = new.sender_id then c.addressee_id else c.requester_id end
      into owner from connections c where c.id = new.connection_id;
    perform notify(owner, 'message', 'New message', left(new.body, 140), 'connections', new.connection_id);
  end if;
  return new;
end $$;

create trigger n_follows after insert on public.follows for each row execute function public.on_activity_notify();
create trigger n_interest after insert on public.investment_interests for each row execute function public.on_activity_notify();
create trigger n_apps after insert on public.job_applications for each row execute function public.on_activity_notify();
create trigger n_bookings after insert on public.event_bookings for each row execute function public.on_activity_notify();
create trigger n_pitches after insert on public.pitches for each row execute function public.on_activity_notify();
create trigger n_support after insert on public.support_tickets for each row execute function public.on_activity_notify();
create trigger n_comments after insert on public.post_comments for each row execute function public.on_activity_notify();
create trigger n_companies after insert on public.companies for each row execute function public.on_activity_notify();
create trigger n_connections after insert or update on public.connections for each row execute function public.on_activity_notify();
create trigger n_messages after insert on public.messages for each row execute function public.on_activity_notify();

-- ---------------------------------------------------------------------------
-- STORAGE: validated buckets
--   public-media : logos, ad images, event covers (images only, 5 MB)
--   private-docs : resumes, pitch decks (PDF only, 10 MB, never public)
-- Files must live under a folder named after the uploader's user id.
-- ---------------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('public-media', 'public-media', true, 5242880, array['image/jpeg','image/png','image/webp']),
       ('private-docs', 'private-docs', false, 10485760, array['application/pdf'])
on conflict (id) do nothing;

create policy "upload media into own folder" on storage.objects
  for insert to authenticated
  with check (bucket_id = 'public-media' and (storage.foldername(name))[1] = auth.uid()::text);
create policy "delete own media" on storage.objects
  for delete to authenticated
  using (bucket_id = 'public-media' and (storage.foldername(name))[1] = auth.uid()::text);

create policy "upload docs into own folder" on storage.objects
  for insert to authenticated
  with check (bucket_id = 'private-docs' and (storage.foldername(name))[1] = auth.uid()::text);
create policy "private docs: owner, hiring company, admins" on storage.objects
  for select to authenticated
  using (bucket_id = 'private-docs' and (
    (storage.foldername(name))[1] = auth.uid()::text
    or exists (select 1 from public.job_applications a join public.jobs j on j.id = a.job_id
               join public.companies c on c.id = j.company_id
               where a.resume_path = storage.objects.name and c.owner_id = auth.uid())
    or public.is_admin()));
