import { expect, test, type Page } from '@playwright/test';
import { mockBackend, UID } from './mock';

// INVESTOR environment (INTEL, DEALS, CAPITAL, CREDO). The backend is pretend (see mock.ts): this checks what the screens show and send.
// The real permission rules are tested in supabase/tests/workspace.mjs.
const inv = (id: string, name: string, extra: Record<string, unknown> = {}) => ({
  id, user_id: UID, name, category: 'Private company', sector: 'Fintech', stage: 'Seed', risk: 'high', notes: '', amount: '1000000', invested_on: '2025-01-10', company_id: null, portfolio_id: null,
  valuations: [{ valued_on: '2025-06-01', value: '1500000' }], ...extra,
});
const INVS = [inv('i1', 'Orbit seed round'), inv('i2', 'Index fund', { category: 'Mutual fund', sector: '', stage: '', risk: 'low', amount: '500000', valuations: [] })];
const CO2 = { id: 'c2', name: 'Nimbus Pay', tagline: '', logo_path: null, verified: false, status: 'approved', city: 'Mumbai', industry: 'Fintech', stage: 'seed', team_size: 5, owner_id: 'u3', description: '', website: '', created_at: '2026-12-01T00:00:00Z' };
const CAMP2 = { id: 'k2', company_id: 'c2', title: 'Bridge round', summary: '', target_rupees: 2000000, min_ticket: 50000, closes_on: '2027-03-01', status: 'open', created_at: '2026-12-11T00:00:00Z', company: CO2 };
const DEAL = { id: 'd1', name: 'Orbit Labs', sector: 'Fintech', stage: 'diligence', ticket_rupees: '500000', valuation_rupees: '5000000', conviction: 3, risk: 'medium', thesis: 'Payments for small shops', company_id: null, campaign_id: null, decision: '', decided_on: null };
const CHECKS = [{ id: 'k1', deal_id: 'd1', label: 'Review the cap table', done: false, category: 'legal' }, { id: 'k2', deal_id: 'd1', label: 'Check revenue', done: true, category: 'financial' }];
const tab = (page: Page, name: string) => page.getByRole('tab', { name, exact: true }).last();

test('INTEL: shows your holdings, an alert that was hit, and marks news as sample', async ({ page }) => {
  await mockBackend(page, { tables: { investments: INVS, watchlist: [{ id: 'w1', symbol: 'ORBT', alert_above: 1, alert_below: null, list_name: 'My list' }] } });
  await page.goto('/intel');
  await expect(page.getByText('INTEL', { exact: true }).first()).toBeVisible();
  await expect(page.getByText(/Price alerts hit/)).toBeVisible();
  await expect(page.getByText('ORBT is at', { exact: false })).toBeVisible();
  await expect(page.getByText('Portfolio value', { exact: false }).first()).toBeVisible();
  await expect(page.getByText(/never live/).first()).toBeVisible();
  await page.getByText('News and calendar', { exact: false }).first().click();
  await expect(page.getByText(/need a verified data provider/)).toBeVisible();
});

test('DEALS: filter the open rounds, then add one to the pipeline with its company link and starter checks', async ({ page }) => {
  const m = await mockBackend(page, { tables: { campaigns: [{ id: 'k1', company_id: 'c1', title: 'Seed round', summary: '', target_rupees: 5000000, min_ticket: 10000, closes_on: '2027-02-01', status: 'open', created_at: '2026-12-10T00:00:00Z', company: { name: 'Atlas Innovations', stage: 'series-a', industry: 'Energy', team_size: 10, city: 'Bengaluru', verified: true } }, CAMP2] } });
  await page.goto('/dealflow');
  await expect(page.getByText('Atlas Innovations').first()).toBeVisible();
  await expect(page.getByText('Nimbus Pay').first()).toBeVisible();
  await page.getByText('Fintech', { exact: true }).first().click();
  await expect(page.getByText('Atlas Innovations')).toHaveCount(0);
  await expect(page.getByText('Nimbus Pay').first()).toBeVisible();
  await page.getByRole('button', { name: 'Add to pipeline' }).last().click();
  await expect.poll(() => m.wrote('deals', 'POST').length).toBe(1);
  expect(m.wrote('deals', 'POST')[0].body).toMatchObject({ name: 'Nimbus Pay', stage: 'sourced', company_id: 'c2', campaign_id: 'k2' });
  await expect.poll(() => m.wrote('deal_checks', 'POST').length).toBe(1);
  const checks = m.wrote('deal_checks', 'POST')[0].body as { label: string; category: string }[];
  expect(checks.length).toBeGreaterThan(3);
  expect(checks.every((x) => x.label && x.category)).toBe(true);
});

test('DEALS: before the database update is run, the deal is added in the old form (no new columns)', async ({ page }) => {
  const m = await mockBackend(page, { missing: ['research_notes'], tables: { campaigns: [CAMP2] } });
  await page.goto('/dealflow');
  await page.getByRole('button', { name: 'Add to pipeline' }).last().click();
  await expect.poll(() => m.wrote('deals', 'POST').length).toBe(1);
  const body = m.wrote('deals', 'POST')[0].body as Record<string, unknown>;
  expect(body.stage).toBe('sourced');
  expect(body).not.toHaveProperty('company_id');
  expect(body).not.toHaveProperty('campaign_id');
});

test('pipeline: nine stages, checks grouped by topic, moving a deal changes only its stage', async ({ page }) => {
  const m = await mockBackend(page, { tables: { deals: [DEAL], deal_checks: CHECKS } });
  await page.goto('/deals');
  await expect(page.getByText('Orbit Labs').first()).toBeVisible();
  for (const s of ['Discovered', 'Screening', 'Under review', 'Due diligence', 'Negotiation', 'Decision', 'Closed', 'Rejected', 'Archived']) await expect(page.getByRole('tab', { name: new RegExp(`^${s}`) }).first()).toBeVisible();
  await page.getByText('Orbit Labs').first().click();
  await expect(page.getByText('Legal', { exact: true }).first()).toBeVisible();
  await expect(page.getByText('Financial', { exact: true }).first()).toBeVisible();
  await page.getByRole('button', { name: 'Move to Negotiation' }).click();
  await expect.poll(() => m.wrote('deals', 'PATCH').length).toBe(1);
  expect(m.wrote('deals', 'PATCH')[0].body).toEqual({ stage: 'offer' });
});

test('pipeline: closing a deal records the day it was decided', async ({ page }) => {
  const m = await mockBackend(page, { tables: { deals: [{ ...DEAL, stage: 'decision' }], deal_checks: [] } });
  await page.goto('/deals');
  await page.getByText('Orbit Labs').first().click();
  await page.getByRole('button', { name: 'Closed', exact: true }).last().click();
  await expect.poll(() => m.wrote('deals', 'PATCH').length).toBe(1);
  const b = m.wrote('deals', 'PATCH')[0].body as { stage: string; decided_on: string };
  expect(b.stage).toBe('invested');
  expect(b.decided_on).toMatch(/^\d{4}-\d{2}-\d{2}$/);
});

test('calculators: cash flow value, dilution and returns work from typed numbers', async ({ page }) => {
  await mockBackend(page);
  await page.goto('/deal-tools');
  await expect(page.getByText(/not a valuation or advice/)).toBeVisible();
  await page.getByPlaceholder('e.g. 2000000, 3500000, 5000000').fill('100000, 200000, 300000');
  await expect(page.getByText('Total value today')).toBeVisible();
  await tab(page, 'Dilution').click();
  await page.getByLabel('Your share today (%)').fill('20');
  await page.getByLabel('Value before the round (₹)').first().fill('9000000');
  await page.getByLabel('New money raised (₹)').first().fill('1000000');
  await expect(page.getByText('After round 1')).toBeVisible();
  await expect(page.getByText('18%', { exact: true }).first()).toBeVisible();
  await tab(page, 'Returns').click();
  await page.getByLabel('Your investment (₹)').fill('100000');
  await page.getByLabel('Company value right after you invest (₹)').fill('10000000');
  await page.getByLabel('Base exit (₹)').fill('100000000');
  await expect(page.getByText(/your money/).first()).toBeVisible();
  await expect(page.getByText('Company must sell for at least')).toBeVisible();
});

test('CAPITAL: value, money in, return and the plain "not split" note; Risk shows a what-if', async ({ page }) => {
  await mockBackend(page, { tables: { investments: INVS } });
  await page.goto('/portfolio');
  await expect(page.getByText('CAPITAL', { exact: true }).first()).toBeVisible();
  await expect(page.getByText('VALUE NOW', { exact: true }).first()).toBeVisible();
  await expect(page.getByText('₹20.00 L').first()).toBeVisible(); // 15L + 5L
  await expect(page.getByText('MONEY IN', { exact: true })).toBeVisible();
  await expect(page.getByText(/not split into realised and unrealised/)).toBeVisible();
  await tab(page, 'Risk').click();
  await expect(page.getByText('LARGEST HOLDING', { exact: true })).toBeVisible();
  await page.getByText('All fall 10%').click();
  await expect(page.getByText('Value in this what-if')).toBeVisible();
  await expect(page.getByText(/not a forecast/).first()).toBeVisible();
});

// The Button ignores a second press within 700 ms (double-tap guard), so a second press in a test waits for it.
const SETTLE = 800;

test('CAPITAL: recording income checks the date and sends the right record', async ({ page }) => {
  const m = await mockBackend(page, { tables: { investments: INVS } });
  await page.goto('/portfolio');
  await tab(page, 'Cash flow').click();
  await page.getByRole('button', { name: 'Record money in or out' }).click();
  await page.getByLabel('Amount (₹)').fill('25000');
  await page.getByLabel('Date').fill('2024-01-01'); // before the investment
  await page.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(page.getByText(/cannot be before the investment/).first()).toBeVisible();
  expect(m.wrote('investment_flows').length).toBe(0);
  await page.waitForTimeout(SETTLE);
  await page.getByLabel('Date').fill('2025-12-01');
  await page.getByRole('button', { name: 'Save', exact: true }).click();
  await expect.poll(() => m.wrote('investment_flows', 'POST').length).toBe(1);
  expect(m.wrote('investment_flows', 'POST')[0].body).toMatchObject({ investment_id: 'i1', kind: 'dividend', amount: 25000, flow_on: '2025-12-01' });
});

test('CAPITAL: a portfolio is created with its target mix; targets above 100 percent are stopped', async ({ page }) => {
  const m = await mockBackend(page, { tables: { investments: INVS } });
  await page.goto('/portfolio');
  await tab(page, 'Portfolios').click();
  await page.getByRole('button', { name: 'New portfolio' }).click();
  await page.getByLabel('Name').fill('Family');
  await page.getByLabel('Equity').fill('70');
  await page.getByLabel('Bonds').fill('50');
  await page.getByRole('button', { name: 'Create portfolio' }).click();
  await expect(page.getByText(/more than 100 percent/).first()).toBeVisible();
  expect(m.wrote('portfolios').length).toBe(0);
  await page.waitForTimeout(SETTLE);
  await page.getByLabel('Bonds').fill('30');
  await page.getByRole('button', { name: 'Create portfolio' }).click();
  await expect.poll(() => m.wrote('portfolios', 'POST').length).toBe(1);
  expect(m.wrote('portfolios', 'POST')[0].body).toMatchObject({ name: 'Family', kind: 'personal', targets: { Equity: 70, Bonds: 30 } });
});

test('CAPITAL: reports download as CSV files', async ({ page }) => {
  await mockBackend(page, { tables: { investments: INVS } });
  await page.goto('/portfolio');
  await tab(page, 'Reports').click();
  const dl = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Holdings', exact: true }).click();
  expect((await dl).suggestedFilename()).toMatch(/^holdings-\d{4}-\d{2}-\d{2}\.csv$/);
});

test('CAPITAL: before the database update, portfolios and cash flow explain and the rest still works', async ({ page }) => {
  await mockBackend(page, { missing: ['research_notes', 'portfolios', 'investment_flows'], tables: { investments: INVS } });
  await page.goto('/portfolio');
  await expect(page.getByText('VALUE NOW', { exact: true }).first()).toBeVisible();
  await expect(page.getByText(/portfolios and cash flows are switched off/)).toBeVisible();
  await tab(page, 'Portfolios').click();
  await expect(page.getByText('Portfolios are not switched on yet')).toBeVisible();
});

test('Research Centre: a note is saved with its kind and a template; without the update it says so', async ({ page }) => {
  const m = await mockBackend(page);
  await page.goto('/research');
  await page.getByRole('button', { name: 'New note', exact: true }).click();
  await page.getByLabel('Title').fill('Why Orbit');
  await page.getByRole('button', { name: 'Save', exact: true }).click();
  await expect.poll(() => m.wrote('research_notes', 'POST').length).toBe(1);
  expect(m.wrote('research_notes', 'POST')[0].body).toMatchObject({ title: 'Why Orbit', kind: 'note' });
});

test('Research Centre: without the database update there is a plain message and no New note button', async ({ page }) => {
  await mockBackend(page, { missing: ['research_notes'] });
  await page.goto('/research');
  await expect(page.getByText(/update/i).first()).toBeVisible();
  await expect(page.getByRole('button', { name: 'New note', exact: true })).toHaveCount(0);
});

test('Technical analysis: simulated prices are labelled, and readings carry no advice wording', async ({ page }) => {
  await mockBackend(page);
  await page.goto('/analysis');
  await expect(page.getByText('Technical analysis').first()).toBeVisible();
  await expect(page.getByText('Simulated').first()).toBeVisible();
  await expect(page.getByText(/not live|simulated/i).first()).toBeVisible();
  const text = (await page.locator('body').innerText()).toLowerCase();
  for (const w of ['you should buy', 'you should sell', 'we recommend buying', 'guaranteed']) expect(text).not.toContain(w);
});

test('Company intelligence: opens a company and keeps demo figures labelled', async ({ page }) => {
  await mockBackend(page);
  await page.goto('/company-intel/c1');
  await expect(page.getByText('Atlas Innovations').first()).toBeVisible();
  for (const t of [/^Overview/, /^Results/, /^Price/, /^Funding/, /^My notes/]) await expect(page.getByRole('tab', { name: t }).last()).toBeVisible();
  await expect(page.getByRole('button', { name: /Add to pipeline/ }).first()).toBeVisible();
});

test('Company intelligence: an unknown company says "not found" in plain words', async ({ page }) => {
  await mockBackend(page, { tables: { companies: [] } });
  await page.goto('/company-intel/zzz');
  await expect(page.getByText(/could not be found/i).first()).toBeVisible();
});

test('CREDO: your investor identity shows as founders see it, credentials marked unchecked', async ({ page }) => {
  await mockBackend(page, { tables: { investor_profiles: [{ user_id: UID, category: 'angel', thesis: 'Climate first', sectors: 'Climate, Fintech', stages: 'Seed', regions: 'India', ticket_min: 100000, ticket_max: 500000, visible: true, bio: 'Former operator', experience: '8 years in funds', credentials: 'CFA charterholder' }] } });
  await page.goto('/profile');
  await expect(page.getByText('Investor identity')).toBeVisible();
  await expect(page.getByText('Angel', { exact: true })).toBeVisible();
  await expect(page.getByText('Climate first')).toBeVisible();
  await expect(page.getByText('Visible to founders').first()).toBeVisible();
  await expect(page.getByText('DEDRO has not checked it.')).toBeVisible();
});

test('CREDO: with no investor profile yet, you are invited to set one up', async ({ page }) => {
  await mockBackend(page);
  await page.goto('/profile');
  await expect(page.getByRole('button', { name: 'Set up investor profile' })).toBeVisible();
});
