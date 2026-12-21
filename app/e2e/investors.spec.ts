import { expect, test } from '@playwright/test';
import { mockBackend } from './mock';

// Investors tile: the owner always sees it; other people only when the owner switched it on. The server returns null when it is private.
const OTHER = { id: 'u2', full_name: 'Riya Shah', username: 'riya', headline: 'Angel', bio: '', location: 'Pune', website: '', linkedin: '', x_handle: '', skills: [], open_to: [], avatar_path: null, cover_path: null,
  role: 'user', plan: 'free', created_at: '2026-11-01T00:00:00Z', account_type: 'investor', kyc_verified: false, terms_accepted_at: null, terms_version: null, adult_confirmed_at: null };
const label = (page: import('@playwright/test').Page) => page.getByText('Investors', { exact: true });

test('owner always sees Investors, marked "Only you" while it is private, and Public view hides it', async ({ page }) => {
  await mockBackend(page, { rpc: { investor_count: () => 3 } });
  await page.goto('/profile');
  await expect(label(page)).toBeVisible();
  await expect(page.getByText('Only you')).toBeVisible();
  await page.getByText('Public view', { exact: true }).click();
  await expect(label(page)).toHaveCount(0);
});

test('owner who made it public sees it in Public view too', async ({ page }) => {
  await mockBackend(page, { profile: { show_investor_count: true }, rpc: { investor_count: () => 3 } });
  await page.goto('/profile');
  await expect(page.getByText('Public', { exact: true })).toBeVisible();
  await page.getByText('Public view', { exact: true }).click();
  await expect(label(page)).toBeVisible();
});

test('visitor sees nothing when the owner keeps it private (server returns null)', async ({ page }) => {
  await mockBackend(page, { tables: { profiles: [OTHER] }, rpc: { investor_count: () => null } });
  await page.goto('/person/u2');
  await expect(page.getByText('Riya Shah').first()).toBeVisible();
  await expect(label(page)).toHaveCount(0);
});

test('visitor sees the number when the owner switched it on', async ({ page }) => {
  await mockBackend(page, { tables: { profiles: [{ ...OTHER, show_investor_count: true }] }, rpc: { investor_count: () => 4 } });
  await page.goto('/person/u2');
  await expect(label(page)).toBeVisible();
  await expect(page.getByText('4', { exact: true }).first()).toBeVisible();
});

test('even if a number ever arrived for a private profile, the page still hides it', async ({ page }) => {
  await mockBackend(page, { tables: { profiles: [{ ...OTHER, show_investor_count: false }] }, rpc: { investor_count: () => 9 } });
  await page.goto('/person/u2');
  await expect(page.getByText('Riya Shah').first()).toBeVisible();
  await expect(label(page)).toHaveCount(0);
});

test('the switch in Edit profile saves straight away and is off by default', async ({ page }) => {
  await mockBackend(page);
  await page.goto('/settings');
  const sw = page.getByRole('switch', { name: 'Show investment count on public profile' });
  await expect(sw).not.toBeChecked();
  const req = page.waitForRequest((r) => r.method() === 'PATCH' && r.url().includes('/rest/v1/profiles'));
  await sw.click();
  expect((await req).postDataJSON()).toEqual({ show_investor_count: true });
});
