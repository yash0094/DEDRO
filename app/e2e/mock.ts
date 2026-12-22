import { readFileSync } from 'node:fs';
import { join } from 'node:path';
// A pretend Supabase for the screen tests. It answers every request from memory and records the function calls (rpc) the app makes.
// This checks what the SCREENS do (what they show, what they send). It cannot check the real database: supabase/tests does that.
import type { Page, Route } from '@playwright/test';

export const UID = '11111111-1111-1111-1111-111111111111';
export type Call = { fn: string; body: Record<string, unknown> };
export type Write = { table: string; method: string; body: unknown };
export type Opts = {
  profile?: Record<string, unknown>;
  guest?: boolean;
  owner?: boolean;                                  // is the signed-in person the owner of the company
  rpc?: Record<string, (body: Record<string, unknown>) => unknown>;
  tables?: Record<string, unknown[]>;
  withPledge?: boolean;
  missing?: string[];                               // tables that do not exist yet (the database update has not been run)
};
const CO = { id: 'c1', name: 'Atlas Innovations', tagline: 'Energy storage', logo_path: null, verified: true, status: 'approved', city: 'Bengaluru', industry: 'Energy', stage: 'series-a', team_size: 10, owner_id: 'u2', description: 'Energy storage', website: '', created_at: '2026-12-11T10:00:00Z' };
const PROFILE = { id: UID, full_name: 'Aarav Menon', username: 'aarav', headline: '', bio: '', location: 'Bengaluru', website: '', linkedin: '', x_handle: '', skills: [], open_to: [], avatar_path: null, cover_path: null,
  role: 'user', plan: 'free', created_at: new Date(Date.now() - 2 * 86400000).toISOString(), account_type: 'investor', kyc_verified: true, terms_accepted_at: '2026-12-20T00:00:00Z', terms_version: '2026-12c', adult_confirmed_at: '2026-12-21T00:00:00Z', show_investor_count: false };
const WALLET = { open: true, balance: 50000000, holder: 'Aarav Menon', frozen: false, added_month: 0, sent_today: 0, limits: { add_once: 100000, add_month: 500000, send_day: 200000, balance_max: 2500000, withdraw_once: 200000 } };
const EVENT = { id: 'e1', title: 'Fintech pitch night', starts_at: new Date(Date.now() + 7 * 86400000).toISOString(), venue: 'Koramangala', online: false, kind: 'event', description: 'Five founders pitch.', recap: '', recording_url: '', capacity: 80, created_by: 'u2', cover_path: null, price_rupees: 500 };
const CAMP = { id: 'k1', company_id: 'c1', title: 'Seed round', summary: 'Scaling storage.', target_rupees: 5000000, min_ticket: 10000, closes_on: '2027-02-01', status: 'open', created_at: '2026-12-10T00:00:00Z', company: CO };
const WALLETS = [{ user_id: 'u2', holder_name: 'Priya Raman', username: 'priya', balance_paise: 12500000, frozen: false, created_at: '2026-12-02T00:00:00Z' }];

export async function mockBackend(page: Page, o: Opts = {}) {
  const calls: Call[] = [];
  const writes: Write[] = [];
  const profile = { ...PROFILE, ...(o.profile ?? {}) };
  const user = { id: UID, aud: 'authenticated', role: 'authenticated', email: 'demo@example.com', is_anonymous: !!o.guest, app_metadata: {}, user_metadata: { full_name: 'Aarav Menon' }, created_at: '2026-12-01T00:00:00Z' };
  const now = Math.floor(Date.now() / 1000);
  const sess = { access_token: 'x.eyJzdWIiOiIxMTExIn0.x', token_type: 'bearer', expires_in: 86400, expires_at: now + 86400, refresh_token: 'r', user };
  const tables: Record<string, unknown[]> = {
    profiles: [profile], events: [EVENT], campaigns: [CAMP], companies: [CO], posts: [], notifications: [], wallet_entries: [], ideas: [], stories: [], jobs: [], investments: [],
    campaign_interests: o.withPledge ? [{ amount_rupees: 10000, settled: 'held' }] : [], registrations: [], ...(o.tables ?? {}),
  };
  const rpcDefault: Record<string, (b: Record<string, unknown>) => unknown> = {
    wallet_status: () => WALLET, event_seats: () => 12, campaign_progress: () => [{ interested: 1250000, investors: 4 }],
    admin_wallets: () => WALLETS, admin_usage: () => ({ db_bytes: 1e8, storage_bytes: 1e8, db_limit: 524288000, storage_limit: 1073741824, members: 12 }),
    admin_wallet_entries: () => [], accept_terms: () => 'ok', confirm_adult: () => 'ok', investor_count: () => null, profile_counts: () => ({ posts: 3, network: 7, connected: 4 }), export_my_data: () => ({ profile: { id: UID } }), purge_old_data: () => ({ old_guest_accounts: 2, old_read_notifications: 0, old_closed_tickets: 0, old_screen_time_days: 0 }), book_event: () => 'ok', pledge_campaign: () => 'ok', admin_reset_wallet: () => 'ok', kyc_requests: () => [],
  };
  await page.addInitScript(({ s, guest }) => {
    localStorage.setItem('sb-placeholder-auth-token', JSON.stringify(s));
    sessionStorage.setItem('dedro.introSeen', '1');
  }, { s: sess, guest: !!o.guest });
  await page.route(/https:\/\/(challenges\.cloudflare|accounts\.google|fonts\.g|android\.clients).*/, (r) => r.abort());
  await page.route(/https:\/\/placeholder\.supabase\.co\/.*/, async (r: Route) => {
    const req = r.request(), u = req.url();
    if (u.includes('/auth/v1/user')) return r.fulfill({ json: user });
    if (u.includes('/auth/v1/')) return r.fulfill({ json: sess });
    if (u.includes('/storage/v1/object/public/motion-media/')) {
      const buf = readFileSync(join(__dirname, 'fixture.mp4')); const rg = (req.headers()['range'] ?? '').match(/bytes=(\d+)-(\d*)/);
      if (rg) { const a = +rg[1], b = rg[2] ? +rg[2] : buf.length - 1; return r.fulfill({ status: 206, body: buf.subarray(a, b + 1), headers: { 'content-type': 'video/mp4', 'accept-ranges': 'bytes', 'content-range': `bytes ${a}-${b}/${buf.length}` } }); }
      return r.fulfill({ status: 200, body: buf, headers: { 'content-type': 'video/mp4', 'accept-ranges': 'bytes' } });
    }
    if (u.includes('/storage/')) return r.fulfill({ status: 404, body: '' });
    if (u.includes('/functions/')) return r.fulfill({ json: { reply: 'ok' } });
    const rp = u.match(/\/rest\/v1\/rpc\/([a-z_]+)/);
    if (rp) {
      const body = (req.postDataJSON() ?? {}) as Record<string, unknown>;
      calls.push({ fn: rp[1], body });
      const h = o.rpc?.[rp[1]] ?? rpcDefault[rp[1]];
      return r.fulfill({ json: h ? h(body) : null });
    }
    const t = u.match(/\/rest\/v1\/([a-z_]+)/)?.[1] ?? '';
    if (o.missing?.includes(t)) return r.fulfill({ status: 404, json: { code: 'PGRST205', message: `Could not find the table 'public.${t}' in the schema cache`, details: null, hint: null } });
    const single = (req.headers()['accept'] ?? '').includes('vnd.pgrst.object');
    let data = (tables[t] ?? []) as Record<string, unknown>[];
    const id = u.match(/[?&]id=eq\.([\w-]+)/)?.[1];
    if (id) data = data.filter((x) => x.id === id);
    if (t === 'companies' && u.includes('owner_id=eq.')) data = o.owner ? [CO] : [];
    if (['POST', 'PATCH', 'DELETE'].includes(req.method())) {
      let body: unknown = null; try { body = req.postDataJSON(); } catch { body = null; }
      writes.push({ table: t, method: req.method(), body });
      const made = body && typeof body === 'object' && !Array.isArray(body) ? { id: `new-${t}`, ...(body as object) } : { id: `new-${t}` };
      return r.fulfill({ json: single ? made : [], headers: { 'content-range': '0-0/0' } });
    }
    if (single) return r.fulfill({ json: data[0] ?? null, headers: { 'content-range': '0-0/1' } });
    return r.fulfill({ json: data, headers: { 'content-range': `0-0/${data.length}` } });
  });
  return { calls, writes, wrote: (table: string, method?: string) => writes.filter((w) => w.table === table && (!method || w.method === method)), count: (fn: string) => calls.filter((c) => c.fn === fn).length, last: (fn: string) => [...calls].reverse().find((c) => c.fn === fn) };
}
