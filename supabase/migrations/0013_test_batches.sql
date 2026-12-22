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
