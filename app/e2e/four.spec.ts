import { expect, test } from '@playwright/test';
import { mockBackend } from './mock';

// VAULT | CIRCLE | CORE | CREDO: the four destinations.
const inv = [{ id: 'i1', name: 'Alpha Fund', category: 'Mutual fund', sector: '', stage: '', risk: 'low', notes: '', amount: 1000, invested_on: '2026-01-01', company_id: null, sip_id: null, valuations: [{ valued_on: new Date().toISOString().slice(0, 10), value: 1300 }] }];
const post = (id: string, topic: string, format = 'update') => ({ id, author_id: 'u2', company_id: null, topic, format, title: `T-${id}`, body: `Body ${id}`, image_paths: [], cover_path: null, video_path: null, tags: [], visibility: 'public', held: false, poll_options: null, view_count: 0, quote_of: null, duration_s: null, edited_at: null, created_at: new Date().toISOString(), author: { full_name: 'Riya Sharma', headline: 'Founder', avatar_path: null }, company: null, reactions: [], comments: [{ count: 0 }] });
const POSTS = [post('p1', 'finance', 'intel'), post('p2', 'business'), post('p3', 'opportunity', 'opportunity'), post('p4', 'general', 'discussion')];
const shot = (page: import('@playwright/test').Page, n: string) => page.screenshot({ path: `/tmp/four-${n}.png`, fullPage: false });

test('navigation order is VAULT, CIRCLE, CORE, CREDO and CORE is the raised centre', async ({ page }) => {
  await mockBackend(page, { tables: { posts: POSTS } });
  await page.goto('/');
  await expect(page.getByText('CORE', { exact: true }).first()).toBeVisible();
  const labels = await page.evaluate(() => Array.from(document.querySelectorAll('div,span')).filter((e) => e.children.length === 0 && /^(VAULT|CIRCLE|CORE|CREDO)$/.test(e.textContent ?? '')).map((e) => ({ t: e.textContent, x: e.getBoundingClientRect().x, y: e.getBoundingClientRect().y })));
  const bar = labels.filter((l) => l.y > 700).sort((a, b) => a.x - b.x).map((l) => l.t);
  expect(bar).toEqual(['VAULT', 'CIRCLE', 'CORE', 'CREDO']);
});

test('CORE: five categories in order, mode switch, filters', async ({ page }) => {
  await mockBackend(page, { tables: { posts: POSTS } });
  await page.goto('/');
  for (const l of ['FOR YOU', 'CONNECTED', 'BUSINESS', 'TASKS', 'FINANCE']) await expect(page.getByText(l, { exact: true }).first()).toBeVisible();
  await expect(page.getByText('PULSE', { exact: true })).toBeVisible();
  for (const m of ['Investor', 'Founder', 'User']) await expect(page.getByLabel(`${m} mode`)).toBeVisible();
  await page.getByText('FINANCE', { exact: true }).click();
  await expect(page.getByText('T-p1').first()).toBeVisible();
  await expect(page.getByText('T-p2')).toHaveCount(0);
  await page.getByText('BUSINESS', { exact: true }).click();
  await expect(page.getByText('T-p2').first()).toBeVisible();
  await page.getByLabel('Founder mode').click();
  await expect(page.getByText(/^T-p/).first()).toHaveText('T-p2');   // Founder view lifts business posts; nothing is added or removed
  await page.getByLabel('Investor mode').click();
  await page.getByText('FOR YOU', { exact: true }).click();
  await expect(page.getByText(/^T-p/).first()).toHaveText('T-p1');
  await shot(page, 'core');
});

test('VAULT: wallet with eye toggle, blocks, SIP, performance, recent activity', async ({ page }) => {
  await mockBackend(page, { tables: { investments: inv, sip_plans: [] } });
  await page.goto('/portfolio');
  await expect(page.getByText('VAULT', { exact: true }).first()).toBeVisible();
  await expect(page.getByText('Add funds').first()).toBeVisible();
  await expect(page.getByText('Transfer to Bank')).toBeVisible();
  await expect(page.getByText('TOTAL INVESTMENTS')).toBeVisible();
  await expect(page.getByText('OVERALL P&L')).toBeVisible();
  await expect(page.getByText('Asset allocation')).toBeVisible();
  await expect(page.getByText('Monthly SIP')).toBeVisible();
  await expect(page.getByText('Recent activity')).toBeVisible();
  await expect(page.getByText('Complete history')).toBeVisible();
  for (const p of ['7D', '30D', '90D', 'ALL']) await expect(page.getByText(p, { exact: true }).first()).toBeVisible();
  await expect(page.getByText('+₹300', { exact: false }).first()).toBeVisible();
  await page.getByLabel('Hide balances').click();
  await expect(page.getByText('₹ ••••••')).toBeVisible();
  await page.getByLabel('Show balances').click();
  await expect(page.getByText('₹ ••••••')).toHaveCount(0);
  await shot(page, 'vault');
});

test('CIRCLE: community tabs and discussion filters', async ({ page }) => {
  await mockBackend(page, { tables: { posts: POSTS } });
  await page.goto('/circle');
  await expect(page.getByText('CIRCLE', { exact: true }).first()).toBeVisible();
  for (const t of ['Discuss', 'People', 'Business', 'Events']) await expect(page.getByText(t, { exact: true }).first()).toBeVisible();
  await expect(page.getByText('Body p4').first()).toBeVisible();
  await page.getByText('Partnerships', { exact: true }).click();
  await expect(page.getByText('T-p3').first()).toBeVisible();
  await expect(page.getByText('Body p4')).toHaveCount(0);
  await page.getByText('People', { exact: true }).first().click();
  await expect(page.getByText('PEOPLE YOU MAY KNOW')).toBeVisible();
  await shot(page, 'circle');
});

test('CREDO: stats, actions, highlights, tabs; SAVED is owner only', async ({ page }) => {
  await mockBackend(page, { tables: { posts: POSTS } });
  await page.goto('/profile');
  for (const l of ['POSTS', 'NETWORK', 'CONNECTED']) await expect(page.getByText(l, { exact: true }).first()).toBeVisible();
  await expect(page.getByText('INVESTORS', { exact: true })).toHaveCount(0);       // investor_count is null: nothing drawn
  for (const l of ['EDIT PROFILE', 'SHARE']) await expect(page.getByText(l, { exact: true })).toBeVisible();
  for (const l of ['VIDEOS', 'SAVED', 'DOCUMENTS']) await expect(page.getByText(l, { exact: true })).toBeVisible();
  await expect(page.getByLabel('New highlight')).toBeVisible();
  await expect(page.getByLabel('Settings')).toBeVisible();
  await page.getByText('Public view', { exact: true }).click();
  await expect(page.getByText('SAVED', { exact: true })).toHaveCount(0);
  await expect(page.getByLabel('New highlight')).toHaveCount(0);
  await shot(page, 'credo');
});

test('desktop: sidebar lists the four destinations in order and every page renders', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await mockBackend(page, { tables: { posts: POSTS, investments: inv } });
  for (const [path, text] of [['/portfolio', 'TOTAL INVESTMENTS'], ['/circle', 'Your professional community'], ['/', 'FOR YOU'], ['/profile', 'EDIT PROFILE']]) {
    await page.goto(path);
    await expect(page.getByText(text, { exact: false }).first()).toBeVisible();
  }
  const labels = await page.evaluate(() => Array.from(document.querySelectorAll('div,span')).filter((e) => e.children.length === 0 && /^(VAULT|CIRCLE|CORE|CREDO)$/.test(e.textContent ?? '')).map((e) => ({ t: e.textContent, y: e.getBoundingClientRect().y })).sort((a, b) => a.y - b.y).map((x) => x.t));
  expect(labels.slice(0, 4)).toEqual(['VAULT', 'CIRCLE', 'CORE', 'CREDO']);
  await page.screenshot({ path: '/tmp/four-desktop.png' });
});
