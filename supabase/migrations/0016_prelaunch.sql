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
