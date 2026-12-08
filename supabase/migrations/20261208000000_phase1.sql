-- Phase 1 additions (Dec 2026). All columns are optional, so the app keeps working before and after this runs.
-- If the SQL editor blocks this, add the same three columns in Table Editor:
--   jobs.category (text, default 'day_to_day'), companies.lat (float8), companies.lng (float8)
alter table public.jobs      add column if not exists category text not null default 'day_to_day'
  check (category in ('day_to_day','accounting','marketing'));
alter table public.companies add column if not exists lat double precision check (lat between -90 and 90);
alter table public.companies add column if not exists lng double precision check (lng between -180 and 180);

-- Let people delete their own private files (resumes, decks) when they delete their account.
-- If the SQL editor blocks this, add it in Storage > Policies > private-docs > New policy (DELETE).
create policy "delete own docs" on storage.objects
  for delete to authenticated
  using (bucket_id = 'private-docs' and (storage.foldername(name))[1] = auth.uid()::text);
