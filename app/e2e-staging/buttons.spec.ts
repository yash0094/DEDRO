import { expect, test } from '@playwright/test';
import { appendFileSync, mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { signIn } from './people';
import { allRoutes } from './routes';

// Presses every button, tab, switch and link of every screen once, as four kinds of people, on the staging copy.
// After each press the app must still be alive: no crash, no blank or "not found" page, no broken text, no server error.
// Run by hand (about 40 minutes): BUTTONS=1 OUT=/tmp/buttons npx playwright test -c playwright.staging.config.ts buttons
test.describe.configure({ mode: 'parallel' });
const BROKEN = /\bundefined\b|\bNaN\b|\[object Object\]|Invalid Date|Unmatched Route|This screen had a problem|This screen does not exist/;
const SEL = '[role=button],[role=tab],[role=switch],[role=link],[role=checkbox],[role=radio],a[href]';
for (const [who, mode] of [['member', 'user'], ['investor', 'investor'], ['founder', 'founder'], ['admin', 'user']] as const) {
  test(`every button: ${who}`, async ({ page }) => {
    test.skip(!process.env.BUTTONS, 'long run, by hand'); test.setTimeout(3600000);
    const out = process.env.OUT ?? '/tmp/buttons'; mkdirSync(out, { recursive: true }); const file = join(out, `${who}.txt`); writeFileSync(file, '');
    const bad: string[] = []; let now = '', pressed = 0; const seen = new Map<string, number>();
    const note = (s: string) => { bad.push(s); appendFileSync(file, `BAD ${s}\n`); };
    page.on('pageerror', (e) => note(`${now}: crash: ${e.message.slice(0, 160)}`));
    page.on('response', async (x) => { const u = x.url(); if (u.includes('/rest/v1/') && (x.status() >= 500 || x.status() === 404)) note(`${now}: API ${x.status()} ${decodeURIComponent(u.split('/rest/v1/')[1]).slice(0, 90)} ${(await x.text().catch(() => '')).slice(0, 120)}`); });
    page.on('dialog', (d) => d.dismiss().catch(() => {})); page.context().on('page', (p) => { if (p !== page) p.close().catch(() => {}); });
    await page.setViewportSize({ width: 390, height: 844 }); await signIn(page, who, mode);
    const open = async (r: string) => { await page.goto(r); await page.waitForLoadState('networkidle', { timeout: 1200 }).catch(() => {}); await page.waitForTimeout(100); };
    for (const r of allRoutes()) {
      if (['/sign-in', '/welcome'].includes(r)) continue;
      now = r; await open(r);
      const names = await page.locator(SEL).evaluateAll((els) => els.map((e) => { const b = (e as HTMLElement).getBoundingClientRect(); return b.width && b.height ? (e.getAttribute('aria-label') || (e as HTMLElement).innerText || '').trim().slice(0, 60) : ''; }));
      let dirty = false, here = 0; const count = names.length, start = page.url();
      for (let i = 0; i < names.length; i++) {
        const n = names[i]; if (!n) continue; const key = n.replace(/[\d,.]+/g, '#').split(/\s+/).slice(0, 3).join(' '); if (seen.has(key) || here >= 40) continue; seen.set(key, 1); here++;     // the header, the bottom bar and repeated rows are the same everywhere: once is enough
        now = `${r} > "${n.replace(/\n/g, ' ')}"`; if (dirty) { await open(r); dirty = false; }
        const el = page.locator(SEL).nth(i); try { await el.click({ timeout: 1200 }); } catch { dirty = true; continue; } pressed++; await page.waitForTimeout(400); dirty = page.url() !== start || (await page.locator(SEL).count().catch(() => -1)) !== count;
        const t = await page.evaluate(() => document.body.innerText).catch(() => 'navigating to another page'); const m = t.match(BROKEN);
        if (m) note(`${now}: broken text: ${t.slice(Math.max(0, (m.index ?? 0) - 50), (m.index ?? 0) + 60).replace(/\n/g, ' / ')}`); if (t.trim().length < 15 && !page.url().startsWith('about:')) note(`${now}: blank page after the press`);
      }
      appendFileSync(file, `ok ${r} (${pressed} pressed so far)\n`);
    }
    appendFileSync(file, `DONE pressed ${pressed}, problems ${bad.length}\n`); expect(bad, bad.join('\n')).toEqual([]);
  });
}
