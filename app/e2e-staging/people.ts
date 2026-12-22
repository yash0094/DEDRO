import type { Page } from '@playwright/test';
import { readFileSync } from 'node:fs';
/** Ids written by scripts/staging/journeys.mjs, so detail screens open something real. */
export const world = JSON.parse(readFileSync(process.env.WORLD_OUT ?? '/tmp/world.json', 'utf8')) as Record<'co' | 'ev' | 'freeEv' | 'round' | 'job' | 'cm' | 'po' | 'idea' | 'inv', string> & { ids: Record<string, string> };
const BASE = 'http://127.0.0.1:8100', PASS = 'Staging-Pass-1';
import { code } from '../../scripts/staging/totp.mjs';
export const ADMIN_TOTP = 'JBSWY3DPEHPK3PXPJBSWY3DPEHPK3PXP';   // staging only, the same made-up secret as scripts/staging/people.mjs
export async function secondStep(s: { access_token: string; user: { factors?: { id: string; status: string }[] } }) {
  const f = s.user.factors!.find((x) => x.status === 'verified')!; const h = { 'content-type': 'application/json', apikey: 'staging', authorization: `Bearer ${s.access_token}` };
  const ch = await (await fetch(`${BASE}/auth/v1/factors/${f.id}/challenge`, { method: 'POST', headers: h, body: '{}' })).json();
  const v = await (await fetch(`${BASE}/auth/v1/factors/${f.id}/verify`, { method: 'POST', headers: h, body: JSON.stringify({ challenge_id: ch.id, code: code(ADMIN_TOTP) }) })).json();
  if (!v.access_token) throw new Error('second step failed: ' + JSON.stringify(v)); return v;
}
const post = async (path: string, body: unknown) => (await fetch(BASE + path, { method: 'POST', headers: { 'content-type': 'application/json', apikey: 'staging' }, body: JSON.stringify(body) })).json();
/** Signs a staging person in the way the app stores it, and skips the opening animation. */
export async function signIn(page: Page, who: string, mode?: string) {
  const s = who === 'guest' ? await post('/auth/v1/signup', { data: { full_name: 'Guest Person' } }) : await post('/auth/v1/token?grant_type=password', who.includes('@') ? { email: who, password: readFileSync('/tmp/t50-password', 'utf8').trim() } : { email: `${who}@staging.test`, password: PASS });
  if (!s.access_token) throw new Error('staging sign-in failed for ' + who);
  if (who === 'admin' && s.user?.factors?.some((f: { status: string }) => f.status === 'verified')) Object.assign(s, await secondStep(s));   // admins pass the second sign-in step (update 0016)
  await page.addInitScript(({ s: x, m }) => { localStorage.setItem('sb-127-auth-token', JSON.stringify(x)); sessionStorage.setItem('dedro.introSeen', '1'); if (m) localStorage.setItem('dedro.mode', m); }, { s, m: mode });
  await page.route(/https:\/\/(challenges\.cloudflare|accounts\.google|fonts\.g|android\.clients).*/, (r) => r.abort());
  return s as { access_token: string; user: { id: string } };
}
