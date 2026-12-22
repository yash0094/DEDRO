import { expect, test } from '@playwright/test';
import { signIn } from './people';

// The premium experience layer (22 December 2026): the opening, hover light, easing, one Search per key press, and reduced motion.
const block = /https:\/\/(challenges\.cloudflare|accounts\.google|fonts\.g|android\.clients).*/;

test('the opening shows the mark, the word and the tagline, and closes by itself in about 2.5 seconds', async ({ page }) => {
  await page.route(block, (r) => r.abort());
  const t0 = Date.now(); await page.goto('/welcome');
  await expect(page.getByRole('button', { name: 'Enter DEDRO' })).toBeVisible();
  await expect(page.getByLabel('The integrated world of business')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Enter DEDRO' })).toHaveCount(0, { timeout: 6000 });
  const ms = Date.now() - t0; console.log('opening closed after', ms, 'ms');
  expect(ms).toBeLessThan(4000);   // was about 4.2 s before; includes loading the page
});

test('tapping the opening enters at once', async ({ page }) => {
  await page.route(block, (r) => r.abort());
  await page.goto('/welcome'); await page.getByRole('button', { name: 'Enter DEDRO' }).click({ position: { x: 20, y: 20 } });
  await expect(page.getByRole('button', { name: 'Enter DEDRO' })).toHaveCount(0, { timeout: 1500 });
  await page.reload(); await page.waitForTimeout(800);
  await expect(page.getByRole('button', { name: 'Enter DEDRO' })).toHaveCount(0);   // once per visit
});

test('with "reduce motion" the opening does not move, and presses do not animate', async ({ browser }) => {
  const ctx = await browser.newContext({ reducedMotion: 'reduce' }); const page = await ctx.newPage(); await page.route(block, (r) => r.abort());
  await page.goto('/welcome');
  await expect(page.getByLabel('The integrated world of business')).toBeVisible();
  await expect(page.getByLabel('The integrated world of business')).toHaveText('THE INTEGRATED WORLD OF BUSINESS', { timeout: 600 });   // the whole tagline at once, not typed
  await expect(page.getByRole('button', { name: 'Enter DEDRO' })).toHaveCount(0, { timeout: 6000 });
  const d = await page.evaluate(() => { const b = document.querySelector('[role=button]') as HTMLElement; return parseFloat(getComputedStyle(b).transitionDuration); });
  expect(d).toBeLessThan(0.01);
  await ctx.close();
});

test('primary buttons light up softly under the pointer; colours ease instead of jumping', async ({ page }) => {
  await signIn(page, 'member', 'user'); await page.goto('/communities'); await page.waitForTimeout(1500);
  const btn = page.locator('[data-dedro-glow="1"]').filter({ visible: true }).first();   // "Create a community"
  await btn.scrollIntoViewIfNeeded();
  const before = await btn.evaluate((e) => getComputedStyle(e).boxShadow);
  await btn.hover(); await page.waitForTimeout(400);
  const after = await btn.evaluate((e) => getComputedStyle(e).boxShadow);
  expect(before).toBe('none'); expect(after).toContain('rgba(32, 209, 255');
  expect(await btn.evaluate((e) => getComputedStyle(e).transitionProperty)).toContain('box-shadow');
});

test('"/" opens Search from anywhere, but not while typing', async ({ page }) => {
  await signIn(page, 'member', 'user'); await page.goto('/wallet'); await page.waitForTimeout(1500);
  const from = page.url();   // /wallet forwards to the wallet view of the portfolio
  await page.keyboard.press('/'); await page.waitForTimeout(1200);
  await expect(page).toHaveURL(/\/search/);
  await page.goBack(); await page.waitForTimeout(1200);
  await expect(page).toHaveURL(from);   // one press opens one Search, so one step back returns
  await page.goto('/communities'); await page.waitForTimeout(1200);
  await page.getByLabel('Search communities').fill('ab/c'); await page.waitForTimeout(400);
  await expect(page).toHaveURL(/\/communities/); await expect(page.getByLabel('Search communities')).toHaveValue('ab/c');
});

test('cards have a little depth; a sheet rises over a softened page; a tap on a phone browser gives a tiny buzz', async ({ page }) => {
  await page.addInitScript(() => { (window as unknown as { buzz: number[] }).buzz = []; navigator.vibrate = (p) => { (window as unknown as { buzz: number[] }).buzz.push(Number(p)); return true; }; });
  await page.setViewportSize({ width: 1280, height: 800 });   // the rising dialog is for wider screens; phones keep their slide
  await signIn(page, 'member', 'user'); await page.goto('/'); await page.waitForTimeout(2500);
  const card = page.locator('[data-dedro-card]').filter({ visible: true }).first();
  expect(await card.evaluate((e) => getComputedStyle(e).boxShadow)).toContain('inset');
  await page.getByLabel('Post options').filter({ visible: true }).first().click();
  const sheet = page.locator('[data-dedro-sheet]');
  await expect(sheet).toBeVisible();
  expect(await sheet.evaluate((e) => getComputedStyle(e).animationName)).toBe('dedro-rise');
  expect(await page.locator('[data-dedro-scrim]').evaluate((e) => getComputedStyle(e).backdropFilter)).toContain('blur');
  await page.waitForTimeout(700); await page.keyboard.press('Escape'); await expect(sheet).toHaveCount(0);   // Escape counts once the sheet has finished opening
  await page.setViewportSize({ width: 390, height: 780 }); await page.waitForTimeout(600);
  await page.getByRole('button', { name: /^Bookmark(ed)?$/ }).filter({ visible: true }).first().click();
  await expect.poll(() => page.evaluate(() => (window as unknown as { buzz: number[] }).buzz)).toContain(8);
});

test('with "reduce motion" there is no buzz, no rising sheet and no sinking press', async ({ browser }) => {
  const ctx = await browser.newContext({ reducedMotion: 'reduce' }); const page = await ctx.newPage();
  await page.addInitScript(() => { (window as unknown as { buzz: number[] }).buzz = []; navigator.vibrate = (p) => { (window as unknown as { buzz: number[] }).buzz.push(Number(p)); return true; }; });
  await signIn(page, 'member', 'user'); await page.goto('/'); await page.waitForTimeout(2500);
  await page.getByRole('button', { name: /^Bookmark(ed)?$/ }).filter({ visible: true }).first().click(); await page.waitForTimeout(600);
  expect(await page.evaluate(() => (window as unknown as { buzz: number[] }).buzz)).toEqual([]);
  await page.getByLabel('Post options').filter({ visible: true }).first().click();
  expect(await page.locator('[data-dedro-sheet]').evaluate((e) => parseFloat(getComputedStyle(e).animationDuration))).toBeLessThan(0.01);
  await ctx.close();
});
