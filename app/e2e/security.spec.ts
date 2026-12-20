import { expect, test } from '@playwright/test';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { mockBackend } from './mock';

// Website attacks. The pretend backend returns hostile text (scripts, broken HTML) and the tests check nothing runs.
const XSS = `<img src=x onerror="window.__xss=1"><script>window.__xss=1</script>`;

async function watch(page: import('@playwright/test').Page) {
  const bad: string[] = [];
  page.on('console', (m) => { if (/Content Security Policy|Refused to/i.test(m.text())) bad.push(m.text()); });
  page.on('pageerror', (e) => bad.push('pageerror: ' + e.message));
  return bad;
}

test('A02: the site sends every security header (same values as the live site)', async ({ request }) => {
  const h = (await request.get('/')).headers();
  expect(h['content-security-policy']).toContain("default-src 'self'");
  expect(h['content-security-policy']).toContain("frame-ancestors 'none'");
  expect(h['content-security-policy']).toContain("object-src 'none'");
  expect(h['x-frame-options']).toBe('DENY');
  expect(h['x-content-type-options']).toBe('nosniff');
  expect(h['strict-transport-security']).toContain('max-age=31536000');
  expect(h['referrer-policy']).toBe('strict-origin-when-cross-origin');
});

test('A02: the security policy does not break the app (no blocked scripts, styles, images or calls on main pages)', async ({ page }) => {
  const bad = await watch(page);
  await mockBackend(page, { owner: true });
  for (const r of ['/', '/event/e1', '/campaign/k1', '/company/c1', '/wallet', '/reports', '/accept-terms']) { await page.goto(r); await page.waitForTimeout(600); }
  expect(bad).toEqual([]);
});

test('A05: scripts typed into a name, company and event title are shown as plain text and never run', async ({ page }) => {
  await mockBackend(page, { profile: { full_name: XSS, headline: XSS, bio: XSS }, tables: {
    events: [{ id: 'e1', title: XSS, starts_at: new Date(Date.now() + 864e5).toISOString(), venue: XSS, online: false, kind: 'event', description: XSS, recap: '', recording_url: '', capacity: 80, created_by: 'u2', cover_path: null, price_rupees: 0 }],
    companies: [{ id: 'c1', name: XSS, tagline: XSS, logo_path: null, verified: true, status: 'approved', city: XSS, industry: XSS, stage: 'seed', team_size: 1, owner_id: 'u2', description: XSS, website: '', created_at: '2026-12-11T10:00:00Z' }],
    posts: [{ id: 'p1', author_id: 'u2', body: XSS, created_at: new Date().toISOString() }],
  } });
  for (const r of ['/', '/event/e1', '/company/c1', '/profile']) { await page.goto(r); await page.waitForTimeout(500); }
  expect(await page.evaluate(() => (window as unknown as { __xss?: number }).__xss)).toBeUndefined();
  expect(await page.locator('img[onerror], script:not([src])').count()).toBe(0);
});

test('A05: hostile text in the address bar never runs and never becomes a redirect', async ({ page }) => {
  await mockBackend(page);
  const bad = await watch(page);
  for (const u of [`/event/${encodeURIComponent('"><img src=x onerror=window.__xss=1>')}`, '/company/%3Cscript%3Ewindow.__xss%3D1%3C%2Fscript%3E', '/?next=https://evil.example&redirect=//evil.example', '/%2f%2fevil.example', '/javascript:alert(1)', '/..%2f..%2fetc/passwd']) {
    await page.goto(u).catch(() => {}); await page.waitForTimeout(300);
    expect(new URL(page.url()).origin).toBe('http://127.0.0.1:8099');
  }
  expect(await page.evaluate(() => (window as unknown as { __xss?: number }).__xss)).toBeUndefined();
  expect(bad.filter((b) => b.startsWith('pageerror') && /Cannot|undefined/.test(b)).length).toBeLessThan(6);
});

test('A01: another site cannot put DEDRO inside a hidden frame (clickjacking)', async ({ page }) => {
  await mockBackend(page);
  await page.goto('/accept-terms'); await page.waitForTimeout(300);
  const framed = await page.evaluate(() => new Promise<string>((res) => {
    const f = document.createElement('iframe'); f.src = '/'; f.onload = () => { try { res(f.contentDocument?.body?.innerText ?? 'blocked'); } catch { res('blocked'); } }; f.onerror = () => res('blocked'); document.body.appendChild(f); setTimeout(() => res('blocked'), 3000);
  }));
  expect(framed === 'blocked' || framed === '').toBe(true);
});

test('A02/A04: the shipped website has no secret keys, no source maps and no debug servers', async () => {
  const files: string[] = []; const walk = (d: string) => { for (const f of readdirSync(d)) { const p = join(d, f); statSync(p).isDirectory() ? walk(p) : files.push(p); } };
  walk('dist-e2e');
  expect(files.filter((f) => f.endsWith('.map'))).toEqual([]);
  const text = files.filter((f) => /\.(js|html|json)$/.test(f)).map((f) => readFileSync(f, 'utf8')).join('\n');
  for (const [name, re] of [['service role key', new RegExp('service' + '_role', 'i')], ['Google/Gemini key', /AIza[0-9A-Za-z_-]{30,}/], ['Razorpay/Stripe secret', /(rzp_live_|sk_live_|rzp_test_[A-Za-z0-9]{10,}secret)/], ['Supabase secret key', /sb_secret_[A-Za-z0-9_-]{20,}/], ['private key', /-----BEGIN [A-Z ]*PRIVATE KEY-----/], ['Turnstile secret', /0x4AAAAAA[A-Za-z0-9_-]{20,}.*secret/i]] as const)
    expect(re.test(text), `${name} found in the shipped website`).toBe(false);
});

test('A05: the policy really blocks an injected inline script and a script from another site', async ({ page }) => {
  await mockBackend(page);
  await page.goto('/accept-terms');
  const ran = await page.evaluate(async () => {
    const s = document.createElement('script'); s.textContent = 'window.__inline = 1'; document.body.appendChild(s);
    const e = document.createElement('script'); e.src = 'https://evil.example/x.js'; document.body.appendChild(e);
    await new Promise((r) => setTimeout(r, 500));
    return (window as unknown as { __inline?: number }).__inline ?? 'blocked';
  });
  expect(ran).toBe('blocked');
});
