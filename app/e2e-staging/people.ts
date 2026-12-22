import type { Page } from '@playwright/test';
import { readFileSync } from 'node:fs';
/** Ids written by scripts/staging/journeys.mjs, so detail screens open something real. */
export const world = JSON.parse(readFileSync(process.env.WORLD_OUT ?? '/tmp/world.json', 'utf8')) as Record<'co' | 'ev' | 'freeEv' | 'round' | 'job' | 'cm' | 'po' | 'idea' | 'inv', string> & { ids: Record<string, string> };
const BASE = 'http://127.0.0.1:8100', PASS = 'Staging-Pass-1';
const post = async (path: string, body: unknown) => (await fetch(BASE + path, { method: 'POST', headers: { 'content-type': 'application/json', apikey: 'staging' }, body: JSON.stringify(body) })).json();
/** Signs a staging person in the way the app stores it, and skips the opening animation. */
export async function signIn(page: Page, who: string, mode?: string) {
  const s = who === 'guest' ? await post('/auth/v1/signup', { data: { full_name: 'Guest Person' } }) : await post('/auth/v1/token?grant_type=password', who.includes('@') ? { email: who, password: readFileSync('/tmp/t50-password', 'utf8').trim() } : { email: `${who}@staging.test`, password: PASS });
  if (!s.access_token) throw new Error('staging sign-in failed for ' + who);
  await page.addInitScript(({ s: x, m }) => { localStorage.setItem('sb-127-auth-token', JSON.stringify(x)); sessionStorage.setItem('dedro.introSeen', '1'); if (m) localStorage.setItem('dedro.mode', m); }, { s, m: mode });
  await page.route(/https:\/\/(challenges\.cloudflare|accounts\.google|fonts\.g|android\.clients).*/, (r) => r.abort());
  return s as { access_token: string; user: { id: string } };
}
