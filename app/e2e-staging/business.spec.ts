import { expect, test, type Page } from '@playwright/test';
import { signIn } from './people';

// The Bengaluru business data: start staging with LOAD_SQL=<repo>/DEDRO_BENGALURU_BUSINESS_INTELLIGENCE/import_data.sql
const tap = async (page: Page, name: string | RegExp) => { await page.getByRole('button', { name, exact: typeof name === 'string' }).first().click(); await page.waitForTimeout(850); };
test('business data: nothing is public until the admin approves, then it carries its date and source', async ({ page, browser }) => {
  test.setTimeout(120000);
  const m = await browser.newPage(); await signIn(m, 'member', 'user'); await m.goto('/archive'); await expect(m.getByText('Nothing published yet')).toBeVisible(); await m.goto('/explore'); await m.waitForTimeout(900); await expect(m.getByText('Past business events')).toHaveCount(0);
  await signIn(page, 'admin', 'user'); await page.goto('/admin'); await page.getByRole('tab', { name: 'Business data' }).click(); await page.waitForTimeout(1200);
  const head = await page.getByText(/raises|acquires|closes|lists|shares|shuts|becomes|buys/i).first().innerText(); await tap(page, 'Approve'); await expect(page.getByText('Published in the archive.')).toBeVisible();
  await tap(page, 'Reject'); await page.getByLabel('Reason (kept in the log)').fill('The amount needs a second source'); await tap(page, 'Confirm'); await expect(page.getByText('Members do not see it.')).toBeVisible();
  await page.getByRole('tab', { name: 'Companies' }).last().click(); await page.getByLabel('Search business data').fill('zluri'); await page.getByLabel('Search business data').press('Enter'); await page.waitForTimeout(900); await expect(page.getByText('Zluri').first()).toBeVisible();
  await page.getByRole('tab', { name: 'Yearly numbers' }).click(); await page.waitForTimeout(500); await page.getByRole('button', { name: 'Approve' }).first().click(); await page.waitForTimeout(900); await page.getByRole('tab', { name: 'Sources' }).click(); await expect(page.getByText(/business use: not clear/).first()).toBeVisible(); await page.getByRole('tab', { name: 'Quality' }).last().click(); await expect(page.getByText('Waiting', { exact: true })).toBeVisible();
  await m.goto('/archive'); await expect(m.getByText(/^ARCHIVE · /).first()).toBeVisible(); await expect(m.getByText(/One source|Two or more sources|Official source/).first()).toBeVisible(); await expect(m.getByRole('button', { name: 'Read the source' })).toHaveCount(1); await expect(m.getByText(/nothing here is investment advice/)).toBeVisible(); await m.goto('/explore'); await expect(m.getByText('Past business events')).toBeVisible(); expect(head.length).toBeGreaterThan(5);
  await m.setViewportSize({ width: 390, height: 844 }); await m.goto('/archive'); await m.waitForTimeout(700); await m.screenshot({ path: '/tmp/shots/archive.jpg', type: 'jpeg', quality: 70 }); await page.setViewportSize({ width: 390, height: 1100 }); await page.getByRole('tab', { name: 'Posts to check' }).click(); await page.waitForTimeout(600); await page.screenshot({ path: '/tmp/shots/admin-bi.jpg', type: 'jpeg', quality: 70 });
});
