// Makes the staging test accounts (staging only, on this computer). Password for all: Staging-Pass-1
// guest is made by the app itself. Run after up.sh:  node scripts/staging/people.mjs
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { code } from './totp.mjs';
const pg = createRequire(join(dirname(fileURLToPath(import.meta.url)), '../demo/package.json'))('pg');
export const BASE = process.env.STAGING_URL ?? 'http://127.0.0.1:8100', PASS = 'Staging-Pass-1';
export const db = new pg.Pool({ connectionString: `postgres://postgres@127.0.0.1:${process.env.STAGING_PG_PORT ?? 55432}/dedro`, max: 4 });
export const post = async (path, body, token) => { const r = await fetch(BASE + path, { method: 'POST', headers: { 'content-type': 'application/json', apikey: 'staging', ...(token ? { authorization: `Bearer ${token}` } : {}) }, body: JSON.stringify(body) }); const t = await r.text(); let j; try { j = JSON.parse(t); } catch { j = t; } return { status: r.status, body: j }; };
export const PEOPLE = { member: 'Meera Joshi', member2: 'Karan Shah', investor: 'Ishaan Verma', founder: 'Farah Khan', founder2: 'Dev Patel', admin: 'Anita Admin' };
// Staging only: the staging admin's authenticator app. A made-up test secret, never used outside the private staging copy.
export const ADMIN_TOTP = 'JBSWY3DPEHPK3PXPJBSWY3DPEHPK3PXP';
/** The second sign-in step, the way the app does it: ask for a challenge, answer with the 6-digit code. Returns the stronger (aal2) sign-in. */
export async function secondStep(s, secret = ADMIN_TOTP) {
  const f = s.user.factors?.find((x) => x.status === 'verified'); if (!f) return s;
  const ch = await post(`/auth/v1/factors/${f.id}/challenge`, {}, s.access_token); const v = await post(`/auth/v1/factors/${f.id}/verify`, { challenge_id: ch.body.id, code: code(secret) }, s.access_token);
  if (v.status !== 200) throw new Error('second step failed: ' + JSON.stringify(v.body)); return v.body;
}
export async function login(who) { const r = await post('/auth/v1/token?grant_type=password', { email: `${who}@staging.test`, password: PASS }); if (r.status !== 200) throw new Error(`cannot sign in ${who}: ${JSON.stringify(r.body)}`); return who === 'admin' ? secondStep(r.body) : r.body; }
export async function makePeople() {
  const out = {};
  for (const [who, name] of Object.entries(PEOPLE)) {
    let r = await post('/auth/v1/signup', { email: `${who}@staging.test`, password: PASS, data: { full_name: name } });
    if (r.status === 422) r = { status: 200, body: await login(who) };
    const id = r.body.user.id; out[who] = { id, token: r.body.access_token };
    const type = who.startsWith('founder') ? 'founder' : who === 'investor' ? 'investor' : 'user';
    await db.query(`update public.profiles set username = $2, account_type = $3, location = 'Bengaluru', headline = $4, role = case when $5 then 'admin' else role end where id = $1`, [id, `stg_${who}`, type, `Staging ${who}`, who === 'admin']);
    await post('/rest/v1/rpc/accept_terms', { v: '2026-12c' }, r.body.access_token); await post('/rest/v1/rpc/confirm_adult', {}, r.body.access_token);
    if (who === 'admin') {   // admins need the second sign-in step since update 0016 (older databases have no such table: then nothing happens)
      await db.query(`insert into auth.mfa_factors (user_id, friendly_name, factor_type, status, secret) select $1, 'Staging phone', 'totp', 'verified', $2 where not exists (select 1 from auth.mfa_factors where user_id = $1 and status = 'verified')`, [id, ADMIN_TOTP]).catch(() => {});
      out[who].token = (await login('admin')).access_token;
    }
  }
  return out;
}
if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) { const p = await makePeople(); for (const [k, v] of Object.entries(p)) console.log(k, v.id); await db.end(); }
