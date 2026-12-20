-- =============================================================================
-- DEDRO database, version 2 (December 2026). One file: run it once in
-- Supabase → SQL Editor → New query → paste → Run.
--
-- WARNING: PART 1 DELETES EVERY TABLE, FUNCTION AND ROW IN THE public SCHEMA
-- (all old accounts' profiles, posts, wallet records). Auth logins are kept, but
-- each person gets a fresh, empty profile the next time they sign in.
--
-- Security model:
--   * Row Level Security is ON for every table. Nothing is readable unless a
--     policy below allows it.
--   * People who are not signed in ("anon") can read only approved companies.
--   * Money in the wallet is simulated, and it only moves through the wallet_*
--     functions, which check limits and lock rows. Nobody can write the wallet
--     tables directly.
--   * Columns that grant power (role, plan, company status, verified) can only
--     be changed by an admin or the server.
-- =============================================================================

-- -----------------------------------------------------------------------------
-- PART 1. RESET
-- -----------------------------------------------------------------------------
drop trigger if exists on_auth_user_created on auth.users;

do $$
declare r record;
begin
  -- storage policies that belonged to the old app
  for r in select policyname from pg_policies
           where schemaname = 'storage' and tablename = 'objects'
             and (coalesce(qual, '') || coalesce(with_check, '')) ~ '(public-media|private-docs)'
  loop execute format('drop policy if exists %I on storage.objects', r.policyname); end loop;
  -- every table and view in public
  for r in select tablename from pg_tables where schemaname = 'public'
  loop execute format('drop table if exists public.%I cascade', r.tablename); end loop;
  for r in select viewname from pg_views where schemaname = 'public'
  loop execute format('drop view if exists public.%I cascade', r.viewname); end loop;
  -- every function in public
  for r in select p.oid::regprocedure as sig from pg_proc p join pg_namespace n on n.oid = p.pronamespace
           where n.nspname = 'public' and p.prokind = 'f'
  loop execute format('drop function if exists %s cascade', r.sig); end loop;
end $$;
