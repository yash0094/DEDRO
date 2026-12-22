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
