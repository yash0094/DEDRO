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
