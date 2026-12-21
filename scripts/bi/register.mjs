// Reads the official company register file that YOU downloaded from data.gov.in ("Company Master Data", Karnataka) and keeps the Bengaluru companies registered 2021 to 2026.
//   node scripts/bi/register.mjs karnataka.csv --as-of 2023-11-03                 writes registered_companies.csv, .rejected.csv and .sql next to the data files
//   DATABASE_URL=... node scripts/bi/register.mjs karnataka.csv --as-of 2023-11-03 --load     also loads them (as "pending": an admin still approves)
// Run it as often as you like: a CIN is never added twice, and nothing an admin decided is changed.
import { readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { csv, fromRegister, parseCsv } from './lib.mjs';
const [file] = process.argv.slice(2), arg = (n) => (process.argv.includes(n) ? process.argv[process.argv.indexOf(n) + 1] : undefined), asOf = arg('--as-of');
if (!file || !/^\d{4}-\d{2}-\d{2}$/.test(asOf ?? '')) { console.log('Use: node scripts/bi/register.mjs <file.csv> --as-of YYYY-MM-DD [--load]\nThe date is the day the file describes (the data.gov.in page says it).'); process.exit(2); }
const SRC = 'https://www.data.gov.in/resource/registrars-companies-roc-wise-company-master-data', rows = parseCsv(readFileSync(file, 'utf8')), { ok, bad } = fromRegister(rows, SRC, asOf), OUT = new URL('../../DEDRO_BENGALURU_BUSINESS_INTELLIGENCE/', import.meta.url);
const why = bad.reduce((a, b) => ((a[b.reason] = (a[b.reason] ?? 0) + 1), a), {}); console.log(`Read ${rows.length} lines. Kept ${ok.length}. Left out ${bad.length}:`, why); if (!ok.length) process.exit(1);
const cols = Object.keys(ok[0]); writeFileSync(new URL('registered_companies.csv', OUT), csv(cols, ok)); writeFileSync(new URL('registered_companies.rejected.csv', OUT), csv(['record', 'reason'], bad)); console.log('Saved registered_companies.csv and registered_companies.rejected.csv');
if (process.argv.includes('--load')) {
  const url = process.env.DATABASE_URL; if (!url) { console.log('Set DATABASE_URL first.'); process.exit(2); }
  const pg = createRequire(new URL('../demo/package.json', import.meta.url))('pg'), c = new pg.Client({ connectionString: url, ssl: /@(127\.0\.0\.1|localhost)[:/]/.test(url) ? false : { rejectUnauthorized: false } }); await c.connect();
  try { await c.query('begin'); let n = 0; for (let i = 0; i < ok.length; i += 1000) n += (await c.query(`insert into public.bi_companies (${cols.join(', ')}) select ${cols.map((k) => 'x.' + k).join(', ')} from jsonb_populate_recordset(null::public.bi_companies, $1::jsonb) x on conflict do nothing`, [JSON.stringify(ok.slice(i, i + 1000))])).rowCount;
    await c.query(`insert into public.bi_import_logs (source, collected_on, records_found, imported, rejected, needs_review, duplicates, errors) values ($1, $2, $3, $4, $5, $4, $6, $7)`, ['Company Master Data (data.gov.in)', asOf, rows.length, n, bad.length, ok.length - n, JSON.stringify(why).slice(0, 900)]); await c.query('commit'); console.log(`Loaded ${n} new companies (${ok.length - n} were already there).`);
  } catch (e) { await c.query('rollback').catch(() => {}); console.error('Stopped, nothing was changed:', e.message); process.exitCode = 1; } finally { await c.end(); }
}
