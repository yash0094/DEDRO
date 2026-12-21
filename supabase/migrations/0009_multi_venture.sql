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
