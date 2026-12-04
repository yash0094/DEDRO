-- Admin review of companies: admins may send the owner a "company_review" notification
-- (approved / not approved + reason). One plain statement, no functions, so it also runs in
-- the Supabase SQL editor's restricted parser.
-- Least privilege: only admins, only this notification type, and only as themselves.
create policy "admins send review notifications" on public.notifications
  for insert to authenticated
  with check (public.is_admin() and type = 'company_review' and actor_id = auth.uid());
