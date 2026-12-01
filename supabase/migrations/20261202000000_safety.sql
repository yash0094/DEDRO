-- Safety basics required for a community app: terms acceptance, reports,
-- blocks, and in-app account deletion.

alter table public.profiles add column if not exists terms_accepted_at timestamptz;

-- ---------------------------------------------------------------------------
-- REPORTS: any signed-in user can report; only admins read everyone's reports.
-- ---------------------------------------------------------------------------
create table if not exists public.reports (
  id          uuid primary key default gen_random_uuid(),
  reporter_id uuid not null references public.profiles(id) on delete cascade default auth.uid(),
  target_type text not null check (target_type in ('post','company','user','idea','reply','message')),
  target_id   uuid not null,
  reason      text not null check (char_length(reason) between 3 and 500),
  status      text not null default 'open' check (status in ('open','reviewed','actioned','dismissed')),
  created_at  timestamptz not null default now(),
  unique (reporter_id, target_type, target_id)
);
create index if not exists reports_status_created_idx on public.reports (status, created_at desc);
alter table public.reports enable row level security;
create policy "users create own reports" on public.reports
  for insert to authenticated with check (reporter_id = auth.uid());
create policy "users read own reports, admins read all" on public.reports
  for select to authenticated using (reporter_id = auth.uid() or public.is_admin());
create policy "admins update reports" on public.reports
  for update to authenticated using (public.is_admin()) with check (public.is_admin());

-- Admins are told about every new report (writes through the server-only notify).
create or replace function public.on_report_created()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  perform public.notify_admins('report', 'New report', new.target_type || ' reported', 'report', new.id);
  return new;
end $$;
create trigger reports_notify after insert on public.reports
  for each row execute function public.on_report_created();

-- ---------------------------------------------------------------------------
-- BLOCKS: a blocked person's content is hidden from the blocker by the app.
-- ---------------------------------------------------------------------------
create table if not exists public.blocks (
  blocker_id uuid not null references public.profiles(id) on delete cascade default auth.uid(),
  blocked_id uuid not null references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (blocker_id, blocked_id),
  check (blocker_id <> blocked_id)
);
create index if not exists blocks_blocked_idx on public.blocks (blocked_id);
alter table public.blocks enable row level security;
create policy "users manage own blocks" on public.blocks
  for all to authenticated using (blocker_id = auth.uid()) with check (blocker_id = auth.uid());

-- ---------------------------------------------------------------------------
-- ACCOUNT DELETION: a user can erase their own account and its data.
-- ---------------------------------------------------------------------------
create or replace function public.delete_my_account()
returns void language plpgsql security definer set search_path = public, auth as $$
begin
  if auth.uid() is null then
    raise exception 'Not signed in';
  end if;
  begin
    delete from auth.users where id = auth.uid();   -- cascades to profile and all owned rows
  exception when foreign_key_violation then
    raise exception 'Other users have investment records on your company. Contact support to close it first.';
  end;
end $$;
revoke all on function public.delete_my_account() from public, anon;
grant execute on function public.delete_my_account() to authenticated;
