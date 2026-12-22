-- =============================================================================
-- Migration 0019: founder_operations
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
  if not exists (select 1 from public.schema_migrations where version = '0018') then
    raise exception 'Run the earlier migrations first: this database is not at 0018 yet.';
  end if;
  if exists (select 1 from public.schema_migrations where version = '0019') then
    raise exception 'Migration 0019 was already applied. Nothing was changed.';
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
  created_by uuid default auth.uid() references public.profiles(id) on delete set null,
  name text not null check (char_length(name) between 1 and 80),
  note text not null default '' check (char_length(note) <= 300),
  created_at timestamptz not null default now()
);
create unique index departments_name on public.departments (company_id, lower(name));

create table public.employees (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  created_by uuid default auth.uid() references public.profiles(id) on delete set null,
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
  created_by uuid default auth.uid() references public.profiles(id) on delete set null,
  employee_id uuid not null references public.employees(id) on delete cascade,
  kind text not null default 'note' check (kind in ('note', 'praise', 'warning', 'other')),
  body text not null check (char_length(body) between 1 and 1000),
  created_at timestamptz not null default now()
);
create index on public.employee_notes (employee_id);

create table public.employee_checks (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  created_by uuid default auth.uid() references public.profiles(id) on delete set null,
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
  created_by uuid default auth.uid() references public.profiles(id) on delete set null,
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
  created_by uuid default auth.uid() references public.profiles(id) on delete set null,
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
  created_by uuid default auth.uid() references public.profiles(id) on delete set null,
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
  created_by uuid default auth.uid() references public.profiles(id) on delete set null,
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
    new.decided_by := null; new.decided_at := null; new.decision_note := '';
    if new.user_id is not null then
      new.employee_id := (select id from public.employees where company_id = new.company_id and user_id = new.user_id);
    end if;
  end if;
  return new;
end $$;
create trigger leave_guard before insert on public.leave_requests for each row execute function public.guard_leave();

-- Who may see a leave request: the person who asked, and HR. Who may ask: any team member for themselves, or HR on someone's behalf.
alter table public.leave_requests enable row level security;
create policy "reads leave" on public.leave_requests for select to authenticated
  using (user_id = auth.uid() or public.company_can(company_id, 'hr', 'r'));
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
  if (r.user_id = auth.uid() or public.is_my_employee(r.employee_id)) and not exists (select 1 from public.companies c where c.id = r.company_id and c.owner_id = auth.uid()) then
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
  created_by uuid default auth.uid() references public.profiles(id) on delete set null,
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
  created_by uuid default auth.uid() references public.profiles(id) on delete set null,
  period text not null check (period ~ '^[0-9]{4}-(0[1-9]|1[0-2])$'),
  status text not null default 'draft' check (status in ('draft', 'approved', 'closed')),
  approved_by uuid references public.profiles(id) on delete set null,
  approved_at timestamptz,
  amounts_changed_by uuid references public.profiles(id) on delete set null,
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
  created_by uuid default auth.uid() references public.profiles(id) on delete set null,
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
  -- (the company itself is being deleted: everything of it goes, locked or not)
  if tg_op = 'DELETE' and not exists (select 1 from public.companies where id = old.company_id) then return old; end if;
  select status into st from public.payroll_runs where id = coalesce(old.run_id, new.run_id);
  if st is not null and st <> 'draft' then raise exception 'This payroll is locked'; end if;
  if tg_op = 'UPDATE' and (new.run_id <> old.run_id or new.employee_id <> old.employee_id or new.employee_name <> old.employee_name or new.company_id <> old.company_id) then
    raise exception 'Only the amounts and the note can change';
  end if;
  if tg_op = 'DELETE' then return old; end if;
  if (new.gross_rupees, new.deductions_rupees) is distinct from (old.gross_rupees, old.deductions_rupees) and auth.uid() is not null then
    update public.payroll_runs set amounts_changed_by = auth.uid() where id = old.run_id;
  end if;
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
  where e.company_id = p_company and (e.joined_on is null or e.joined_on <= month_end)
    and ((e.status in ('active', 'on_leave') and (e.exit_on is null or e.exit_on >= (p_period || '-01')::date))
      or (e.status = 'exited' and e.exit_on >= (p_period || '-01')::date))
    and exists (select 1 from public.compensation x where x.employee_id = e.id and x.effective_from <= month_end);
  if n = 0 then return 'Add salary records for your people first'; end if;
  insert into public.payroll_runs (company_id, created_by, period) values (p_company, auth.uid(), p_period) returning id into rid;
  insert into public.payslips (company_id, created_by, run_id, employee_id, employee_name, gross_rupees, deductions_rupees, note)
  select e.company_id, auth.uid(), rid, e.id, e.full_name, c.monthly_rupees + c.allowances_rupees, c.deductions_rupees,
    case when e.exit_on <= month_end then 'Left on ' || to_char(e.exit_on, 'DD Mon') || ': check the amount' else '' end
  from public.employees e
  join lateral (select * from public.compensation x where x.employee_id = e.id and x.effective_from <= month_end order by x.effective_from desc limit 1) c on true
  where e.company_id = p_company and (e.joined_on is null or e.joined_on <= month_end)
    and ((e.status in ('active', 'on_leave') and (e.exit_on is null or e.exit_on >= (p_period || '-01')::date))
      or (e.status = 'exited' and e.exit_on >= (p_period || '-01')::date));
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
  if auth.uid() in (r.created_by, r.amounts_changed_by) and not exists (select 1 from public.companies c where c.id = r.company_id and c.owner_id = auth.uid()) then
    return 'A different admin must approve a payroll you prepared or changed';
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
  created_by uuid default auth.uid() references public.profiles(id) on delete set null,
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
  created_by uuid default auth.uid() references public.profiles(id) on delete set null,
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
  new.spawned := old.spawned;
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
  created_by uuid default auth.uid() references public.profiles(id) on delete set null,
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
  created_by uuid default auth.uid() references public.profiles(id) on delete set null,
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
  using ((created_by = auth.uid() and public.is_company_member(company_id)) or public.is_company_admin(company_id));
create policy "asks for approval" on public.approval_requests for insert to authenticated
  with check (created_by = auth.uid() and not public.is_guest() and status = 'pending' and ref_table is null and ref_id is null
    and decided_by is null and decided_at is null and decision_note = '' and public.is_company_member(company_id));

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
  created_by uuid default auth.uid() references public.profiles(id) on delete set null,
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
  created_by uuid default auth.uid() references public.profiles(id) on delete set null,
  title text not null check (char_length(title) between 1 and 120),
  body text not null default '' check (char_length(body) <= 2000),
  pinned boolean not null default false,
  created_at timestamptz not null default now()
);
create table public.meetings (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  created_by uuid default auth.uid() references public.profiles(id) on delete set null,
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
  created_by uuid default auth.uid() references public.profiles(id) on delete set null,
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
  created_by uuid default auth.uid() references public.profiles(id) on delete set null,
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
  created_by uuid default auth.uid() references public.profiles(id) on delete set null,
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
  created_by uuid default auth.uid() references public.profiles(id) on delete set null,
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
  created_by uuid default auth.uid() references public.profiles(id) on delete set null,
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
  created_by uuid default auth.uid() references public.profiles(id) on delete set null,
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
  created_by uuid default auth.uid() references public.profiles(id) on delete set null,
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
  created_by uuid default auth.uid() references public.profiles(id) on delete set null,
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
  created_by uuid default auth.uid() references public.profiles(id) on delete set null,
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
  created_by uuid default auth.uid() references public.profiles(id) on delete set null,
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
  created_by uuid default auth.uid() references public.profiles(id) on delete set null,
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
  created_by uuid default auth.uid() references public.profiles(id) on delete set null,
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
      if old.status <> 'draft' and (new.amount_rupees <> old.amount_rupees or new.title <> old.title or new.vendor_id is distinct from old.vendor_id) then
        raise exception 'The amount, title and vendor are locked once approval is asked';
      end if;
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
  created_by uuid default auth.uid() references public.profiles(id) on delete set null,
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
  created_by uuid default auth.uid() references public.profiles(id) on delete set null,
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
  created_by uuid default auth.uid() references public.profiles(id) on delete set null,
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
  created_by uuid default auth.uid() references public.profiles(id) on delete set null,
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
  created_by uuid default auth.uid() references public.profiles(id) on delete set null,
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
  created_by uuid default auth.uid() references public.profiles(id) on delete set null,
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
  created_by uuid default auth.uid() references public.profiles(id) on delete set null,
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
  created_by uuid default auth.uid() references public.profiles(id) on delete set null,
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
  created_by uuid default auth.uid() references public.profiles(id) on delete set null,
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
  created_by uuid default auth.uid() references public.profiles(id) on delete set null,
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
  new.spawned := old.spawned;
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
  created_by uuid default auth.uid() references public.profiles(id) on delete set null,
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
  created_by uuid default auth.uid() references public.profiles(id) on delete set null,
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
select public._ops_table('employees',        'hr,payroll',  'hr', true,  1000, array['department_id', 'departments', 'manager_id', 'employees']);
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
  using ((created_by = auth.uid() and public.is_company_member(company_id)) or public.company_can(company_id, 'projects', 'rw'));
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

-- ===========================================================================================================================
-- Own record, and a name list for giving people work
-- ===========================================================================================================================
create policy "reads own record" on public.employees for select to authenticated using (user_id = auth.uid());

-- People who plan work need names and job titles only, never phone numbers, notes or leave.
create function public.team_directory(p_company uuid) returns table (id uuid, full_name text, job_title text, department_id uuid, user_id uuid)
language sql stable security definer set search_path = public as $$
  select e.id, e.full_name, e.job_title, e.department_id, e.user_id from public.employees e
  where e.company_id = p_company and e.status <> 'exited'
    and (public.company_can(p_company, 'projects', 'r') or public.company_can(p_company, 'ops', 'r'))
  order by e.full_name;
$$;
revoke all on function public.team_directory(uuid) from public, anon;
grant execute on function public.team_directory(uuid) to authenticated;

-- ===========================================================================================================================
-- HR and salary powers count only when an owner, director or admin gave the role.
-- (Inviting people and changing roles works exactly as before; this only decides who may open the new private records.)
-- ===========================================================================================================================
alter table public.company_members add column people_access boolean not null default false;

create function public.guard_people_access() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'INSERT' or new.role is distinct from old.role or new.areas is distinct from old.areas
     or (old.status in ('requested', 'removed') and new.status is distinct from old.status) then
    new.people_access := new.status <> 'requested' and (public.is_trusted() or public.is_company_admin(new.company_id));
  else
    new.people_access := old.people_access;
  end if;
  return new;
end $$;
revoke all on function public.guard_people_access() from public, anon, authenticated;
create trigger company_members_people before insert or update on public.company_members for each row execute function public.guard_people_access();

create or replace function public.company_can(p uuid, p_area text, p_lvl text default 'r') returns boolean
language sql stable security definer set search_path = public as $$
  select auth.uid() is not null and (
    exists (select 1 from public.companies c where c.id = p and c.owner_id = auth.uid())
    or exists (select 1 from public.company_members m where m.company_id = p and m.user_id = auth.uid() and m.status = 'active'
               and public.role_allows(m.role, m.areas, p_area, p_lvl)
               and (p_area not in ('hr', 'payroll') or m.people_access or m.role in ('owner', 'director', 'admin'))));
$$;

-- ===========================================================================================================================
-- "Download my data": for the new company records, someone who is not an owner, director or admin of that company gets only
-- the fact that they entered a record, never its contents (salaries, reviews and notes are other people's).
-- Everything that was in the download before is unchanged.
-- ===========================================================================================================================
create or replace function public.export_my_data() returns jsonb
language plpgsql stable security definer set search_path = public, auth as $$
declare me uuid := auth.uid(); r record; part jsonb; out jsonb;
  company_records constant text[] := array['departments','employees','employee_notes','employee_checks','attendance','reviews','trainings','leave_requests',
    'compensation','payroll_runs','payslips','task_deps','purchase_orders','automations','meetings','meeting_actions','support_cases','case_notes',
    'inventory_items','stock_moves','assets','asset_logs','accounts','reconciliations','budgets','vendors','bills','strategy_docs','objectives','key_results',
    'risks','governance_records','equity_events','marketing_campaigns','products','product_feedback','compliance_items','expansion_items','crm_activities','announcements'];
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
    else
      execute format('select coalesce(jsonb_agg(to_jsonb(t)), ''[]''::jsonb) from (select * from public.%I where %I = $1 limit 2000) t', r.rel, r.col) into part using me;
    end if;
    if part <> '[]'::jsonb then out := out || jsonb_build_object(r.rel || '.' || r.col, part); end if;
  end loop;
  return out;
end $$;
revoke all on function public.export_my_data() from public, anon;
grant execute on function public.export_my_data() to authenticated;

-- ===========================================================================================================================
-- Written permissions (new tables are closed until opened) and the second sign-in step on every new table
-- ===========================================================================================================================
do $$ declare t text; p record; ops text; begin
  foreach t in array array['departments','employees','employee_notes','employee_checks','attendance','reviews','trainings','leave_requests','compensation',
    'payroll_runs','payslips','task_deps','task_comments','approval_requests','purchase_orders','automations','automation_log','announcements','meetings',
    'meeting_actions','support_cases','case_notes','inventory_items','stock_moves','assets','asset_logs','accounts','reconciliations','budgets','vendors',
    'bills','strategy_docs','objectives','key_results','risks','governance_records','equity_events','marketing_campaigns','products','product_feedback',
    'compliance_items','expansion_items','crm_activities','dashboard_prefs'] loop
    execute format('revoke all on public.%I from anon, authenticated', t);
    -- exactly the actions that have a row rule, and nothing more
    select string_agg(distinct v, ', ') into ops from (
      select case cmd when 'SELECT' then 'select' when 'INSERT' then 'insert' when 'UPDATE' then 'update' when 'DELETE' then 'delete' end as v
      from pg_policies where schemaname = 'public' and tablename = t and permissive = 'PERMISSIVE') x where v is not null;
    if ops is not null then execute format('grant %s on public.%I to authenticated', ops, t); end if;
    execute format('grant all on public.%I to service_role', t);
    execute format('create policy "second step" on public.%I as restrictive for all to authenticated using ((select public.second_step_ok())) with check ((select public.second_step_ok()))', t);
  end loop;
end $$;
-- a payslip: only the amounts and the note can ever be typed over
revoke update on public.payslips from authenticated;
grant update (gross_rupees, deductions_rupees, note) on public.payslips to authenticated;

-- An index for every new link between tables, so lists and deletes stay quick.
do $$ declare f record; begin
  for f in select cl.relname as rel, a.attname as col from pg_constraint c join pg_class cl on cl.oid = c.conrelid
             join pg_attribute a on a.attrelid = c.conrelid and a.attnum = c.conkey[1]
           where c.contype = 'f' and c.connamespace = 'public'::regnamespace
             and not exists (select 1 from pg_index i where i.indrelid = c.conrelid and i.indkey[0] = c.conkey[1]) loop
    execute format('create index if not exists %I on public.%I (%I)', left(f.rel || '_' || f.col || '_link', 63), f.rel, f.col);
  end loop;
end $$;

-- ---- keep these last two lines ----
notify pgrst, 'reload schema';
insert into public.schema_migrations (version, name) values ('0019', 'founder_operations');
