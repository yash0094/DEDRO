// The one-paste update file (scripts/make-update-sql.mjs): run on a database that stopped at an older version, with data in it, then run again.
import { PGlite } from '@electric-sql/pglite';
import { execFileSync } from 'node:child_process';
import { readFileSync, readdirSync } from 'node:fs';
import { SUPABASE_STUB } from './stub.mjs';
let pass = 0, fail = 0; const ok = (n, c) => { if (c) pass++; else { fail++; console.log('FAIL', n); } };
const dir = new URL('../migrations/', import.meta.url), files = readdirSync(dir).sort(), last = files.at(-1).slice(0, 4);
const update = execFileSync('node', [new URL('../../scripts/make-update-sql.mjs', import.meta.url).pathname, '0007'], { encoding: 'utf8', maxBuffer: 5e7 });
for (const stop of ['0006', '0008', '0014', last]) {
  const db = new PGlite(); await db.exec(SUPABASE_STUB); for (const f of files) if (f.slice(0, 4) <= stop) await db.exec(readFileSync(new URL(f, dir), 'utf8'));
  const u = '00000000-0000-0000-0000-00000000000a'; await db.query(`insert into auth.users (id, email, raw_user_meta_data) values ($1, 'a@x.test', '{"full_name":"Ann"}')`, [u]);
  await db.exec(`insert into public.companies (owner_id, name, industry) values ('${u}', 'Kept Company', 'Tech'); insert into public.posts (author_id, body, topic) values ('${u}', 'Kept post', 'business')`);
  if (stop === '0008') await db.exec(`alter table public.profiles disable trigger user; update public.profiles set plan = 'pro' where id = '${u}'; alter table public.profiles enable trigger user`);
  if (stop === '0014') await db.exec(`alter table public.profiles disable trigger user; update public.profiles set plan = 'pro' where id = '${u}'; alter table public.profiles enable trigger user; insert into public.membership_history (user_id, plan, expires_at, source) values ('${u}', 'pro', now() + interval '10 days', 'self')`);
  const r = await db.exec(update); const t = r.at(-1).rows; ok(`from ${stop}: every update ends as done`, t.length === files.length && t.every((x) => x.status === 'done'));
  const again = await db.exec(update); ok(`from ${stop}: a second run changes nothing and does not fail`, again.at(-1).rows.every((x) => x.status === 'done'));
  ok(`from ${stop}: data is kept`, (await db.query(`select (select count(*) from public.companies where name='Kept Company') c, (select count(*) from public.posts where body='Kept post') p`)).rows[0].c === 1);
  if (stop === '0014') { const t = (await db.query(`select (public.membership_tick('${u}')).period_end::date - current_date d, (select plan from public.profiles where id = '${u}') p`)).rows[0]; ok('from 0014: a plan bought before the update keeps its last day', t.d === 10 && t.p === 'pro'); }
  if (stop === '0008') { const t = (await db.query(`select (public.membership_tick('${u}')).plan s, (select plan from public.profiles where id = '${u}') p`)).rows[0]; ok('from 0008: a plan without a date is kept', t.s === 'pro' && t.p === 'pro'); }
  await db.close();
}
// a failure in the middle leaves the database exactly as it was
const db = new PGlite(); await db.exec(SUPABASE_STUB); for (const f of files) if (f.slice(0, 4) <= '0006') await db.exec(readFileSync(new URL(f, dir), 'utf8'));
let failed = false; try { await db.exec(update.replace('create table public.app_settings', 'create table public.companies')); } catch { failed = true; await db.exec('rollback').catch(() => {}); }
ok('a failing update stops', failed); ok('and nothing of it stays', (await db.query('select max(version) v from public.schema_migrations')).rows[0].v === '0006' && (await db.query(`select to_regclass('public.highlights') t`)).rows[0].t === null);
console.log(`update file: ${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
