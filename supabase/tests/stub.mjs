// A small stand-in for Supabase's auth and storage, so the real SQL files can run on a plain throw-away Postgres.
// Since 2026 Supabase does not open new tables by itself. The tests run that way, so a migration that forgets its permissions fails here.
// AUTO_GRANTS=1 gives the older behaviour (needed to test databases that stop at a version before 0011).
const AUTO_GRANTS = process.env.AUTO_GRANTS === '1';
export const SUPABASE_STUB = `
create role anon nologin; create role authenticated nologin; create role service_role nologin bypassrls;
create schema auth; create schema storage;
create table auth.users (id uuid primary key, email text, raw_user_meta_data jsonb default '{}', is_anonymous boolean not null default false, last_sign_in_at timestamptz, created_at timestamptz not null default now());
-- Supabase's own list of second sign-in steps (authenticator apps). The real one has more columns; these are the ones DEDRO reads.
create type auth.factor_type as enum ('totp', 'webauthn', 'phone'); create type auth.factor_status as enum ('unverified', 'verified');
create table auth.mfa_factors (id uuid primary key default gen_random_uuid(), user_id uuid not null references auth.users(id) on delete cascade, friendly_name text, factor_type auth.factor_type not null default 'totp', status auth.factor_status not null default 'unverified', secret text, created_at timestamptz not null default now(), updated_at timestamptz not null default now());
create function auth.jwt() returns jsonb language sql stable as $$ select coalesce(nullif(current_setting('request.jwt.claims', true), ''), '{}')::jsonb $$;
create function auth.uid() returns uuid language sql stable as $$ select nullif(auth.jwt() ->> 'sub', '')::uuid $$;
create table storage.buckets (id text primary key, name text, public boolean, file_size_limit bigint, allowed_mime_types text[]);
create table storage.objects (id uuid primary key default gen_random_uuid(), bucket_id text, name text, metadata jsonb);
alter table storage.objects enable row level security;
create function storage.foldername(name text) returns text[] language sql immutable as $$ select (string_to_array(name, '/'))[1:array_length(string_to_array(name, '/'), 1) - 1] $$;
grant usage on schema auth, storage, public to anon, authenticated;
grant execute on all functions in schema auth to anon, authenticated;
grant all on storage.objects to authenticated;
-- Supabase refuses a plain SQL delete on its file table; its Storage API switches this setting on for its own work.
create function storage.protect_delete() returns trigger language plpgsql as $$ begin
  if coalesce(current_setting('storage.allow_delete_query', true), 'false') <> 'true' then raise exception 'Direct deletion from storage tables is not allowed. Use the Storage API instead.' using errcode = '42501'; end if; return null; end $$;
create trigger protect_objects_delete before delete on storage.objects for each statement execute function storage.protect_delete();
${AUTO_GRANTS ? `alter default privileges in schema public grant all on tables to anon, authenticated;
alter default privileges in schema public grant all on sequences to anon, authenticated;
alter default privileges in schema public grant execute on functions to anon, authenticated;` : `-- 2026 behaviour: a new table or function is closed until the SQL opens it.
alter default privileges revoke execute on functions from public;`}
-- an old table and function, to prove the reset removes them
create table public.old_stuff (id int); create function public.old_fn() returns int language sql as $$ select 1 $$;
`;
