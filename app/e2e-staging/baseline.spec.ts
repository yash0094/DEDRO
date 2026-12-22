import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { expect, test } from '@playwright/test';
import { signIn } from './people';
import { allRoutes } from './routes';

// The preservation baseline. Records, for every screen and every environment, the words people can press or read as labels
// (buttons, tabs, links, headings) and a picture. Later, BASELINE=compare reports any label that disappeared or changed.
//   BASELINE=record  npx playwright test -c playwright.staging.config.ts baseline
//   BASELINE=steady  npx playwright test -c playwright.staging.config.ts baseline   (on a fresh copy: keeps only labels seen both times; shuffled feeds drop out)
//   BASELINE=compare npx playwright test -c playwright.staging.config.ts baseline
const MODE = process.env.BASELINE ?? 'record', DIR = `${__dirname}/baseline`, SHOTS = process.env.BASELINE_SHOTS ?? '/home/claude/baseline-shots';
const WHO: [string, string, string][] = [['member', 'member', 'user'], ['investor', 'investor', 'investor'], ['founder', 'founder', 'founder'], ['admin', 'admin', 'user']];
const tidy = (s: string) => s.replace(/\s+/g, ' ').replace(/[+−-]?\d[\d,.:%₹]*/g, '#').trim().slice(0, 80);
const isData = (s: string) => s.includes('·') && s.includes('#');            // a row of data (a date, an amount): not a label
test.describe.configure({ mode: 'parallel' });
for (const [file, who, mode] of WHO) test(`${MODE} ${file}`, async ({ page }) => {
  test.setTimeout(900_000); await signIn(page, who, mode); mkdirSync(DIR, { recursive: true }); mkdirSync(`${SHOTS}/${file}`, { recursive: true });
  const out: Record<string, string[]> = {};
  for (const r of allRoutes()) {
    if (/sign-in|welcome|reset-password|onboarding|accept-terms/.test(r)) continue;
    await page.goto(r); await page.waitForLoadState('networkidle').catch(() => {});
    const read = () => page.evaluate(() => {
      const pick = (sel: string, kind: string) => Array.from(document.querySelectorAll(sel)).filter((e) => (e as HTMLElement).offsetParent !== null).map((e) => `${kind}: ${(e.getAttribute('aria-label') || (e as HTMLElement).innerText || '').trim()}`);
      return [...pick('[role=button]', 'button'), ...pick('[role=tab]', 'tab'), ...pick('a[href], [role=link]', 'link'), ...pick('[role=heading], h1, h2, h3', 'heading')];
    });
    let labels = await read();                                       // slow screens: wait until the labels stop changing (at most 10 s)
    for (let i = 0; i < 14; i++) { await page.waitForTimeout(700); const again = await read(); if (again.length === labels.length && i > 0) break; labels = again; }
    const key = r.replace(/[0-9a-f]{8}-[0-9a-f-]{27}/g, ':id');
    out[key] = [...new Set(labels.map(tidy).filter((x) => x.length > 8 && !isData(x)))].sort();
    if (MODE === 'record') await page.screenshot({ path: `${SHOTS}/${file}/${key.replace(/\//g, '_') || 'home'}.png`, fullPage: false });
  }
  if (MODE === 'record') { writeFileSync(`${DIR}/${file}.json`, JSON.stringify(out, null, 1)); return; }
  const was = JSON.parse(readFileSync(`${DIR}/${file}.json`, 'utf8')) as Record<string, string[]>; const lost: string[] = [];
  if (MODE === 'steady') { for (const k of Object.keys(was)) { const now = new Set(out[k] ?? []); was[k] = was[k].filter((x) => now.has(x)); } writeFileSync(`${DIR}/${file}.json`, JSON.stringify(was, null, 1)); return; }
  for (const [k, l] of Object.entries(was)) { if (!out[k]) { lost.push(`${k}: whole screen missing`); continue; } const now = new Set(out[k]); for (const x of l) if (!now.has(x)) lost.push(`${k}: ${x}`); }
  writeFileSync(`/tmp/baseline-${file}.txt`, lost.join('\n'));
  expect(lost, `labels that existed in the baseline and are gone now (${file})`).toEqual([]);
});
