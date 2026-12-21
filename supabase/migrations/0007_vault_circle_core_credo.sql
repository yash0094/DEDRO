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
