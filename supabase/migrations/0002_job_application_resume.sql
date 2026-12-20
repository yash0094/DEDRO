-- =============================================================================
-- Migration 0002: job_application_resume
-- Run once in Supabase > SQL Editor. It keeps all data. Running it twice is refused. Never edit it after it has run anywhere.
-- =============================================================================
do $$ begin
  if to_regclass('public.schema_migrations') is null then
    raise exception 'Run the earlier migrations first: this database has no migration log yet (run supabase/adopt-baseline.sql once).';
  end if;
  if not exists (select 1 from public.schema_migrations where version = '0001') then
    raise exception 'Run the earlier migrations first: this database is not at 0001 yet.';
  end if;
  if exists (select 1 from public.schema_migrations where version = '0002') then
    raise exception 'Migration 0002 was already applied. Nothing was changed.';
  end if;
end $$;

-- ---- your changes go here (use alter table / create function; never drop a table that holds users' data) ----

-- A resume is one private file per application, kept only while the application is open (hired, rejected, withdrawn or the job
-- removed = closed). The database cannot delete the real file by itself (Supabase only deletes real files through its Storage API),
-- so closing an application puts the file on a "to delete" list, takes the company's access away at once, and the app deletes the
-- real file the next time either person opens it.

alter table public.applications add column resume_path text
  check (resume_path is null or (char_length(resume_path) <= 300 and resume_path !~ '\.\.'));
create unique index applications_resume_path_key on public.applications (resume_path) where resume_path is not null;   -- one file, one application

create table public.file_cleanup (
  id               bigint generated always as identity primary key,
  bucket           text not null check (bucket = 'private-docs'),
  path             text not null unique,
  owner_id         uuid not null,         -- whose folder the file is in (the applicant); only they (or an admin) can see this row
  created_at       timestamptz not null default now()
);
alter table public.file_cleanup enable row level security;
create policy "people see their own cleanup list" on public.file_cleanup for select to authenticated
  using (owner_id = auth.uid() or public.is_admin());
create policy "people clear their own cleanup list" on public.file_cleanup for delete to authenticated
  using (owner_id = auth.uid() or public.is_admin());
-- No insert or update policy: only the triggers below add to the list.
revoke all on public.file_cleanup from anon;
revoke insert, update on public.file_cleanup from authenticated;
create policy "guests are read-only (insert)" on public.file_cleanup as restrictive for insert to authenticated with check (not public.is_guest());
create policy "guests are read-only (update)" on public.file_cleanup as restrictive for update to authenticated using (not public.is_guest());
create policy "guests are read-only (delete)" on public.file_cleanup as restrictive for delete to authenticated using (not public.is_guest());

-- Same guard as before, plus: the resume must be the applicant's own freshly uploaded file, it can never be changed afterwards,
-- and when the application closes the file is queued for deletion and the link is cleared.
create or replace function public.guard_application() returns trigger
language plpgsql security definer set search_path = public as $$
declare owner uuid; jt text;
begin
  select c.owner_id, j.title into owner, jt from public.jobs j join public.companies c on c.id = j.company_id where j.id = new.job_id;
  if tg_op = 'INSERT' then
    if not public.is_trusted() then new.applicant_id := auth.uid(); new.status := 'applied'; end if;
    if not exists (select 1 from public.jobs j join public.companies c on c.id = j.company_id where j.id = new.job_id and j.is_open and c.status = 'approved') then
      raise exception 'job_closed';
    end if;
    if new.resume_path is not null then
      if (storage.foldername(new.resume_path))[1] is distinct from new.applicant_id::text
         or new.resume_path !~ '/resume-[^/]+$'
         or not exists (select 1 from storage.objects o where o.bucket_id = 'private-docs' and o.name = new.resume_path) then
        raise exception 'bad_resume';
      end if;
    end if;
    perform public.notify(owner, 'careers', 'New application for ' || jt, '', '/employer');
  else
    if not public.is_trusted() and (owner is distinct from auth.uid()) then raise exception 'not allowed'; end if;
    if new.job_id is distinct from old.job_id or new.applicant_id is distinct from old.applicant_id or new.note is distinct from old.note
       or new.resume_path is distinct from old.resume_path then
      raise exception 'not allowed';
    end if;
    new.updated_at := now();
    if new.status is distinct from old.status then
      perform public.notify(new.applicant_id, 'careers', 'Your application for ' || jt || ' moved to ' || new.status, '', '/applications');
      if new.status in ('hired', 'rejected') and new.resume_path is not null then
        insert into public.file_cleanup (bucket, path, owner_id) values ('private-docs', new.resume_path, new.applicant_id) on conflict (path) do nothing;
        new.resume_path := null;
      end if;
    end if;
  end if;
  return new;
end $$;

-- Withdrawn, deleted account, or removed job or company (the applications go by cascade): the file goes on the list too.
create function public.application_resume_gone() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if old.resume_path is not null then
    insert into public.file_cleanup (bucket, path, owner_id) values ('private-docs', old.resume_path, old.applicant_id) on conflict (path) do nothing;
  end if;
  return old;
end $$;
create trigger applications_resume_gone after delete on public.applications for each row execute function public.application_resume_gone();

-- Storage: the hiring company can open a resume only while the application is open (the link is cleared when it closes).
create policy "dedro: hiring company reads open resume" on storage.objects for select to authenticated
  using (bucket_id = 'private-docs' and exists (select 1 from public.applications a where a.resume_path = objects.name and public.owns_company(public.job_company(a.job_id))));


-- ---- keep these last two lines ----
notify pgrst, 'reload schema';
insert into public.schema_migrations (version, name) values ('0002', 'job_application_resume');
