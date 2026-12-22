// Makes the staging test accounts (staging only, on this computer). Password for all: Staging-Pass-1
// guest is made by the app itself. Run after up.sh:  node scripts/staging/people.mjs
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
const pg = createRequire(join(dirname(fileURLToPath(import.meta.url)), '../demo/package.json'))('pg');
export const BASE = process.env.STAGING_URL ?? 'http://127.0.0.1:8100', PASS = 'Staging-Pass-1';
export const db = new pg.Pool({ connectionString: `postgres://postgres@127.0.0.1:${process.env.STAGING_PG_PORT ?? 55432}/dedro`, max: 4 });
export const post = async (path, body, token) => { const r = await fetch(BASE + path, { method: 'POST', headers: { 'content-type': 'application/json', apikey: 'staging', ...(token ? { authorization: `Bearer ${token}` } : {}) }, body: JSON.stringify(body) }); const t = await r.text(); let j; try { j = JSON.parse(t); } catch { j = t; } return { status: r.status, body: j }; };
export const PEOPLE = { member: 'Meera Joshi', member2: 'Karan Shah', investor: 'Ishaan Verma', founder: 'Farah Khan', founder2: 'Dev Patel', admin: 'Anita Admin' };
export async function login(who) { const r = await post('/auth/v1/token?grant_type=password', { email: `${who}@staging.test`, password: PASS }); if (r.status !== 200) throw new Error(`cannot sign in ${who}: ${JSON.stringify(r.body)}`); return r.body; }
export async function makePeople() {
  const out = {};
  for (const [who, name] of Object.entries(PEOPLE)) {
    let r = await post('/auth/v1/signup', { email: `${who}@staging.test`, password: PASS, data: { full_name: name } });
    if (r.status === 422) r = { status: 200, body: await login(who) };
    const id = r.body.user.id; out[who] = { id, token: r.body.access_token };
    const type = who.startsWith('founder') ? 'founder' : who === 'investor' ? 'investor' : 'user';
    await db.query(`update public.profiles set username = $2, account_type = $3, location = 'Bengaluru', headline = $4, role = case when $5 then 'admin' else role end where id = $1`, [id, `stg_${who}`, type, `Staging ${who}`, who === 'admin']);
    await post('/rest/v1/rpc/accept_terms', { v: '2026-12c' }, r.body.access_token); await post('/rest/v1/rpc/confirm_adult', {}, r.body.access_token);
  }
  return out;
}
if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) { const p = await makePeople(); for (const [k, v] of Object.entries(p)) console.log(k, v.id); await db.end(); }
