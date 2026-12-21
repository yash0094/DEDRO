// Loads (or wipes) DEMO data. Bulk only: every table is inserted in batches of 2,000 rows through jsonb_to_recordset (never row by row).
//
//   node load.mjs --db "$DATABASE_URL" [--scale 1] [--prices data/real/prices.csv] [--results data/real/results.csv] [--images out/images]
//   node load.mjs wipe --db "$DATABASE_URL"            removes every is_demo row (and, with the keys set, the demo files)
//
// The whole load is ONE transaction: if anything fails (or the size check trips) nothing is kept.
// Secrets stay in your terminal: DATABASE_URL, SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY are read from the environment only and never printed.
import { readFileSync, existsSync, readdirSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { pathToFileURL } from 'node:url';
import { generate } from './gen.mjs';
import { AVATAR_CREDIT, LOGO_CREDIT } from './images.mjs';

export const BATCH = 2000;
export const DB_LIMIT = 524288000, STORAGE_LIMIT = 1073741824, WARN_AT = 0.8;
// Order matters (parents first). Each entry: [generator key, real table].
const ORDER = [['auth_users', 'auth.users'], ['profiles', 'public.profiles'], ['companies', 'public.companies'], ['kyc_requests', 'public.kyc_requests'], ['follows', 'public.follows'], ['connections', 'public.connections'],
  ['posts', 'public.posts'], ['reactions', 'public.reactions'], ['comments', 'public.comments'], ['communities', 'public.communities'], ['community_members', 'public.community_members'], ['events', 'public.events'], ['registrations', 'public.registrations'],
  ['ideas', 'public.ideas'], ['idea_interests', 'public.idea_interests'], ['campaigns', 'public.campaigns'], ['campaign_interests', 'public.campaign_interests'], ['jobs', 'public.jobs'], ['applications', 'public.applications'],
  ['investments', 'public.investments'], ['valuations', 'public.valuations'], ['wallets', 'public.wallets'], ['wallet_entries', 'public.wallet_entries'], ['stock_prices', 'public.stock_prices'], ['quarterly_results', 'public.quarterly_results'], ['demo_credits', 'public.demo_credits']];
const PK = { 'public.profiles': 'id' };

export function parseCsv(text) {
  const [head, ...lines] = text.trim().split(/\r?\n/); const cols = head.split(',').map((x) => x.trim());
  return lines.filter(Boolean).map((l) => { const v = l.split(','); return Object.fromEntries(cols.map((c, i) => [c, (v[i] ?? '').trim()])); });
}
const num = (x) => (x === '' || x == null || Number.isNaN(Number(x)) ? null : Number(x));

/** Turns the downloaded real-data files into stock_prices / quarterly_results rows, matched to listed companies by NSE symbol. */
export function realRows(listed, pricesCsv, resultsCsv) {
  const id = new Map(listed.map((c) => [c.symbol, c.id])); const miss = new Set(); const out = { stock_prices: [], quarterly_results: [] };
  for (const r of pricesCsv ? parseCsv(pricesCsv) : []) { const cid = id.get(r.symbol); if (!cid) { miss.add(r.symbol); continue; } const close = num(r.close); if (!close || close <= 0 || !/^\d{4}-\d{2}-\d{2}$/.test(r.date)) continue; out.stock_prices.push({ company_id: cid, day: r.date, close, volume: num(r.volume), is_demo: true }); }
  for (const r of resultsCsv ? parseCsv(resultsCsv) : []) { const cid = id.get(r.symbol); if (!cid) { miss.add(r.symbol); continue; } if (!/^\d{4}-\d{2}-\d{2}$/.test(r.quarter_end)) continue; out.quarterly_results.push({ company_id: cid, quarter_end: r.quarter_end, revenue_cr: num(r.revenue_cr), net_profit_cr: num(r.net_profit_cr), eps: num(r.eps), source: (r.source || '').slice(0, 120), is_demo: true }); }
  return { ...out, unknownSymbols: [...miss] };
}

/** Test data never goes into, and is never wiped from, a database that is marked as production (app_settings.environment, update 0011). */
export async function refuseProduction(exec) {
  if ((await exec(`select to_regclass('public.app_settings') is not null as t`))[0].t && (await exec('select environment as e from public.app_settings'))[0]?.e === 'production') throw new Error('STOP: this database is marked as PRODUCTION. Test data is not allowed here. Nothing was changed.');
}

/** exec(sql, params) -> rows. Works with node-postgres and PGlite. */
export async function loadInto(exec, { scale = 1, pricesCsv = '', resultsCsv = '', credits = [], contentImages = [], dbLimit = DB_LIMIT, log = console.log, force = false, seed } = {}) {
  await refuseProduction(exec);
  const sizeNow = async () => Number((await exec('select pg_database_size(current_database()) as s'))[0].s);
  if (!force) {
    const have = Number((await exec('select count(*) as n from public.profiles where is_demo'))[0].n);
    if (have > 0) throw new Error(`There are already ${have} demo profiles. Wipe first (node load.mjs wipe), or the new data would duplicate.`);
  }
  const start = await sizeNow(); if (start > dbLimit * WARN_AT) throw new Error(`STOP: the database is already at ${(start / 1048576).toFixed(0)} MB, over 80% of the ${(dbLimit / 1048576).toFixed(0)} MB plan limit. Nothing was loaded.`);
  const g = generate({ scale, contentImages, ...(seed ? { seed } : {}) });
  const real = realRows(g.listed, pricesCsv, resultsCsv); g.tables.stock_prices = real.stock_prices; g.tables.quarterly_results = real.quarterly_results;
  g.tables.demo_credits = [...g.images.avatars.map((a) => ({ image_path: a.path, source_url: AVATAR_CREDIT.source_url, author: AVATAR_CREDIT.author, source: AVATAR_CREDIT.source, licence: AVATAR_CREDIT.licence, is_demo: true })),
    ...g.images.logos.map((l) => ({ image_path: l.path, source_url: LOGO_CREDIT.source_url, author: LOGO_CREDIT.author, source: LOGO_CREDIT.source, licence: LOGO_CREDIT.licence, is_demo: true })), ...credits.map((c) => ({ ...c, is_demo: true }))];
  const report = { counts: {}, unknownSymbols: real.unknownSymbols, sizeBefore: start };
  const userTables = ORDER.map((o) => o[1]).filter((t) => t.startsWith('public.'));
  await exec('begin');
  try {
    for (const t of userTables) await exec(`alter table ${t} disable trigger user`); // guard / rate-limit triggers would refuse bulk data; foreign keys stay ON
    for (const [key, table] of ORDER) {
      const rows = g.tables[key] ?? []; if (!rows.length) { report.counts[table] = 0; continue; }
      const [schema, name] = table.split('.');
      const cols = await exec(`select a.attname as n, format_type(a.atttypid, a.atttypmod) as t from pg_attribute a where a.attrelid = $1::regclass and a.attnum > 0 and not a.attisdropped and a.attgenerated = ''`, [table]);
      const have = new Map(cols.map((c) => [c.n, c.t])); const use = Object.keys(rows[0]).filter((k) => have.has(k));
      const list = use.map((c) => `"${c}"`).join(', '), defs = use.map((c) => `"${c}" ${have.get(c)}`).join(', ');
      const conflict = table === 'public.profiles' ? ` on conflict (id) do update set ${use.filter((c) => c !== 'id').map((c) => `"${c}" = excluded."${c}"`).join(', ')}` : table === 'auth.users' ? ' on conflict (id) do nothing' : '';
      const overriding = ''; // wallet_entries.id is generated and is not supplied
      for (let i = 0; i < rows.length; i += BATCH) await exec(`insert into ${table} (${list})${overriding} select ${list} from jsonb_to_recordset($1::jsonb) as x(${defs})${conflict}`, [JSON.stringify(rows.slice(i, i + BATCH))]);
      report.counts[table] = rows.length; const s = await sizeNow();
      if (s > dbLimit * WARN_AT) throw new Error(`STOP: after ${table} the database is ${(s / 1048576).toFixed(0)} MB, over 80% of the plan limit. Everything was rolled back.`);
      log(`  ${table.padEnd(26)} ${String(rows.length).padStart(7)} rows`);
    }
    for (const t of userTables) await exec(`alter table ${t} enable trigger user`);
    await exec('commit');
  } catch (e) { await exec('rollback'); throw e; }
  report.sizeAfter = await sizeNow(); return report;
}

// ---- Storage (Supabase Storage REST API; needs SUPABASE_URL + SUPABASE_SERVICE_ROLE_KEY in your terminal)
function storageEnv() { const url = process.env.SUPABASE_URL, key = process.env.SUPABASE_SERVICE_ROLE_KEY; return url && key ? { url: url.replace(/\/$/, ''), key } : null; }
export function listFiles(dir) { const out = []; const walk = (d) => { for (const n of readdirSync(d)) { const f = join(d, n); statSync(f).isDirectory() ? walk(f) : out.push(f); } }; walk(dir); return out; }
async function uploadAll(dir) {
  const env = storageEnv(); if (!env) return console.log('  (images not uploaded: set SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY to upload)');
  const files = listFiles(dir); let done = 0, bytes = 0; const queue = [...files];
  const worker = async () => { for (let f; (f = queue.pop());) { const path = relative(dir, f).split('\\').join('/'); const buf = readFileSync(f); if (buf.length > 150 * 1024) throw new Error(`${path} is over 150 KB`);
    const r = await fetch(`${env.url}/storage/v1/object/public-media/${path}`, { method: 'POST', headers: { Authorization: `Bearer ${env.key}`, apikey: env.key, 'Content-Type': 'image/png', 'x-upsert': 'true' }, body: buf });
    if (!r.ok) throw new Error(`upload failed for ${path}: HTTP ${r.status}`); done++; bytes += buf.length; } };
  await Promise.all(Array.from({ length: 8 }, worker)); console.log(`  uploaded ${done} images, ${(bytes / 1048576).toFixed(2)} MB`);
}
async function removeDemoFiles() {
  const env = storageEnv(); if (!env) return console.log('  (demo image files not removed: set SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY, or delete the demo/ folder in Storage > public-media)');
  for (const sub of ['demo/avatars', 'demo/logos', 'demo/content']) { for (;;) {
    const l = await fetch(`${env.url}/storage/v1/object/list/public-media`, { method: 'POST', headers: { Authorization: `Bearer ${env.key}`, apikey: env.key, 'Content-Type': 'application/json' }, body: JSON.stringify({ prefix: sub, limit: 100 }) });
    if (!l.ok) throw new Error(`list failed: HTTP ${l.status}`); const items = (await l.json()).filter((x) => x.name); if (!items.length) break;
    const d = await fetch(`${env.url}/storage/v1/object/public-media`, { method: 'DELETE', headers: { Authorization: `Bearer ${env.key}`, apikey: env.key, 'Content-Type': 'application/json' }, body: JSON.stringify({ prefixes: items.map((x) => `${sub}/${x.name}`) }) });
    if (!d.ok) throw new Error(`delete failed: HTTP ${d.status}`); } }
  console.log('  demo image files removed from Storage');
}

// ---- command line
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) { // works on Windows, Mac and Linux
  const argv = process.argv.slice(2), flag = (n) => (argv.includes(n) ? argv[argv.indexOf(n) + 1] : undefined), cmd = argv[0] === 'wipe' ? 'wipe' : 'load';
  const url = flag('--db') || process.env.DATABASE_URL; if (!url) { console.error('Give the database address: --db "$DATABASE_URL" (Supabase > Project Settings > Database > Connection string). Keep it private.'); process.exit(1); }
  const LOCAL = /@(127\.0\.0\.1|localhost)[:/]/.test(url); // a database on this computer has no TLS
  const { default: pg } = await import('pg'); const c = new pg.Client({ connectionString: url, ssl: LOCAL ? false : { rejectUnauthorized: false } }); await c.connect();
  const exec = async (sql, p) => (await c.query(sql, p)).rows;
  try {
    if (cmd === 'wipe') { await refuseProduction(exec); await removeDemoFiles(); await c.query(readFileSync(new URL('./wipe-demo.sql', import.meta.url), 'utf8')); console.log('Demo data removed.'); }
    else {
      const read = (f) => (f && existsSync(f) ? readFileSync(f, 'utf8') : '');
      const imgDir = flag('--images'); const credits = existsSync('out/content-credits.json') ? JSON.parse(readFileSync('out/content-credits.json', 'utf8')) : [];
      const rep = await loadInto(exec, { scale: Number(flag('--scale') ?? 1), pricesCsv: read(flag('--prices') ?? 'data/real/prices.csv'), resultsCsv: read(flag('--results') ?? 'data/real/results.csv'), credits, contentImages: credits.map((x) => x.image_path) });
      if (imgDir) await uploadAll(imgDir);
      console.log(`Done. Database ${(rep.sizeBefore / 1048576).toFixed(0)} MB -> ${(rep.sizeAfter / 1048576).toFixed(0)} MB.`);
      if (rep.unknownSymbols.length) console.log('Symbols in your files that are not in the listed set (ignored):', rep.unknownSymbols.join(', '));
    }
  } finally { await c.end(); }
}
