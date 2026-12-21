// Backup and restore of the DEDRO database, from your own computer. Works on Windows, Mac and Linux.
//   1. cd scripts/demo && npm install        (once)
//   2. set DATABASE_URL  (Supabase > Connect > Session pooler; it holds your database password: never paste it in chat or git)
//   3. node ../backup.mjs backup             -> backups/dedro-<date>.jsonl.gz   (reads only, changes nothing)
//      node ../backup.mjs check <file>       -> compares the file with the database
//      node ../backup.mjs restore <file>     -> fills an EMPTY database that already has the DEDRO tables (run the setup SQL there first)
// The file holds personal data and sign-in hashes. Keep it private and offline, like a password. It does not hold uploaded photos and documents:
// download those from Supabase > Storage.
import { createHash } from 'node:crypto';
import { createRequire } from 'node:module';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { gunzipSync, gzipSync } from 'node:zlib';

const here = dirname(fileURLToPath(import.meta.url)); const pg = createRequire(join(here, 'demo/package.json'))('pg');
const [cmd, file] = process.argv.slice(2), url = process.env.DATABASE_URL;
if (!['backup', 'check', 'restore'].includes(cmd) || (cmd !== 'backup' && !file)) { console.log('Use: node scripts/backup.mjs backup | check <file> | restore <file>'); process.exit(2); }
if (!url) { console.log('Set DATABASE_URL first (it stays on your computer).'); process.exit(2); }
const local = /@(127\.0\.0\.1|localhost)[:/]/.test(url);
const c = new pg.Client({ connectionString: url, ssl: local ? false : { rejectUnauthorized: false } }); await c.connect();
const q = async (s, p) => (await c.query(s, p)).rows; const id = (t) => t.split('.').map((x) => `"${x}"`).join('.');
const tables = async () => ['auth.users', 'auth.identities', ...(await q(`select relname from pg_class where relnamespace = 'public'::regnamespace and relkind = 'r' and relname <> 'schema_migrations' order by 1`)).map((r) => `public.${r.relname}`)];
const exists = async (t) => (await q('select to_regclass($1) as r', [t]))[0].r !== null;
const cols = async (t) => (await q(`select attname as n, format_type(atttypid, atttypmod) as t, attidentity <> '' as ident from pg_attribute where attrelid = $1::regclass and attnum > 0 and not attisdropped and attgenerated = '' order by attnum`, [t]));
/** One number per table that changes when any row changes, whatever the order of the rows. */
const print = async (t) => (await q(`select count(*)::int as n, coalesce(sum(('x' || substr(md5(to_jsonb(x)::text), 1, 12))::bit(48)::bigint), 0)::text as sum from ${id(t)} x`))[0];
try {
  if (cmd === 'backup') {
    await c.query('begin isolation level repeatable read read only');              // one moment in time for all tables
    const out = [], v = (await q('select max(version) as v from public.schema_migrations'))[0].v; let rows = 0;
    const list = []; for (const t of await tables()) if (await exists(t)) list.push(t);
    out.push(JSON.stringify({ dedro_backup: 1, version: v, at: new Date().toISOString(), tables: Object.fromEntries(await (async () => { const a = []; for (const t of list) a.push([t, await print(t)]); return a; })()) }));
    for (const t of list) { const names = (await cols(t)).map((x) => `"${x.n}"`).join(', '); for (const r of await q(`select to_jsonb(s) as r from (select ${names} from ${id(t)}) s`)) { out.push(JSON.stringify([t, r.r])); rows++; } }
    await c.query('commit'); const dir = join(here, '..', 'backups'); mkdirSync(dir, { recursive: true });
    const name = join(dir, `dedro-${new Date().toISOString().slice(0, 16).replace(/[:T]/g, '-')}.jsonl.gz`); const buf = gzipSync(out.join('\n')); writeFileSync(name, buf, { mode: 0o600 });
    console.log(`Saved ${rows} rows from ${list.length} tables (database version ${v}) to ${name}\n${(buf.length / 1048576).toFixed(2)} MB, sha256 ${createHash('sha256').update(buf).digest('hex').slice(0, 16)}\nKeep this file private: it holds personal data.`);
  } else {
    const [head, ...lines] = gunzipSync(readFileSync(file)).toString().split('\n').map((l) => JSON.parse(l)); if (!head.dedro_backup) throw new Error('This is not a DEDRO backup file.');
    if (cmd === 'restore') {
      const v = (await q('select max(version) as v from public.schema_migrations'))[0].v; if (v !== head.version) throw new Error(`The backup is from database version ${head.version}, this database is at ${v}. Bring it to ${head.version} first.`);
      if ((await q('select count(*)::int as n from public.profiles'))[0].n > 0) throw new Error('This database already has people in it. Restore only into an empty one, so nothing real is overwritten.');
      await c.query('begin'); await c.query('set local session_replication_role = replica');    // rows go back exactly as they were: no triggers, no order problems
      const by = new Map(); for (const [t, r] of lines) { if (!by.has(t)) by.set(t, []); by.get(t).push(r); }
      for (const t of Object.keys(head.tables)) { if (!(await exists(t))) { if (by.get(t)?.length) console.log(`  skipped ${t}: not in this database`); continue; }
        if (t.startsWith('public.')) await c.query(`delete from ${id(t)}`);                    // rows the setup itself added (courses, settings)
        const cs = await cols(t), names = cs.map((x) => `"${x.n}"`).join(', '), rs = by.get(t) ?? [];
        for (let i = 0; i < rs.length; i += 1000) await c.query(`insert into ${id(t)} (${names}) overriding system value select ${names} from jsonb_to_recordset($1::jsonb) as x(${cs.map((x) => `"${x.n}" ${x.t}`).join(', ')})`, [JSON.stringify(rs.slice(i, i + 1000))]);
        for (const k of cs.filter((x) => x.ident)) await c.query(`select setval(pg_get_serial_sequence($1, $2), greatest((select coalesce(max("${k.n}"), 0) from ${id(t)}), 1))`, [t, k.n]); }
      await c.query('commit'); console.log(`Restored ${lines.length} rows.`);
    }
    let bad = 0; for (const [t, was] of Object.entries(head.tables)) { if (!(await exists(t))) continue; const now = await print(t); if (now.n !== was.n || now.sum !== was.sum) { bad++; console.log(`  differs: ${t}: backup ${was.n} rows, database ${now.n} rows`); } }
    console.log(bad ? `${bad} table(s) are not the same as the backup.` : `Checked ${Object.keys(head.tables).length} tables: the database is identical to the backup.`); process.exitCode = bad && cmd === 'restore' ? 1 : 0;
  }
} catch (e) { await c.query('rollback').catch(() => {}); console.error('Stopped, nothing was changed:', e.message); process.exitCode = 1; } finally { await c.end(); }
