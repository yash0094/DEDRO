-- DEDRO: demo-money features (tickets, fundraising pledges, work pay), admin wallet tools,
-- guest write block, usage numbers. Run AFTER 20261211020000_demo_wallet.sql. Safe to run twice.
-- All money here is DEMO money, but every rule is the real-wallet rule (KYC, frozen check, locks, immutable ledger).

-- ============ 1. Ledger: new entry kinds + escrow "holds" ============
alter table public.wallet_entries drop constraint if exists wallet_entries_kind_check;
alter table public.wallet_entries add constraint wallet_entries_kind_check
  check (kind in ('load','send','receive','withdraw','hold','release','refund'));

-- A hold = money taken from the payer and kept safe until it is released to the payee or refunded to the payer.
create table if not exists public.wallet_holds (
  id           bigint generated always as identity primary key,
  kind         text not null check (kind in ('ticket','pledge','work')),
  ref_id       uuid not null,
  payer        uuid not null references public.profiles(id) on delete cascade,
  payee        uuid not null references public.profiles(id) on delete cascade,
  amount_paise bigint not null check (amount_paise > 0),
  status       text not null default 'held' check (status in ('held','released','refunded')),
  note         text not null default '' check (char_length(note) <= 80),
  created_at   timestamptz not null default now(),
  settled_at   timestamptz,
  check (payer <> payee)
);
create index if not exists wallet_holds_ref_idx on public.wallet_holds (kind, ref_id, status);
create index if not exists wallet_holds_payer_idx on public.wallet_holds (payer);
alter table public.wallet_holds enable row level security;
drop policy if exists "read own holds" on public.wallet_holds;
create policy "read own holds" on public.wallet_holds for select to authenticated
  using (payer = auth.uid() or payee = auth.uid() or public.is_admin());
-- No insert/update/delete policies: only the functions below can change holds.

-- Internal: take money from payer into a hold. Caller must already hold the advisory locks. Never callable from the app.
create or replace function public.wallet_hold_create(p_payer uuid, p_payee uuid, p_kind text, p_ref uuid, p_paise bigint, p_note text, out hold_id bigint, out code text)
language plpgsql security definer set search_path = public as $$
declare bal bigint;
begin
  hold_id := null;
  code := public.wallet_guard(p_payer); if code is not null then return; end if;
  if public.wallet_guard(p_payee) is not null then code := 'receiver_not_ready'; return; end if;
  select coalesce(sum(amount_paise),0) into bal from public.wallet_entries where user_id = p_payer;
  if bal < p_paise then code := 'not_enough'; return; end if;
  insert into public.wallet_holds (kind, ref_id, payer, payee, amount_paise, note) values (p_kind, p_ref, p_payer, p_payee, p_paise, left(p_note, 80)) returning id into hold_id;
  insert into public.wallet_entries (user_id, amount_paise, kind, note, other_user, is_demo) values (p_payer, -p_paise, 'hold', left(p_note, 80), p_payee, true);
  code := 'ok';
end $$;

-- Internal: settle one hold. p_to = 'release' (pay the payee) or 'refund' (give back to the payer). Safe to call twice.
create or replace function public.wallet_hold_settle(p_hold bigint, p_to text)
returns text language plpgsql security definer set search_path = public as $$
declare h record; their bigint;
begin
  select * into h from public.wallet_holds where id = p_hold for update;
  if h is null then return 'hold_not_found'; end if;
  if h.status <> 'held' then return 'already_settled'; end if;
  if p_to = 'release' then
    if public.wallet_guard(h.payee) is not null then return 'receiver_not_ready'; end if;
    select coalesce(sum(amount_paise),0) into their from public.wallet_entries where user_id = h.payee;
    if their + h.amount_paise > 10000000 then return 'receiver_full'; end if;
    insert into public.wallet_entries (user_id, amount_paise, kind, note, other_user, is_demo) values (h.payee, h.amount_paise, 'release', h.note, h.payer, true);
    update public.wallet_holds set status = 'released', settled_at = now() where id = h.id;
  elsif p_to = 'refund' then
    insert into public.wallet_entries (user_id, amount_paise, kind, note, other_user, is_demo) values (h.payer, h.amount_paise, 'refund', h.note, h.payee, true);
    update public.wallet_holds set status = 'refunded', settled_at = now() where id = h.id;
  else
    return 'bad_request';
  end if;
  return 'ok';
end $$;

-- Internal lock helper: two users, always in the same order, so two payments can never deadlock.
create or replace function public.wallet_lock_two(a uuid, b uuid) returns void language plpgsql as $$
begin
  perform pg_advisory_xact_lock(hashtext(least(a::text, b::text)));
  perform pg_advisory_xact_lock(hashtext(greatest(a::text, b::text)));
end $$;

revoke all on function public.wallet_hold_create(uuid,uuid,text,uuid,bigint,text), public.wallet_hold_settle(bigint,text), public.wallet_lock_two(uuid,uuid) from public, anon, authenticated;

-- ============ 2. Admin: look up a wallet, usage numbers ============
create or replace function public.wallet_admin_lookup(p_username text) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare pid uuid; r jsonb;
begin
  if not public.is_admin() then return jsonb_build_object('error','admin_only'); end if;
  select id into pid from public.profiles where username = lower(btrim(p_username));
  if pid is null then return jsonb_build_object('error','user_not_found'); end if;
  select jsonb_build_object(
    'user_id', pid,
    'full_name', (select full_name from profiles where id = pid),
    'username', lower(btrim(p_username)),
    'kyc', coalesce((select kyc_status from wallet_accounts where user_id = pid), 'none'),
    'kyc_name', (select kyc_name from wallet_accounts where user_id = pid),
    'frozen', coalesce((select status = 'frozen' from wallet_accounts where user_id = pid), false),
    'balance', coalesce((select sum(amount_paise) from wallet_entries where user_id = pid), 0),
    'entries', (select count(*) from wallet_entries where user_id = pid),
    'held_as_payer', coalesce((select sum(amount_paise) from wallet_holds where payer = pid and status = 'held'), 0)
  ) into r;
  return r;
end $$;

create or replace function public.admin_usage() returns jsonb
language plpgsql stable security definer set search_path = public, storage as $$
begin
  if not public.is_admin() then return jsonb_build_object('error','admin_only'); end if;
  return jsonb_build_object(
    'db_bytes', pg_database_size(current_database()),
    'storage_bytes', coalesce((select sum((metadata ->> 'size')::bigint) from storage.objects), 0),
    'users', (select count(*) from public.profiles)
  );
end $$;
revoke all on function public.wallet_admin_lookup(text), public.admin_usage() from public, anon;
grant execute on function public.wallet_admin_lookup(text), public.admin_usage() to authenticated;

-- ============ 3. Events: paid tickets (demo money, held until the organiser collects after the event starts) ============
alter table public.events add column if not exists ticket_price_rupees int not null default 0 check (ticket_price_rupees between 0 and 10000);
alter table public.event_bookings add column if not exists hold_id bigint references public.wallet_holds(id) on delete set null;

-- Price cannot change once someone has booked.
create or replace function public.events_price_lock() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.ticket_price_rupees is distinct from old.ticket_price_rupees
     and exists (select 1 from public.event_bookings where event_id = old.id) then
    raise exception 'The ticket price cannot change after people have booked';
  end if;
  return new;
end $$;
drop trigger if exists events_price_lock on public.events;
create trigger events_price_lock before update on public.events for each row execute function public.events_price_lock();

-- Free events keep the simple direct booking. Paid events can ONLY be booked through event_book (so money is always taken).
drop policy if exists "book as yourself" on public.event_bookings;
create policy "book free events as yourself" on public.event_bookings for insert to authenticated
  with check (user_id = auth.uid() and public.wallet_real_user()
              and exists (select 1 from public.events e where e.id = event_id and e.ticket_price_rupees = 0));
drop policy if exists "cancel own booking" on public.event_bookings;
create policy "cancel own free booking" on public.event_bookings for delete to authenticated
  using (user_id = auth.uid() and hold_id is null);

create or replace function public.event_book(p_event uuid) returns text
language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid(); e record; hid bigint; code text; booked int;
begin
  if not public.wallet_real_user() then return 'sign_in_required'; end if;
  select * into e from public.events where id = p_event for update;
  if e is null then return 'event_not_found'; end if;
  if e.starts_at <= now() then return 'event_started'; end if;
  if e.created_by = me then return 'own_event'; end if;
  if exists (select 1 from public.event_bookings where event_id = p_event and user_id = me) then return 'already_booked'; end if;
  select count(*) into booked from public.event_bookings where event_id = p_event;
  if e.capacity is not null and booked >= e.capacity then return 'event_full'; end if;
  if e.ticket_price_rupees = 0 then
    insert into public.event_bookings (event_id, user_id) values (p_event, me);
    return 'ok';
  end if;
  perform public.wallet_lock_two(me, e.created_by);
  select h.hold_id, h.code into hid, code from public.wallet_hold_create(me, e.created_by, 'ticket', p_event, e.ticket_price_rupees * 100::bigint, 'Ticket: ' || left(e.title, 60)) h;
  if code <> 'ok' then return code; end if;
  insert into public.event_bookings (event_id, user_id, hold_id) values (p_event, me, hid);
  return 'ok';
end $$;

create or replace function public.event_cancel_booking(p_event uuid) returns text
language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid(); b record; e record; res text;
begin
  if not public.wallet_real_user() then return 'sign_in_required'; end if;
  select * into e from public.events where id = p_event;
  select * into b from public.event_bookings where event_id = p_event and user_id = me;
  if b is null then return 'not_booked'; end if;
  if b.hold_id is not null then
    if e is not null and e.starts_at <= now() then return 'too_late'; end if;
    perform public.wallet_lock_two(me, e.created_by);
    res := public.wallet_hold_settle(b.hold_id, 'refund');
    if res not in ('ok','already_settled') then return res; end if;
  end if;
  delete from public.event_bookings where id = b.id;
  return 'ok';
end $$;

-- After the event starts the organiser (or an admin) collects the ticket money.
create or replace function public.event_collect(p_event uuid) returns text
language plpgsql security definer set search_path = public as $$
declare e record; h record; res text; n int := 0; stuck int := 0;
begin
  select * into e from public.events where id = p_event;
  if e is null then return 'event_not_found'; end if;
  if not (e.created_by = auth.uid() or public.is_admin()) then return 'not_allowed'; end if;
  if e.starts_at > now() then return 'event_not_started'; end if;
  for h in select id, payer from public.wallet_holds where kind = 'ticket' and ref_id = p_event and status = 'held' order by id loop
    perform public.wallet_lock_two(h.payer, e.created_by);
    res := public.wallet_hold_settle(h.id, 'release');
    if res = 'ok' then n := n + 1; else stuck := stuck + 1; end if;
  end loop;
  if stuck > 0 then return 'partly_collected'; end if;
  return case when n = 0 then 'nothing_to_collect' else 'ok' end;
end $$;

-- ============ 4. Fundraising pledges (demo money; all-or-nothing) ============
create table if not exists public.campaigns (
  id             uuid primary key default gen_random_uuid(),
  created_by     uuid not null references public.profiles(id) on delete cascade default auth.uid(),
  company_id     uuid references public.companies(id) on delete set null,
  title          text not null check (char_length(btrim(title)) between 3 and 80),
  description    text not null default '' check (char_length(description) <= 1000),
  target_rupees  int not null check (target_rupees between 1000 and 50000),
  ends_at        timestamptz not null,
  status         text not null default 'open' check (status in ('open','funded','refunded')),
  created_at     timestamptz not null default now(),
  settled_at     timestamptz
);
create index if not exists campaigns_status_idx on public.campaigns (status, ends_at);
create table if not exists public.campaign_pledges (
  campaign_id  uuid not null references public.campaigns(id) on delete cascade,
  user_id      uuid not null references public.profiles(id) on delete cascade,
  hold_id      bigint not null references public.wallet_holds(id) on delete cascade,
  rupees       int not null check (rupees between 100 and 10000),
  created_at   timestamptz not null default now(),
  primary key (campaign_id, user_id)
);
alter table public.campaigns enable row level security;
alter table public.campaign_pledges enable row level security;
drop policy if exists "read campaigns" on public.campaigns;
create policy "read campaigns" on public.campaigns for select to authenticated using (true);
drop policy if exists "read own pledges" on public.campaigns;
drop policy if exists "read own pledges" on public.campaign_pledges;
create policy "read own pledges" on public.campaign_pledges for select to authenticated
  using (user_id = auth.uid() or public.is_admin() or exists (select 1 from public.campaigns c where c.id = campaign_id and c.created_by = auth.uid()));
-- No direct writes: campaigns are made and settled only through the functions.

create or replace function public.campaign_create(p_title text, p_description text, p_target int, p_days int, p_company uuid default null) returns text
language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid(); g text; active int;
begin
  if not public.wallet_real_user() then return 'sign_in_required'; end if;
  g := public.wallet_guard(me); if g is not null then return g; end if;
  if p_target is null or p_target < 1000 or p_target > 50000 then return 'bad_amount'; end if;
  if p_days is null or p_days < 1 or p_days > 60 then return 'bad_days'; end if;
  if char_length(btrim(coalesce(p_title,''))) < 3 then return 'bad_title'; end if;
  if p_company is not null and not public.is_company_owner(p_company) then return 'not_your_company'; end if;
  select count(*) into active from public.campaigns where created_by = me and status = 'open';
  if active >= 3 then return 'too_many_campaigns'; end if;
  insert into public.campaigns (created_by, company_id, title, description, target_rupees, ends_at)
  values (me, p_company, btrim(p_title), left(coalesce(p_description,''), 1000), p_target, now() + make_interval(days => p_days));
  return 'ok';
end $$;

create or replace function public.campaign_pledge(p_campaign uuid, p_rupees int) returns text
language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid(); c record; hid bigint; code text;
begin
  if not public.wallet_real_user() then return 'sign_in_required'; end if;
  if p_rupees is null or p_rupees < 100 or p_rupees > 10000 then return 'bad_amount'; end if;
  select * into c from public.campaigns where id = p_campaign for update;
  if c is null then return 'campaign_not_found'; end if;
  if c.status <> 'open' or c.ends_at <= now() then return 'campaign_closed'; end if;
  if c.created_by = me then return 'own_campaign'; end if;
  if exists (select 1 from public.campaign_pledges where campaign_id = p_campaign and user_id = me) then return 'already_pledged'; end if;
  perform public.wallet_lock_two(me, c.created_by);
  select h.hold_id, h.code into hid, code from public.wallet_hold_create(me, c.created_by, 'pledge', p_campaign, p_rupees * 100::bigint, 'Pledge: ' || left(c.title, 60)) h;
  if code <> 'ok' then return code; end if;
  insert into public.campaign_pledges (campaign_id, user_id, hold_id, rupees) values (p_campaign, me, hid, p_rupees);
  return 'ok';
end $$;

-- A backer can take the pledge back any time while the campaign is still open.
create or replace function public.campaign_unpledge(p_campaign uuid) returns text
language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid(); c record; p record; res text;
begin
  if not public.wallet_real_user() then return 'sign_in_required'; end if;
  select * into c from public.campaigns where id = p_campaign for update;
  if c is null then return 'campaign_not_found'; end if;
  if c.status <> 'open' then return 'campaign_closed'; end if;
  -- Once payout has started (even partly) pledges are final, so the owner is never paid less than the target.
  if exists (select 1 from public.campaign_pledges cp join public.wallet_holds w on w.id = cp.hold_id where cp.campaign_id = p_campaign and w.status = 'released') then return 'campaign_closed'; end if;
  select * into p from public.campaign_pledges where campaign_id = p_campaign and user_id = me;
  if p is null then return 'not_pledged'; end if;
  perform public.wallet_lock_two(me, c.created_by);
  res := public.wallet_hold_settle(p.hold_id, 'refund');
  if res not in ('ok','already_settled') then return res; end if;
  delete from public.campaign_pledges where campaign_id = p_campaign and user_id = me;
  return 'ok';
end $$;

-- Anyone can ask for settlement after the end date. Target reached -> owner is paid. Not reached -> everyone is refunded.
create or replace function public.campaign_settle(p_campaign uuid) returns text
language plpgsql security definer set search_path = public as $$
declare c record; p record; total bigint; res text; failed int := 0;
begin
  if auth.uid() is null then return 'sign_in_required'; end if;
  select * into c from public.campaigns where id = p_campaign for update;
  if c is null then return 'campaign_not_found'; end if;
  if c.status <> 'open' then return 'already_settled'; end if;
  if c.ends_at > now() then return 'not_ended'; end if;
  select coalesce(sum(w.amount_paise),0) into total
    from public.campaign_pledges cp join public.wallet_holds w on w.id = cp.hold_id where cp.campaign_id = p_campaign and w.status in ('held','released');
  if total >= c.target_rupees * 100::bigint then
    for p in select cp.user_id, cp.hold_id from public.campaign_pledges cp where cp.campaign_id = p_campaign order by cp.created_at loop
      perform public.wallet_lock_two(p.user_id, c.created_by);
      res := public.wallet_hold_settle(p.hold_id, 'release');
      if res not in ('ok','already_settled') then failed := failed + 1; end if;
    end loop;
    if failed > 0 then return 'owner_cannot_receive_yet'; end if;   -- stays open; backers can still take pledges back
    update public.campaigns set status = 'funded', settled_at = now() where id = p_campaign;
    return 'funded';
  else
    for p in select cp.user_id, cp.hold_id from public.campaign_pledges cp where cp.campaign_id = p_campaign order by cp.created_at loop
      perform public.wallet_lock_two(p.user_id, c.created_by);
      perform public.wallet_hold_settle(p.hold_id, 'refund');
    end loop;
    update public.campaigns set status = 'refunded', settled_at = now() where id = p_campaign;
    return 'refunded';
  end if;
end $$;

create or replace function public.campaign_progress(p_campaign uuid) returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'raised_paise', coalesce((select sum(w.amount_paise) from campaign_pledges cp join wallet_holds w on w.id = cp.hold_id where cp.campaign_id = p_campaign and w.status in ('held','released')), 0),
    'backers', (select count(*) from campaign_pledges where campaign_id = p_campaign),
    'mine', coalesce((select rupees from campaign_pledges where campaign_id = p_campaign and user_id = auth.uid()), 0)
  );
$$;

-- ============ 5. Work & Earn: pay a hired person (held until released; auto-claimable after 14 days) ============
create table if not exists public.work_payments (
  application_id uuid primary key references public.job_applications(id) on delete cascade,
  hold_id        bigint not null references public.wallet_holds(id) on delete cascade,
  payer          uuid not null references public.profiles(id) on delete cascade,
  worker         uuid not null references public.profiles(id) on delete cascade,
  rupees         int not null check (rupees between 100 and 10000),
  created_at     timestamptz not null default now()
);
alter table public.work_payments enable row level security;
drop policy if exists "read own work payments" on public.work_payments;
create policy "read own work payments" on public.work_payments for select to authenticated
  using (payer = auth.uid() or worker = auth.uid() or public.is_admin());

create or replace function public.work_fund(p_application uuid, p_rupees int) returns text
language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid(); a record; j record; hid bigint; code text;
begin
  if not public.wallet_real_user() then return 'sign_in_required'; end if;
  if p_rupees is null or p_rupees < 100 or p_rupees > 10000 then return 'bad_amount'; end if;
  select * into a from public.job_applications where id = p_application;
  if a is null then return 'application_not_found'; end if;
  select * into j from public.jobs where id = a.job_id;
  if not public.is_company_owner(j.company_id) then return 'not_allowed'; end if;
  if a.status <> 'hired' then return 'not_hired'; end if;
  if a.applicant_id = me then return 'not_yourself'; end if;
  if exists (select 1 from public.work_payments where application_id = p_application) then return 'already_funded'; end if;
  perform public.wallet_lock_two(me, a.applicant_id);
  select h.hold_id, h.code into hid, code from public.wallet_hold_create(me, a.applicant_id, 'work', p_application, p_rupees * 100::bigint, 'Work: ' || left(j.title, 60)) h;
  if code <> 'ok' then return code; end if;
  insert into public.work_payments (application_id, hold_id, payer, worker, rupees) values (p_application, hid, me, a.applicant_id, p_rupees);
  return 'ok';
end $$;

-- Payer releases when the work is done. The worker may also claim it 14 days after funding.
create or replace function public.work_release(p_application uuid) returns text
language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid(); w record; res text;
begin
  if not public.wallet_real_user() then return 'sign_in_required'; end if;
  select * into w from public.work_payments where application_id = p_application;
  if w is null then return 'not_funded'; end if;
  if not (w.payer = me or public.is_admin() or (w.worker = me and w.created_at <= now() - interval '14 days')) then
    return case when w.worker = me then 'too_early_to_claim' else 'not_allowed' end;
  end if;
  perform public.wallet_lock_two(w.payer, w.worker);
  res := public.wallet_hold_settle(w.hold_id, 'release');
  return case when res = 'already_settled' then 'ok' else res end;
end $$;

-- The worker can hand the money back (for example if the work will not happen).
create or replace function public.work_return(p_application uuid) returns text
language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid(); w record; res text;
begin
  if not public.wallet_real_user() then return 'sign_in_required'; end if;
  select * into w from public.work_payments where application_id = p_application;
  if w is null then return 'not_funded'; end if;
  if w.worker <> me then return 'not_allowed'; end if;
  perform public.wallet_lock_two(w.payer, w.worker);
  res := public.wallet_hold_settle(w.hold_id, 'refund');
  return case when res = 'already_settled' then 'ok' else res end;
end $$;

create or replace function public.work_payment_status(p_application uuid) returns jsonb
language sql stable security definer set search_path = public as $$
  select coalesce((select jsonb_build_object('rupees', wp.rupees, 'state', h.status, 'payer', wp.payer = auth.uid(), 'worker', wp.worker = auth.uid(), 'since', wp.created_at)
    from work_payments wp join wallet_holds h on h.id = wp.hold_id
    where wp.application_id = p_application and (wp.payer = auth.uid() or wp.worker = auth.uid())), '{}'::jsonb);
$$;

-- ============ 6. Guests (anonymous sign-ins) can browse but never write ============
-- A "restrictive" policy must pass IN ADDITION to the normal ones, so it cannot be bypassed by a looser policy.
do $$
declare t text;
begin
  foreach t in array array['companies','company_founders','posts','post_likes','post_comments','follows','investment_interests','investments',
                           'jobs','job_applications','events','pitches','connections','messages','investment_valuations']
  loop
    if to_regclass('public.' || t) is not null then
      execute format('drop policy if exists "guests cannot write" on public.%I', t);
      execute format('create policy "guests cannot write" on public.%I as restrictive for insert to authenticated with check (public.wallet_real_user())', t);
      execute format('drop policy if exists "guests cannot change" on public.%I', t);
      execute format('create policy "guests cannot change" on public.%I as restrictive for update to authenticated using (public.wallet_real_user())', t);
    end if;
  end loop;
end $$;

-- ============ 7. Permissions ============
revoke all on function public.event_book(uuid), public.event_cancel_booking(uuid), public.event_collect(uuid),
  public.campaign_create(text,text,int,int,uuid), public.campaign_pledge(uuid,int), public.campaign_unpledge(uuid), public.campaign_settle(uuid), public.campaign_progress(uuid),
  public.work_fund(uuid,int), public.work_release(uuid), public.work_return(uuid), public.work_payment_status(uuid) from public, anon;
grant execute on function public.event_book(uuid), public.event_cancel_booking(uuid), public.event_collect(uuid),
  public.campaign_create(text,text,int,int,uuid), public.campaign_pledge(uuid,int), public.campaign_unpledge(uuid), public.campaign_settle(uuid), public.campaign_progress(uuid),
  public.work_fund(uuid,int), public.work_release(uuid), public.work_return(uuid), public.work_payment_status(uuid) to authenticated;
