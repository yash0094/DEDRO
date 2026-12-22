import { expect, test, type Page } from '@playwright/test';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { signIn } from './people';
import { allRoutes } from './routes';

// Opens EVERY screen of the app as every kind of person and checks that it does not crash, does not show broken text
// ("undefined", "NaN", "[object Object]"), fits a small phone without sideways scrolling, and gives every button a name.
// The list of screens is read from the app folder, so a new screen is included by itself.
// T50=1 walks through as the made-up people of test batch T50 instead (a filled app shows different problems than an empty one).
const PEOPLE: [string, string, string | undefined][] = process.env.T50 ? [['T50 member', 'kavya.rao.t50@example.com', 'user'], ['T50 member with an unfinished profile', 'omkar.jadhav.t50@example.com', 'user'], ['T50 founder of two companies', 'kiran.shetty.t50@example.com', 'founder'], ['T50 investor', 'aditi.bose.t50@example.com', 'investor'], ['T50 everything', 'rohan.kamath.t50@example.com', 'investor'], ['T50 paused account', 'lalit.choudhary.t50@example.com', 'user']] : [
  ['guest', 'guest', undefined], ['member', 'member', 'user'], ['investor', 'investor', 'investor'], ['founder', 'founder', 'founder'], ['admin', 'admin', 'user'],
  ['new founder with nothing yet', 'founder2', 'founder'],
];
const BROKEN = /\bundefined\b|\bNaN\b|\[object Object\]|Invalid Date|₹null|\bnull\b/;

async function look(page: Page) {
  return page.evaluate(() => {
    const vis = (e: Element) => { const r = (e as HTMLElement).getBoundingClientRect(); const s = getComputedStyle(e as HTMLElement); return r.width > 0 && r.height > 0 && s.visibility !== 'hidden'; };
    const name = (e: Element) => (e.getAttribute('aria-label') || (e as HTMLElement).innerText || (e as HTMLInputElement).placeholder || '').trim();
    const pressable = Array.from(document.querySelectorAll('[role=button],button,a[href],[role=link],[role=tab],[role=switch]')).filter(vis);
    return { text: document.body.innerText, wide: document.documentElement.scrollWidth - document.documentElement.clientWidth,
      nameless: pressable.filter((e) => !name(e) && !e.querySelector('[aria-label]')).map((e) => (e as HTMLElement).outerHTML.slice(0, 160)), buttons: pressable.length };
  });
}

for (const [who, account, mode] of PEOPLE) {
  test(`every screen opens: ${who}`, async ({ page }) => {
    test.setTimeout(600000);
    const bad: string[] = [], table: string[] = [];
    let now = '';
    page.on('response', async (x) => { if (x.status() >= 400 && x.url().includes('/rest/v1/')) bad.push(`${now}: API ${x.status()} ${decodeURIComponent(x.url().split('/rest/v1/')[1]).slice(0, 110)} -> ${(await x.text().catch(() => '')).slice(0, 140)}`); });
    page.on('pageerror', (e) => bad.push(`${now}: crash: ${e.message.slice(0, 160)}`));
    // (the bulk demo data's pictures are not uploaded to staging; the app shows initials then)
    page.on('console', (m) => { if (m.type() === 'error' && !/net::ERR|challenges\.cloudflare/.test(m.text()) && !/public-media\/demo\//.test(m.location().url)) bad.push(`${now}: console: ${m.text().slice(0, 200)}`); });
    await page.setViewportSize({ width: 360, height: 740 });
    await signIn(page, account, mode);
    for (const r of allRoutes()) {
      now = r;
      await page.goto(r); await page.waitForLoadState('networkidle', { timeout: 4000 }).catch(() => {}); await page.waitForTimeout(300);
      const s = await look(page);
      const t = s.text.trim();
      if (t.length < 15) bad.push(`${r}: blank screen`);
      const m = t.match(BROKEN); if (m) bad.push(`${r}: broken text "${t.slice(Math.max(0, (m.index ?? 0) - 40), (m.index ?? 0) + 40).replace(/\n/g, ' / ')}"`);
      if (s.wide > 1) bad.push(`${r}: scrolls sideways by ${s.wide}px`);
      for (const n of s.nameless) bad.push(`${r}: button without a name: ${n}`);
      if (/Something went wrong|Unmatched Route|This screen does not exist/i.test(t)) bad.push(`${r}: error page: ${t.slice(0, 120).replace(/\n/g, ' / ')}`);
      table.push(`${r}\t${s.buttons}\t${t.length}`);
    }
    if (process.env.CRAWL_OUT) { mkdirSync(process.env.CRAWL_OUT, { recursive: true }); writeFileSync(join(process.env.CRAWL_OUT, who.replace(/\W+/g, '-') + '.txt'), [`screens ${table.length}`, ...table, '', ...bad].join('\n')); }
    expect(bad, bad.join('\n')).toEqual([]);
  });
}
