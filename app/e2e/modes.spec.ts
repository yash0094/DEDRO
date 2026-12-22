import { expect, test, type Page } from '@playwright/test';
import { mockBackend } from './mock';

// Three environments on one account, four tabs each, and the multi-company screens. The backend is pretend (see mock.ts);
// the real permission rules are tested in supabase/tests/venture.mjs.
const ALL = { account_type: 'user', modes: ['user', 'investor', 'founder'] };
const co = (id: string, name: string, extra: Record<string, unknown> = {}) => ({
  id, name, tagline: '', industry: 'Energy', city: 'Pune', country: '', logo_path: null, status: 'approved', verified: true, archived_at: null, parent_company_id: null, relation: null,
  role: 'owner', title: 'Founder', ownership_pct: 60, is_owner: true, pinned: false, last_opened_at: null, areas: [], ...extra,
});
const sum = (id: string, extra: Record<string, unknown> = {}) => ({ company_id: id, income: 100000, expense: 40000, receivable: 5000, pipeline: 25000, projects_active: 2, tasks_open: 4, tasks_overdue: 1, team: 3, ...extra });
const tabs = (page: Page) => page.getByRole('tab');
// earlier tabs stay mounted underneath the new one, so use the header button of the screen on top (the last one)
// With screens loading in parts (app.json asyncRoutes), a newly opened screen can take a moment to appear; wait until its header is the one on top.
const sw = (page: Page) => ({ click: async () => {
  await expect.poll(() => page.evaluate(() => { const b = Array.from(document.querySelectorAll('[aria-label*="Switch mode"]')) as HTMLElement[]; const x = b[b.length - 1]; if (!x) return false; const r = x.getBoundingClientRect(); return x.contains(document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2)); })).toBe(true);
  await page.getByLabel(/Switch mode/).last().click();
} });
// the menu of the screen you just left may still be fading out, so always pick inside the open dialog
const radio = (page: Page, name: RegExp) => page.getByRole('dialog').getByRole('radio', { name });
const BAR = /^(CORE|CIRCLE|EXPLORE|CREDO|INTEL|DEALS|CAPITAL|PULSE|VENTURE|EXECUTE)$/;
// the page's own tab pickers (such as the date range on PULSE) also have role tab, so keep only the bottom bar names
const names = async (page: Page) => (await tabs(page).allInnerTexts()).map((t) => t.trim().toUpperCase()).filter((t) => BAR.test(t));

test('each environment shows its own four tabs and switching keeps you signed in', async ({ page }) => {
  await mockBackend(page, { profile: ALL });
  await page.goto('/');
  await expect.poll(() => names(page)).toEqual(['CORE', 'CIRCLE', 'EXPLORE', 'CREDO']);

  await sw(page).click();
  for (const m of ['MEMBER', 'INVESTOR', 'FOUNDER']) await expect(page.getByText(m, { exact: true }).first()).toBeVisible();
  await radio(page, /^Investor/).click();
  await expect(page.getByText('INTEL', { exact: true }).first()).toBeVisible();
  await expect.poll(() => names(page)).toEqual(['INTEL', 'DEALS', 'CAPITAL', 'CREDO']);

  await sw(page).click();
  await radio(page, /^Founder/).click();
  await expect(page.getByText('PULSE', { exact: true }).first()).toBeVisible();
  await expect.poll(() => names(page)).toEqual(['PULSE', 'VENTURE', 'EXECUTE', 'CREDO']);

  await sw(page).click();
  await radio(page, /^Member/).click();
  await expect.poll(() => names(page)).toEqual(['CORE', 'CIRCLE', 'EXPLORE', 'CREDO']);
  await expect(page).not.toHaveURL(/sign-in|welcome/);
});

test('an environment that is not switched on asks first, then switches on', async ({ page }) => {
  const m = await mockBackend(page, { profile: { account_type: 'user', modes: ['user'] }, rpc: { activate_mode: () => 'ok' } });
  await page.goto('/');
  await sw(page).click();
  await radio(page, /^Investor/).click();
  await expect(page.getByText('Adds INTEL, DEALS and CAPITAL', { exact: false })).toBeVisible();
  await page.getByRole('button', { name: /Switch on Investor/ }).click();
  await expect.poll(() => m.count('activate_mode')).toBe(1);
  expect(m.last('activate_mode')?.body.p_mode).toBe('investor');
});

test('PULSE: one company at a time or all together, every figure keeps its source', async ({ page }) => {
  const A = co('a1', 'Atlas Energy'), B = co('b1', 'Borealis Foods');
  await mockBackend(page, { profile: { account_type: 'founder', modes: ['user', 'founder'] }, rpc: {
    my_companies: () => [A, B], my_invitations: () => [],
    venture_summary: () => [sum('a1'), sum('b1', { income: 60000, expense: 70000 })],
  } });
  await page.goto('/pulse');
  await expect(page.getByText('PULSE', { exact: true }).first()).toBeVisible();
  // the open company is shown alone first
  await expect(page.getByText('Revenue').first()).toBeVisible();
  await page.getByRole('button', { name: /company/i }).first().click();
  await page.getByText('All companies', { exact: false }).first().click();
  await expect(page.getByText('By company')).toBeVisible();
  await expect(page.getByText('Atlas Energy').first()).toBeVisible();
  await expect(page.getByText('Borealis Foods').first()).toBeVisible();
});

test('PULSE: a figure your role cannot read shows a dash, never a guess', async ({ page }) => {
  const E = co('e1', 'Eastgate Labs', { role: 'employee', is_owner: false, title: '' });
  await mockBackend(page, { profile: { account_type: 'founder', modes: ['user', 'founder'] }, rpc: {
    my_companies: () => [E], my_invitations: () => [],
    venture_summary: () => [sum('e1', { income: null, expense: null, receivable: null, pipeline: null })],
  } });
  await page.goto('/pulse');
  await expect(page.getByText('Not in your role').first()).toBeVisible();
  await expect(page.getByText('₹100,000')).toHaveCount(0);
});

test('PULSE with no company points to Add business', async ({ page }) => {
  await mockBackend(page, { profile: { account_type: 'founder', modes: ['user', 'founder'] }, rpc: { my_companies: () => [], my_invitations: () => [], venture_summary: () => [] } });
  await page.goto('/pulse');
  await expect(page.getByText('Add your first business')).toBeVisible();
  await page.getByRole('button', { name: 'Add business' }).click();
  await expect(page).toHaveURL(/add-business/);
});

test('EXECUTE greys out the tools your role does not include, with the reason', async ({ page }) => {
  const E = co('e1', 'Eastgate Labs', { role: 'employee', is_owner: false });
  await mockBackend(page, { profile: { account_type: 'founder', modes: ['user', 'founder'] }, rpc: { my_companies: () => [E], my_invitations: () => [] } });
  await page.goto('/execute');
  await expect(page.getByText('EXECUTE', { exact: true }).first()).toBeVisible();
  await expect(page.getByText('Projects and tasks').first()).toBeVisible();
  await expect(page.getByText('Not in your role').first()).toBeVisible();
  await expect(page.getByText('Owner only').first()).toBeVisible();
});

test('Add business: a similar company is found before a new one is made', async ({ page }) => {
  const m = await mockBackend(page, { profile: { account_type: 'founder', modes: ['user', 'founder'] }, rpc: {
    my_companies: () => [], my_invitations: () => [],
    find_similar_companies: () => [{ id: 'x1', name: 'Atlas Energy Pvt Ltd', city: 'Pune', verified: true, mine: false }],
  } });
  await page.goto('/add-business');
  await page.getByLabel('Company name').fill('Atlas Energy');
  await page.getByRole('button', { name: 'Continue' }).click();
  await expect(page.getByText('A company like this already exists')).toBeVisible();
  await expect(page.getByText('Atlas Energy Pvt Ltd')).toBeVisible();
  expect(m.last('find_similar_companies')?.body.p_name).toBe('Atlas Energy');
});

test('Add business: Connect is honest that nothing can be connected yet', async ({ page }) => {
  await mockBackend(page, { profile: { account_type: 'founder', modes: ['user', 'founder'] }, rpc: { my_companies: () => [], my_invitations: () => [] } });
  await page.goto('/add-business');
  await page.getByRole('tab', { name: 'Connect' }).click();
  await expect(page.getByText('Connecting other systems is not available yet')).toBeVisible();
});

test('Add business: an invitation can be accepted', async ({ page }) => {
  const m = await mockBackend(page, { profile: { account_type: 'founder', modes: ['user', 'founder'] }, rpc: {
    my_companies: () => [], accept_company_invite: () => 'ok',
    my_invitations: () => [{ company_id: 'z1', name: 'Zenith Retail', role: 'finance', title: '', status: 'invited', invited_by_name: 'Meera', created_at: '2026-12-20T00:00:00Z' }],
  } });
  await page.goto('/add-business');
  await expect(page.getByText('Zenith Retail')).toBeVisible();
  await expect(page.getByText(/Meera invited you as Finance manager/)).toBeVisible();
  await page.getByRole('button', { name: 'Accept' }).click();
  await expect.poll(() => m.count('accept_company_invite')).toBe(1);
  expect(m.last('accept_company_invite')?.body).toEqual({ p_company: 'z1', p_accept: true });
});

test('Team and access: owner sees the team, requests and the activity log', async ({ page }) => {
  const A = co('a1', 'Atlas Energy');
  await mockBackend(page, { profile: { account_type: 'founder', modes: ['user', 'founder'] }, rpc: {
    my_companies: () => [A], my_invitations: () => [],
    company_team: () => [
      { user_id: 'u9', full_name: 'Meera Rao', username: 'meera', role: 'finance', title: 'Accounts', areas: [], status: 'active', ownership_pct: null },
      { user_id: 'u8', full_name: 'Kabir Shah', username: 'kabir', role: 'employee', title: '', areas: [], status: 'requested', ownership_pct: null },
    ],
  }, tables: { company_audit: [{ id: 1, actor: 'u9', action: 'ledger.insert', subject: 'x', created_at: '2026-12-20T10:00:00Z' }] } });
  await page.goto('/team');
  await expect(page.getByText('Team and access').first()).toBeVisible();
  await expect(page.getByText('Meera Rao').first()).toBeVisible();
  await expect(page.getByText('Requests to join')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Approve' })).toBeVisible();
  await expect(page.getByText('Added a money entry')).toBeVisible();
  await expect(page.getByText('Invite someone')).toBeVisible();
});

test('Team and access: an employee sees only their own access', async ({ page }) => {
  const E = co('e1', 'Eastgate Labs', { role: 'employee', is_owner: false });
  await mockBackend(page, { profile: { account_type: 'founder', modes: ['user', 'founder'] }, rpc: { my_companies: () => [E], my_invitations: () => [] } });
  await page.goto('/team');
  await expect(page.getByText('Your access')).toBeVisible();
  await expect(page.getByText('Your role does not include the team list', { exact: false })).toBeVisible();
  await expect(page.getByText('Invite someone')).toHaveCount(0);
  await expect(page.getByText('Leave this company')).toBeVisible();
});

test('Finance is read-only for an external accountant', async ({ page }) => {
  const E = co('e1', 'Eastgate Labs', { role: 'accountant', is_owner: false });
  await mockBackend(page, { profile: { account_type: 'founder', modes: ['user', 'founder'] }, rpc: { my_companies: () => [E], my_invitations: () => [] } });
  await page.goto('/books');
  await expect(page.getByText('can view this area but not change it', { exact: false })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Add income or expense' })).toHaveCount(0);
});

test('a saved environment this account has not switched on falls back to Member', async ({ page }) => {
  await page.addInitScript(() => { localStorage.setItem('dedro.mode', 'founder'); });
  await mockBackend(page, { profile: { account_type: 'user', modes: ['user'] } });
  await page.goto('/');
  await expect.poll(async () => (await tabs(page).allInnerTexts()).map((t) => t.trim().toUpperCase()).join(',')).toBe('CORE,CIRCLE,EXPLORE,CREDO');
});
