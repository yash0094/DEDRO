// DEDRO migration tests. Proves the migration system keeps data, refuses double runs, refuses wrong order,
// and that schema.sql is exactly what the migrations build. Run: cd supabase/tests && node migrations.mjs
import { PGlite } from '@electric-sql/pglite';
import { readFileSync, readdirSync, mkdtempSync, cpSync, writeFileSync, mkdirSync } from 'node:fs';
import { execSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { SUPABASE_STUB } from './stub.mjs';

const ROOT = new URL('../../', import.meta.url).pathname;
let pass = 0, fail = 0;
const ok = (name, cond) => { if (cond) pass++; else { fail++; console.log('FAIL', name); } };
const refuses = async (name, fn, words) => { try { await fn(); fail++; console.log('FAIL (allowed)', name); } catch (e) { const good = !words || new RegExp(words, 'i').test(String(e.message)); good ? pass++ : (fail++, console.log('FAIL (wrong error)', name, e.message)); } };
const fresh = async () => { const d = new PGlite(); await d.exec(SUPABASE_STUB); return d; };
const val = async (d, sql) => Object.values((await d.query(sql)).rows[0] ?? {})[0];
const read = (p) => readFileSync(p, 'utf8');

// ---- 1. The real migration files are well-formed ----
const dir = ROOT + 'supabase/migrations/';
const files = readdirSync(dir).filter((f) => f.endsWith('.sql')).sort();
ok('there is a baseline', files[0] === '0001_baseline.sql');
files.forEach((f, i) => {
  const n = String(i + 1).padStart(4, '0'), text = read(dir + f);
  ok(`${f}: name looks right and numbers have no gaps`, /^\d{4}_[a-z0-9_]+\.sql$/.test(f) && f.startsWith(n));
  ok(`${f}: records its own version`, new RegExp(`insert into public\\.schema_migrations \\(version, name\\) values \\('${n}'`).test(text));
  if (i > 0) ok(`${f}: refuses to run twice and refuses wrong order`, text.includes('was already applied') && text.includes(`version = '${String(i).padStart(4, '0')}'`));
});
ok('schema.sql is exactly what the migrations build', (() => { try { execSync('bash scripts/build-schema.sh --check', { cwd: ROOT, stdio: 'pipe' }); return true; } catch { return false; } })());

// ---- 2. A fresh database built from the migrations has the log, and nobody can touch it through the API ----
const f1 = await fresh();
await f1.exec(read(dir + files[0]));
ok('fresh database records the baseline', (await val(f1, `select count(*) from public.schema_migrations where version = '0001'`)) == 1);
ok('log table has row-level security on', (await val(f1, `select relrowsecurity from pg_class where oid = 'public.schema_migrations'::regclass`)) === true);
await f1.exec(`select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000a","role":"authenticated"}', false); set role authenticated;`);
await refuses('a signed-in person cannot read the log', () => f1.query(`select * from public.schema_migrations`));
await refuses('a signed-in person cannot write the log', () => f1.query(`insert into public.schema_migrations (version, name) values ('9999', 'x')`));
await f1.exec('reset role');
await f1.exec(`set role anon`); await refuses('a signed-out visitor cannot read the log', () => f1.query(`select * from public.schema_migrations`)); await f1.exec('reset role');

// ---- 3. A database made BEFORE migrations existed can adopt the baseline without losing anything ----
const old = await fresh();
await old.exec(read(dir + files[0]));
await old.exec(`drop table public.schema_migrations`);            // exactly what the old setup file left behind
await old.exec(`insert into auth.users (id, email) values ('00000000-0000-0000-0000-00000000000a', 'a@x.test')`);
await old.exec(`update public.profiles set full_name = 'Kept Person' where id = '00000000-0000-0000-0000-00000000000a'`);
ok('old database has no log yet', (await val(old, `select to_regclass('public.schema_migrations')`)) === null);
await old.exec(read(ROOT + 'supabase/adopt-baseline.sql'));
await old.exec(read(ROOT + 'supabase/adopt-baseline.sql'));       // twice is fine
ok('adopting records the baseline once', (await val(old, `select count(*) from public.schema_migrations`)) == 1);
ok('adopting changed no data', (await val(old, `select full_name from public.profiles where id = '00000000-0000-0000-0000-00000000000a'`)) === 'Kept Person');

// ---- 4. A new migration, made by the real generator script, keeps data, runs once, and must run in order ----
const tmp = mkdtempSync(join(tmpdir(), 'dedro-mig-'));
mkdirSync(join(tmp, 'supabase'), { recursive: true }); mkdirSync(join(tmp, 'scripts'));
cpSync(dir, join(tmp, 'supabase/migrations'), { recursive: true }); cpSync(ROOT + 'scripts/new-migration.sh', join(tmp, 'scripts/new-migration.sh'));
const N1 = String(files.length + 1).padStart(4, '0'), N2 = String(files.length + 2).padStart(4, '0');   // the next two numbers after the real migrations
for (const f of files.slice(1)) await old.exec(read(dir + f));   // bring the adopted database up to date first
const gen = (name) => execSync(`bash scripts/new-migration.sh ${name}`, { cwd: tmp, stdio: 'pipe' }).toString();
ok(`generator makes ${N1}`, new RegExp(`${N1}_add_demo_flag\\.sql`).test(gen('add_demo_flag')));
ok(`generator makes ${N2}`, new RegExp(`${N2}_add_demo_note\\.sql`).test(gen('add_demo_note')));
await refuses('generator rejects a bad name', async () => { execSync('bash scripts/new-migration.sh "Bad Name"', { cwd: tmp, stdio: 'pipe' }); });
const body = (n, sql) => { const p = join(tmp, 'supabase/migrations', readdirSync(join(tmp, 'supabase/migrations')).find((f) => f.startsWith(n))); const t = read(p); writeFileSync(p, t.replace(/-- ---- your changes go here[^\n]*\n/, (m) => m + sql + '\n')); return read(p); };
const m2 = body(N1, `alter table public.profiles add column demo_flag boolean not null default false;`);
const m3 = body(N2, `alter table public.profiles add column demo_note text not null default '';`);
ok('generated file has the guard and the log line', m2.includes('was already applied') && new RegExp(`insert into public\\.schema_migrations \\(version, name\\) values \\('${N1}', 'add_demo_flag'\\)`).test(m2));
await refuses(`${N2} before ${N1} is refused`, () => old.exec(m3), 'earlier migrations first');
await old.exec(m2);
ok(`${N1} applied: new column exists, old data kept`, (await val(old, `select demo_flag from public.profiles where id = '00000000-0000-0000-0000-00000000000a'`)) === false && (await val(old, `select full_name from public.profiles limit 1`)) === 'Kept Person');
await refuses(`${N1} twice is refused`, () => old.exec(m2), 'already applied');
await old.exec(m3);
ok(`${N2} applied in order`, (await val(old, `select string_agg(version, ',' order by version) from public.schema_migrations`)) === [...files.map((_, i) => String(i + 1).padStart(4, '0')), N1, N2].join(','));
await refuses(`a database that never had the baseline refuses ${N1}`, async () => { const e = await fresh(); await e.exec(m2); }, 'earlier migrations first');

// ---- 5. A migration with a mistake records nothing ----
const bad = await fresh(); for (const f of files) await bad.exec(read(dir + f));
const badSql = m2.replace(`alter table public.profiles add column demo_flag boolean not null default false;`, `alter table public.profiles add column demo_flag boolean not null default false;\nalter table public.no_such_table add column x int;`);
await refuses('a broken migration fails', () => bad.exec(badSql));
ok('and is not recorded as done', (await val(bad, `select count(*) from public.schema_migrations where version = '${N1}'`)) == 0);

console.log(`${pass} checks passed, ${fail} failed.`);
process.exit(fail ? 1 : 0);
