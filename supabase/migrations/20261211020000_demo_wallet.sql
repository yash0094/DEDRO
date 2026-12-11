-- WALLET (demo money). Built with the SAME rules the real wallet will have (see Project doc "dedro-wallet-rbi-notes").
-- The only difference today: money is fake. Every entry has is_demo = true. When a wallet partner is signed, only the
-- source of money changes (partner/Razorpay credit instead of wallet_load); the rules, limits and ledger stay.
-- Rules (RBI-style, to be confirmed by a lawyer): KYC before use; hold up to Rs 1,00,000; load up to Rs 50,000 / month;
-- send to a registered beneficiary up to Rs 1,00,000 / month; send to anyone else up to Rs 10,000 / month;
-- money can go back to the holder's own bank any time; frozen wallets cannot move money; ledger can never be edited.

create table if not exists public.wallet_accounts (
  user_id    uuid primary key references public.profiles(id) on delete cascade,
  status     text not null default 'active' check (status in ('active','frozen')),
  kyc_status text not null default 'none' check (kyc_status in ('none','verified')),
  kyc_name   text,
  kyc_at     timestamptz,
  created_at timestamptz not null default now()
);
alter table public.wallet_accounts enable row level security;
drop policy if exists "read own wallet account" on public.wallet_accounts;
create policy "read own wallet account" on public.wallet_accounts for select to authenticated using (user_id = auth.uid() or public.is_admin());

create table if not exists public.wallet_beneficiaries (
  user_id        uuid not null references public.profiles(id) on delete cascade,
  beneficiary_id uuid not null references public.profiles(id) on delete cascade,
  created_at     timestamptz not null default now(),
  primary key (user_id, beneficiary_id),
  check (user_id <> beneficiary_id)
);
alter table public.wallet_beneficiaries enable row level security;
drop policy if exists "read own beneficiaries" on public.wallet_beneficiaries;
create policy "read own beneficiaries" on public.wallet_beneficiaries for select to authenticated using (user_id = auth.uid());

create table if not exists public.wallet_entries (
  id             bigint generated always as identity primary key,
  user_id        uuid not null references public.profiles(id) on delete cascade,
  amount_paise   bigint not null check (amount_paise <> 0),
  kind           text not null check (kind in ('load','send','receive','withdraw')),
  to_beneficiary boolean not null default false,
  note           text not null default '' check (char_length(note) <= 80),
  other_user     uuid references public.profiles(id) on delete set null,
  is_demo        boolean not null default true,
  created_at     timestamptz not null default now()
);
create index if not exists wallet_entries_user_idx on public.wallet_entries (user_id, created_at desc);
alter table public.wallet_entries enable row level security;
drop policy if exists "read own wallet entries" on public.wallet_entries;
create policy "read own wallet entries" on public.wallet_entries for select to authenticated using (user_id = auth.uid() or public.is_admin());
-- no insert/update/delete policies: only the functions below write. Entries can never be edited.
create or replace function public.wallet_entries_no_edit() returns trigger language plpgsql as $$
begin raise exception 'Wallet entries cannot be changed'; end $$;
drop trigger if exists wallet_entries_immutable on public.wallet_entries;
create trigger wallet_entries_immutable before update on public.wallet_entries for each row execute function public.wallet_entries_no_edit();

-- helpers ---------------------------------------------------------------------------------------------
create or replace function public.wallet_month_start() returns timestamptz language sql stable as $$
  select date_trunc('month', now() at time zone 'Asia/Kolkata') at time zone 'Asia/Kolkata'
$$;
create or replace function public.wallet_real_user() returns boolean language sql stable as $$
  select auth.uid() is not null and coalesce((auth.jwt() ->> 'is_anonymous')::boolean, false) = false
$$;

create or replace function public.wallet_balance() returns bigint language sql stable security definer set search_path = public as $$
  select coalesce(sum(amount_paise), 0)::bigint from public.wallet_entries where user_id = auth.uid();
$$;

-- what you have used this month (paise), for the limits shown in the app
create or replace function public.wallet_status() returns jsonb language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'balance', coalesce((select sum(amount_paise) from wallet_entries where user_id = auth.uid()), 0),
    'loaded',  coalesce((select sum(amount_paise) from wallet_entries where user_id = auth.uid() and kind = 'load' and created_at >= wallet_month_start()), 0),
    'sent_beneficiary', coalesce((select -sum(amount_paise) from wallet_entries where user_id = auth.uid() and kind = 'send' and to_beneficiary and created_at >= wallet_month_start()), 0),
    'sent_other', coalesce((select -sum(amount_paise) from wallet_entries where user_id = auth.uid() and kind = 'send' and not to_beneficiary and created_at >= wallet_month_start()), 0),
    'kyc', coalesce((select kyc_status from wallet_accounts where user_id = auth.uid()), 'none'),
    'frozen', coalesce((select status = 'frozen' from wallet_accounts where user_id = auth.uid()), false)
  );
$$;

-- KYC. Demo: the user confirms their full name. Real: the wallet partner verifies ID; we never store ID numbers.
create or replace function public.wallet_complete_kyc(p_full_name text) returns text language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid(); n text := btrim(coalesce(p_full_name, ''));
begin
  if not public.wallet_real_user() then return 'sign_in_required'; end if;
  if char_length(n) < 3 or char_length(n) > 80 then return 'bad_name'; end if;
  insert into public.wallet_accounts (user_id, kyc_status, kyc_name, kyc_at) values (me, 'verified', n, now())
  on conflict (user_id) do update set kyc_status = 'verified', kyc_name = excluded.kyc_name, kyc_at = now()
  where wallet_accounts.kyc_status <> 'verified';
  return 'ok';
end $$;

-- common guard: returns null when the wallet may move money, else an error code
create or replace function public.wallet_guard(uid uuid) returns text language plpgsql stable security definer set search_path = public as $$
declare a record;
begin
  select * into a from public.wallet_accounts where user_id = uid;
  if a is null or a.kyc_status <> 'verified' then return 'kyc_required'; end if;
  if a.status = 'frozen' then return 'frozen'; end if;
  return null;
end $$;

create or replace function public.wallet_add_beneficiary(p_username text) returns text language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid(); target uuid; g text;
begin
  if not public.wallet_real_user() then return 'sign_in_required'; end if;
  g := public.wallet_guard(me); if g is not null then return g; end if;
  select id into target from public.profiles where username = lower(btrim(p_username));
  if target is null then return 'user_not_found'; end if;
  if target = me then return 'not_yourself'; end if;
  if (select count(*) from public.wallet_beneficiaries where user_id = me) >= 20 then return 'too_many_beneficiaries'; end if;
  insert into public.wallet_beneficiaries (user_id, beneficiary_id) values (me, target) on conflict do nothing;
  return 'ok';
end $$;

create or replace function public.wallet_remove_beneficiary(p_username text) returns text language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid();
begin
  if not public.wallet_real_user() then return 'sign_in_required'; end if;
  delete from public.wallet_beneficiaries where user_id = me and beneficiary_id = (select id from public.profiles where username = lower(btrim(p_username)));
  return 'ok';
end $$;

-- LOAD. Demo: creates fake money. Real (later): called only by the verified payment webhook, never by the app.
create or replace function public.wallet_load(p_rupees int) returns text language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid(); bal bigint; loaded bigint; g text;
begin
  if not public.wallet_real_user() then return 'sign_in_required'; end if;
  g := public.wallet_guard(me); if g is not null then return g; end if;
  if p_rupees is null or p_rupees < 1 or p_rupees > 50000 then return 'bad_amount'; end if;
  perform pg_advisory_xact_lock(hashtext(me::text));
  select coalesce(sum(amount_paise),0) into bal from public.wallet_entries where user_id = me;
  select coalesce(sum(amount_paise),0) into loaded from public.wallet_entries where user_id = me and kind = 'load' and created_at >= public.wallet_month_start();
  if loaded + p_rupees * 100 > 5000000 then return 'monthly_load_limit'; end if;
  if bal + p_rupees * 100 > 10000000 then return 'balance_limit'; end if;
  insert into public.wallet_entries (user_id, amount_paise, kind, note, is_demo) values (me, p_rupees * 100, 'load', 'Demo money added', true);
  return 'ok';
end $$;

create or replace function public.wallet_send(p_username text, p_rupees int, p_note text default '') returns text language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid(); target uuid; bal bigint; sent bigint; their bigint; ben boolean; lim bigint; g text; n text := left(coalesce(btrim(p_note), ''), 80);
begin
  if not public.wallet_real_user() then return 'sign_in_required'; end if;
  if p_rupees is null or p_rupees < 1 or p_rupees > 100000 then return 'bad_amount'; end if;
  select id into target from public.profiles where username = lower(btrim(p_username));
  if target is null then return 'user_not_found'; end if;
  if target = me then return 'not_yourself'; end if;
  g := public.wallet_guard(me); if g is not null then return g; end if;
  if public.wallet_guard(target) is not null then return 'receiver_not_ready'; end if;
  perform pg_advisory_xact_lock(hashtext(least(me::text, target::text)));      -- fixed order: no deadlock
  perform pg_advisory_xact_lock(hashtext(greatest(me::text, target::text)));
  select exists (select 1 from public.wallet_beneficiaries where user_id = me and beneficiary_id = target) into ben;
  lim := case when ben then 10000000 else 1000000 end;                           -- Rs 1,00,000 vs Rs 10,000 a month
  select coalesce(sum(amount_paise),0) into bal from public.wallet_entries where user_id = me;
  if bal < p_rupees * 100 then return 'not_enough'; end if;
  select coalesce(-sum(amount_paise),0) into sent from public.wallet_entries
    where user_id = me and kind = 'send' and to_beneficiary = ben and created_at >= public.wallet_month_start();
  if sent + p_rupees * 100 > lim then return case when ben then 'monthly_send_limit_beneficiary' else 'monthly_send_limit_other' end; end if;
  select coalesce(sum(amount_paise),0) into their from public.wallet_entries where user_id = target;
  if their + p_rupees * 100 > 10000000 then return 'receiver_full'; end if;
  insert into public.wallet_entries (user_id, amount_paise, kind, to_beneficiary, note, other_user, is_demo) values (me, -p_rupees * 100, 'send', ben, n, target, true);
  insert into public.wallet_entries (user_id, amount_paise, kind, to_beneficiary, note, other_user, is_demo) values (target, p_rupees * 100, 'receive', ben, n, me, true);
  return 'ok';
end $$;

-- WITHDRAW to the holder's OWN bank, any time, any amount they hold. Demo: nothing is paid out. Real: partner pays the verified own account.
create or replace function public.wallet_withdraw(p_rupees int) returns text language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid(); bal bigint; g text;
begin
  if not public.wallet_real_user() then return 'sign_in_required'; end if;
  if p_rupees is null or p_rupees < 1 or p_rupees > 100000 then return 'bad_amount'; end if;
  g := public.wallet_guard(me); if g is not null then return g; end if;
  perform pg_advisory_xact_lock(hashtext(me::text));
  select coalesce(sum(amount_paise),0) into bal from public.wallet_entries where user_id = me;
  if bal < p_rupees * 100 then return 'not_enough'; end if;
  insert into public.wallet_entries (user_id, amount_paise, kind, note, is_demo) values (me, -p_rupees * 100, 'withdraw', 'Demo: sent to your own bank', true);
  return 'ok';
end $$;

-- Admin only: freeze or unfreeze a wallet (for fraud or a court order).
create or replace function public.wallet_set_frozen(p_user uuid, p_frozen boolean) returns text language plpgsql security definer set search_path = public as $$
begin
  if not public.is_admin() then return 'admin_only'; end if;
  insert into public.wallet_accounts (user_id, status) values (p_user, case when p_frozen then 'frozen' else 'active' end)
  on conflict (user_id) do update set status = excluded.status;
  return 'ok';
end $$;

revoke all on function public.wallet_balance(), public.wallet_status(), public.wallet_complete_kyc(text), public.wallet_guard(uuid),
  public.wallet_add_beneficiary(text), public.wallet_remove_beneficiary(text), public.wallet_load(int),
  public.wallet_send(text, int, text), public.wallet_withdraw(int), public.wallet_set_frozen(uuid, boolean) from public, anon;
revoke execute on function public.wallet_guard(uuid) from authenticated;
grant execute on function public.wallet_balance(), public.wallet_status(), public.wallet_complete_kyc(text),
  public.wallet_add_beneficiary(text), public.wallet_remove_beneficiary(text), public.wallet_load(int),
  public.wallet_send(text, int, text), public.wallet_withdraw(int), public.wallet_set_frozen(uuid, boolean) to authenticated;
