// Writes supabase/test-data/T50.sql: ONE file that puts test batch T50 (50 made-up people and all they did) into a demo database. Reads the staging copy after populate.mjs and spread.mjs.
// No password is stored: the file makes a random one when it runs and shows it once. Dates move with the day it is run.
import { mkdirSync, writeFileSync } from 'node:fs'; import { fileURLToPath } from 'node:url'; import { db } from '../staging/people.mjs'; import { BATCH, PEOPLE, email } from './cast.mjs';
const q = async (s, p) => (await db.query(s, p)).rows; const SKIP = /^(schema_migrations|app_settings|courses|admin_log|ai_usage|client_errors|file_cleanup|bi_.*|test_.*|stock_prices|quarterly_results|demo_credits|poster_usage|screen_time_.*|kyc_requests|documents|post_views|membership_prices|entitlements|campaign_checks)$/;
const people = new Map((await q(`select u.id, u.email from auth.users u where email like '%.t50@example.com'`)).map((r) => [r.id, r.email])); if (people.size !== PEOPLE.length) throw new Error(`expected ${PEOPLE.length} people, found ${people.size}`); const others = new Set((await q('select id from auth.users')).map((r) => r.id).filter((id) => !people.has(id)));
const tok = new Map(); const t = (u) => { if (!tok.has(u)) tok.set(u, tok.size + 1); return tok.get(u); }; for (const p of PEOPLE) for (const [id, e] of people) if (e === email(p.key)) t(id);
const UU = /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/g; const now = Date.now(), today = Math.floor((now + 19800000) / 86400000);
const tables = (await q(`select c.relname n from pg_class c where relnamespace = 'public'::regnamespace and relkind = 'r'`)).map((r) => r.n).filter((n) => !SKIP.test(n)); const fk = await q(`select conrelid::regclass::text a, confrelid::regclass::text b from pg_constraint where contype = 'f' and connamespace = 'public'::regnamespace`);
const order = []; const put = (n, path = []) => { if (order.includes(n) || path.includes(n) || !tables.includes(n)) return; for (const f of fk) if (f.a === n && f.b !== n) put(f.b, [...path, n]); order.push(n); }; for (const n of ['profiles', 'companies', ...tables.sort()]) put(n);
const TYPE = { posts: 'post', comments: 'comment', companies: 'business', campaigns: 'funding round', campaign_interests: 'pledge', events: 'event', registrations: 'booking', jobs: 'job', applications: 'job application', messages: 'message', wallet_entries: 'simulated transaction', profiles: 'account' }; const out = [], counts = {};
for (const n of order) {
  const cs = await q(`select attname n, format_type(atttypid, atttypmod) t, attnotnull nn, attidentity <> '' or coalesce(pg_get_expr(d.adbin, d.adrelid), '') like 'nextval%' auto from pg_attribute a left join pg_attrdef d on d.adrelid = attrelid and d.adnum = attnum where attrelid = $1::regclass and attnum > 0 and not attisdropped and attgenerated = '' order by attnum`, ['public.' + n]);
  let rows = await q(`select to_jsonb(x) j from public."${n}" x ${cs.some((c) => c.n === 'created_at') ? 'order by created_at' : ''}`); if (n === 'wallet_entries') rows = await q('select to_jsonb(x) j from public.wallet_entries x order by id'); rows = rows.map((r) => r.j);
  rows = rows.filter((r) => { for (const c of cs) if (c.t === 'uuid' && r[c.n] && others.has(r[c.n])) { if (c.nn) return false; r[c.n] = null; } return !(n === 'ideas' && !r.created_by); }); if (!rows.length) continue; if (cs.some((c) => c.n === 'is_demo')) rows.forEach((r) => { r.is_demo = true; });
  const enc = (v, c) => { if (v === null || v === undefined) return null; if (c.t === 'uuid') return t(v); if (c.t.startsWith('timestamp')) { const ms = Date.parse(v); if (n === 'events' && c.n === 'starts_at') { const k = ms + 19800000; return `${Math.floor(k / 86400000) - today}@${Math.round((k % 86400000) / 60000)}`; } return Math.round((ms - now) / 60000); } if (c.t === 'date') return Math.round(Date.parse(v + 'T00:00:00Z') / 86400000) - today; if (typeof v === 'string') { if (v.includes('~')) throw new Error(`~ in ${n}.${c.n}`); return v.replace(UU, (u) => `~${t(u)}~`); } return v; };
  const use = cs.filter((c) => !c.auto && !(n === 'membership_invoices' && c.n === 'number') && rows.some((r) => r[c.n] !== null)); const data = rows.map((r) => use.map((c) => enc(r[c.n], c))); const same = use.map((_, i) => data.length > 1 && data.every((d) => JSON.stringify(d[i]) === JSON.stringify(data[0][i]))); const vary = use.map((_, i) => i).filter((i) => !same[i]); const fixed = Object.fromEntries(use.map((c, i) => [c.n, data[0][i]]).filter((_, i) => same[i]));
  counts[n] = rows.length; const lines = []; for (let i = 0; i < data.length; i += 400) lines.push(`select pg_temp.put('${n}', '${TYPE[n] ?? n.replace(/_/g, ' ').replace(/ies$/, 'y').replace(/s$/, '')}', '{${vary.map((i) => use[i].n).join(',')}}', $j$${JSON.stringify(fixed)}$j$, $j$[\n${data.slice(i, i + 400).map((d) => JSON.stringify(vary.map((k) => d[k]))).join(',\n')}]$j$);`); if (lines.some((l) => l.split('$j$').length !== 5)) throw new Error('quote clash in ' + n); out.push(...lines);
}
const sql = `-- DEDRO test batch ${BATCH}: ${PEOPLE.length} MADE-UP people and everything they did. For the DEMO project only.
-- Paste all of this into Supabase > SQL Editor and press Run. All or nothing: if anything goes wrong, nothing is kept.
-- At the end you see the 50 e-mail addresses and ONE password for all of them. Copy it: it is made fresh now and is not written down anywhere.
-- To remove everything again:   select public.test_batch_reset('${BATCH}', 'DELETE ${BATCH}');
-- Made by scripts/testers/export.mjs. Do not edit by hand. Rows: ${Object.values(counts).reduce((a, b) => a + b, 0)}
begin;
do $$ declare e text; begin
  if to_regclass('public.test_batches') is null then raise exception 'Run the database update first (0013). Nothing was changed.'; end if;
  select environment into e from public.app_settings; if e = 'production' then raise exception 'STOP: this database is marked as PRODUCTION. Nothing was changed.'; end if;
  if not exists (select 1 from public.schema_migrations where version = '0015') then raise exception 'Run the database update (step 11) first. Nothing was changed.'; end if;
  if exists (select 1 from public.test_batches where id = '${BATCH}') then raise exception 'Batch ${BATCH} is already here. Nothing was changed. To load it again, remove it first: select public.test_batch_reset(''${BATCH}'', ''DELETE ${BATCH}'');'; end if;
  if pg_database_size(current_database()) > 400 * 1024 * 1024 then raise exception 'STOP: the database is already over 400 MB of the free 500 MB. Nothing was changed.'; end if;
end $$;
insert into public.test_batches (id, label) values ('${BATCH}', '50 made-up people who use every part of DEDRO');
set local search_path = public, extensions, pg_temp;
drop table if exists pg_temp.t50_pw;
create temp table t50_pw on commit preserve rows as select translate(encode(gen_random_bytes(9), 'base64'), '+/=', 'xyz') as pw;
create or replace function pg_temp.u(n text) returns uuid language sql immutable as $f$ select case when n is null then null else (overlay(overlay(md5('${BATCH}-' || n) placing '4' from 13) placing '8' from 17))::uuid end $f$;
create or replace function pg_temp.x(s text) returns text language plpgsql immutable as $f$ declare m text; begin loop m := substring(s from '~([0-9]+)~'); exit when m is null; s := replace(s, '~' || m || '~', pg_temp.u(m)::text); end loop; return s; end $f$;
create or replace function pg_temp.ts(s text) returns timestamptz language sql stable as $f$ select case when s like '%@%' then (((now() at time zone 'Asia/Kolkata')::date + split_part(s, '@', 1)::int) + split_part(s, '@', 2)::int * interval '1 minute') at time zone 'Asia/Kolkata' else now() + s::int * interval '1 minute' end $f$;
create or replace function pg_temp.put(tbl text, kind text, cols text[], fixed jsonb, data jsonb) returns void language plpgsql as $f$
declare c record; names text := ''; vals text := ''; src text; pk text; up text := ''; ty text; begin
  for c in select a.attname::text as n, format_type(a.atttypid, null) as t, array_position(cols, a.attname::text) as i from pg_attribute a where a.attrelid = ('public.' || quote_ident(tbl))::regclass and a.attnum > 0 and not a.attisdropped and (a.attname::text = any(cols) or fixed ? a.attname::text) order by a.attnum loop
    src := case when c.i is null then format('f->%L', c.n) else format('v->%s', c.i - 1) end; ty := regexp_replace(src, '->', '->>');
    names := names || ', ' || quote_ident(c.n); if tbl = 'profiles' and c.n <> 'id' then up := up || format(', %1$I = excluded.%1$I', c.n); end if;
    vals := vals || ', ' || case when c.t = 'uuid' then format('pg_temp.u(%s)', ty) when c.t like 'timestamp%' then format('pg_temp.ts(%s)', ty) when c.t = 'date' then format('((now() at time zone ''Asia/Kolkata'')::date + (%s)::int)', ty)
      when c.t like '%[]' then format('(case when jsonb_typeof(%1$s) = ''array'' then array(select jsonb_array_elements_text(%1$s))::%2$s end)', src, c.t) when c.t = 'jsonb' then src when tbl = 'communities' and c.n = 'name' then format('(select case when exists (select 1 from public.communities q where lower(q.name) = lower(%1$s)) then left(%1$s, 50) || '' (T50)'' else %1$s end)', ty) when c.t = 'text' then format('pg_temp.x(%s)', ty) else format('(%s)::%s', ty, c.t) end;
  end loop;
  select string_agg(quote_ident(a.attname) || '::text', ', ' order by array_position(i.indkey::int[], a.attnum::int)) into pk from pg_index i join pg_attribute a on a.attrelid = i.indrelid and a.attnum = any(i.indkey) where i.indrelid = ('public.' || quote_ident(tbl))::regclass and i.indisprimary;
  execute format('alter table public.%I disable trigger user', tbl);
  execute format('with ins as (insert into public.%I (%s) select %s from (select $1 as f) z cross join jsonb_array_elements($2) with ordinality as d(v, o) order by d.o %s returning *) insert into public.test_records (test_batch_id, table_name, record_id, test_record_type) select %L, %L, concat_ws('':'', %s), %L from ins',
    tbl, substr(names, 3), substr(vals, 3), case when tbl = 'profiles' then 'on conflict (id) do update set ' || substr(up, 3) else '' end, '${BATCH}', tbl, pk, kind) using fixed, data;
  execute format('alter table public.%I enable trigger user', tbl);
end $f$;

-- 1) The 50 logins
do $a$ declare p record; cols text; r jsonb; pw text := (select crypt(pw, gen_salt('bf', 8)) from t50_pw); begin
  for p in select o::text as n, v->>0 as name, v->>1 as email, (v->>2)::int as made from jsonb_array_elements($j$${JSON.stringify(PEOPLE.map((p) => [p.name, email(p.key), -200 * 1440]))}$j$) with ordinality as d(v, o) loop
    r := jsonb_build_object('id', pg_temp.u(p.n), 'instance_id', '00000000-0000-0000-0000-000000000000', 'aud', 'authenticated', 'role', 'authenticated', 'email', p.email, 'encrypted_password', pw, 'email_confirmed_at', now(), 'raw_app_meta_data', '{"provider":"email","providers":["email"],"demo":true}'::jsonb, 'raw_user_meta_data', jsonb_build_object('full_name', p.name, 'demo', true),
      'is_anonymous', false, 'created_at', now() - interval '200 days', 'updated_at', now(), 'confirmation_token', '', 'recovery_token', '', 'email_change', '', 'email_change_token_new', '', 'email_change_token_current', '', 'reauthentication_token', '', 'phone_change', '', 'phone_change_token', '');
    select string_agg(quote_ident(a.attname), ', ') into cols from pg_attribute a where a.attrelid = 'auth.users'::regclass and a.attnum > 0 and not a.attisdropped and a.attgenerated = '' and r ? a.attname::text;
    execute format('insert into auth.users (%1$s) select %1$s from jsonb_populate_record(null::auth.users, $1)', cols) using r;
    if to_regclass('auth.identities') is not null then execute 'insert into auth.identities (user_id, provider_id, provider, identity_data, last_sign_in_at, created_at, updated_at) values ($1, $1::text, ''email'', $2, now(), now(), now())' using pg_temp.u(p.n), jsonb_build_object('sub', pg_temp.u(p.n), 'email', p.email, 'email_verified', true); end if;
  end loop; end $a$;

-- 2) Everything they made
${out.join('\n')}
commit;

-- 3) Your list. Keep the password somewhere safe.
select p.full_name as name, u.email, w.pw as password_for_all, array_to_string(p.modes, ' + ') as modes, p.plan, p.kyc_verified as verified from public.test_records r join public.profiles p on p.id = r.record_id::uuid join auth.users u on u.id = p.id cross join t50_pw w where r.test_batch_id = '${BATCH}' and r.table_name = 'profiles' order by p.account_type, p.full_name;
`;
const dir = fileURLToPath(new URL('../../supabase/test-data/', import.meta.url)); mkdirSync(dir, { recursive: true }); writeFileSync(dir + `${BATCH}.sql`, sql); console.log(JSON.stringify(counts)); console.log(`${BATCH}.sql: ${(Buffer.byteLength(sql) / 1024).toFixed(0)} KB, ${Object.values(counts).reduce((a, b) => a + b, 0)} rows, ${tok.size} ids`); await db.end();
