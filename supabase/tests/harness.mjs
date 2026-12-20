// Shared test setup: a throw-away Postgres (PGlite) with the real schema.sql and three helpers.
// as(who, fn) runs fn as that person; blocked() expects a refusal; ok() records a check.
// DEDRO database tests. Runs the real schema.sql in PGlite (Postgres compiled to WebAssembly)
// with a small stand-in for Supabase's auth and storage, then tries to break every rule.
// Run: cd supabase/tests && npm i @electric-sql/pglite && node run.mjs
import { PGlite } from '@electric-sql/pglite';
import { readFileSync } from 'node:fs';

export const db = new PGlite();
export const SUPABASE_STUB = `
create role anon nologin; create role authenticated nologin; create role service_role nologin bypassrls;
create schema auth; create schema storage;
create table auth.users (id uuid primary key, email text, raw_user_meta_data jsonb default '{}');
create function auth.jwt() returns jsonb language sql stable as $$ select coalesce(nullif(current_setting('request.jwt.claims', true), ''), '{}')::jsonb $$;
create function auth.uid() returns uuid language sql stable as $$ select nullif(auth.jwt() ->> 'sub', '')::uuid $$;
create table storage.buckets (id text primary key, name text, public boolean, file_size_limit bigint, allowed_mime_types text[]);
create table storage.objects (id uuid primary key default gen_random_uuid(), bucket_id text, name text, metadata jsonb);
alter table storage.objects enable row level security;
create function storage.foldername(name text) returns text[] language sql immutable as $$ select (string_to_array(name, '/'))[1:array_length(string_to_array(name, '/'), 1) - 1] $$;
grant usage on schema auth, storage, public to anon, authenticated;
grant execute on all functions in schema auth to anon, authenticated;
grant all on storage.objects to authenticated;
alter default privileges in schema public grant all on tables to anon, authenticated;
alter default privileges in schema public grant all on sequences to anon, authenticated;
alter default privileges in schema public grant execute on functions to anon, authenticated;
-- an old table and function, to prove the reset removes them
create table public.old_stuff (id int); create function public.old_fn() returns int language sql as $$ select 1 $$;
`;
await db.exec(SUPABASE_STUB);
await db.exec(readFileSync(new URL('../schema.sql', import.meta.url), 'utf8'));

export const U = { a: '00000000-0000-0000-0000-00000000000a', b: '00000000-0000-0000-0000-00000000000b', c: '00000000-0000-0000-0000-00000000000c', g: '00000000-0000-0000-0000-0000000000ee', admin: '00000000-0000-0000-0000-0000000000ad' };
for (const [k, id] of Object.entries(U)) await db.query(`insert into auth.users (id, email, raw_user_meta_data) values ($1, $2, $3)`, [id, `${k}@x.test`, { full_name: `User ${k.toUpperCase()}` }]);
await db.exec(`update public.profiles set username = 'user_a' where id = '${U.a}'; update public.profiles set username = 'user_b' where id = '${U.b}';
               update public.profiles set role = 'admin' where id = '${U.admin}';`);

export const S = { pass: 0, fail: 0 };
export const as = async (who, fn) => {
  const claims = who === 'anon' ? { role: 'anon' } : { sub: U[who], role: 'authenticated', is_anonymous: who === 'g' };
  await db.exec(`reset role; select set_config('request.jwt.claims', '${JSON.stringify(claims)}', false); set role ${who === 'anon' ? 'anon' : 'authenticated'};`);
  try { return await fn(); } finally { await db.exec(`reset role; select set_config('request.jwt.claims', '', false);`); }
};
export const q = async (sql, params) => (await db.query(sql, params)).rows;
export const ok = (name, cond) => { if (cond) { S.pass++; } else { S.fail++; console.log('FAIL', name); } };
export const blocked = async (name, fn) => { try { await fn(); S.fail++; console.log('FAIL (allowed)', name); } catch { S.pass++; } };
export const val = async (sql) => Object.values((await db.query(sql)).rows[0])[0];
