// Phase 2 (update 0018): DEDRO ONE finds your own things, the second sign-in step for everyone, notification choices, signing out other devices.
import { expect, test, type Page } from '@playwright/test';
import { code } from '../../scripts/staging/totp.mjs';
import { signIn } from './people';

const BASE = 'http://127.0.0.1:8100', PASS = 'Staging-Pass-1', WORD = 'Zephyrine';
const { Pool } = require('../../scripts/demo/node_modules/pg');   // eslint-disable-line @typescript-eslint/no-require-imports
const db = new Pool({ connectionString: 'postgres://postgres@127.0.0.1:55432/dedro', max: 2 });
const id = async (who: string) => (await db.query('select id from auth.users where email = $1', [`${who}@staging.test`])).rows[0].id as string;
const token = async (who: string) => (await (await fetch(`${BASE}/auth/v1/token?grant_type=password`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ email: `${who}@staging.test`, password: PASS }) })).json()) as { access_token: string; refresh_token: string; user: unknown };
const rest = async (t: string, path: string, body?: unknown) => { const r = await fetch(BASE + '/rest/v1' + path, { method: body ? 'POST' : 'GET', headers: { 'content-type': 'application/json', apikey: 'staging', authorization: `Bearer ${t}` }, body: body ? JSON.stringify(body) : undefined }); return { status: r.status, text: await r.text() }; };
const renew = async (refresh_token: string) => (await fetch(`${BASE}/auth/v1/token?grant_type=refresh_token`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ refresh_token }) })).status;
const search = async (page: Page) => { await page.goto('/search'); await page.getByLabel('Search DEDRO').fill(WORD); await page.waitForTimeout(1500); };
const noApps = async () => { await db.query("delete from auth.mfa_factors where user_id = $1", [await id('member')]); await db.query('delete from public.second_step_events where user_id = $1', [await id('member')]); };

test.describe.configure({ mode: 'serial' });
test.beforeAll(async () => {
  const founder = await id('founder'), member = await id('member');
  await noApps();
  const co = (await db.query('select id from public.companies where owner_id = $1 order by created_at limit 1', [founder])).rows[0].id;
  if (!(await db.query('select 1 from public.projects where name like $1', [`${WORD}%`])).rowCount) {
    const pj = (await db.query('insert into public.projects (company_id, created_by, name) values ($1, $2, $3) returning id', [co, founder, `${WORD} launch`])).rows[0].id;
    await db.query('insert into public.tasks (company_id, project_id, created_by, title) values ($1, $2, $3, $4)', [co, pj, founder, `${WORD} checklist`]);
    await db.query("insert into public.documents (company_id, created_by, title, path, size_bytes) values ($1, $2, $3, $4, 100)", [co, founder, `${WORD} accounts`, `${founder}/zephyrine-accounts.pdf`]);
    await db.query('insert into public.messages (sender_id, recipient_id, body) values ($1, $2, $3)', [founder, member, `About ${WORD}: see you Monday`]);
  }
});
test.afterAll(async () => { await noApps(); await db.query("delete from public.notification_settings"); });

test('DEDRO ONE: the founder finds their message, document, project and task, and can start work', async ({ page }) => {
  await signIn(page, 'founder', 'founder'); await page.goto('/search');
  await expect(page.getByText('DEDRO ONE', { exact: true })).toBeVisible();
  await expect(page.getByText('START FOR YOUR COMPANY')).toBeVisible();
  await search(page);
  for (const chip of ['Messages 1', 'Documents 1', 'Projects 1', 'Tasks 1']) await expect(page.getByText(chip, { exact: true })).toBeVisible();
  await page.getByText(`${WORD} checklist`).click(); await expect(page).toHaveURL(/\/work\?company=/);
});

test('DEDRO ONE shows nobody else’s things', async ({ page }) => {
  await signIn(page, 'member', 'user'); await search(page);
  await expect(page.getByText('Messages 1', { exact: true })).toBeVisible();   // the message was sent to the member
  await expect(page.getByText(`${WORD} launch`)).toHaveCount(0); await expect(page.getByText(`${WORD} accounts`)).toHaveCount(0); await expect(page.getByText(`${WORD} checklist`)).toHaveCount(0);
});

test('DEDRO ONE: a person outside the company and the conversation finds nothing', async ({ page }) => {
  await signIn(page, 'investor', 'investor'); await search(page);
  await expect(page.getByText(WORD, { exact: false }).filter({ hasNotText: 'Ask DEDRO AI' })).toHaveCount(0);
  await expect(page.getByText('START FOR YOUR COMPANY')).toHaveCount(0);
});

test('a member turns on the second step; then the password alone opens nothing', async ({ page, browser }) => {
  await signIn(page, 'member', 'user'); await page.goto('/security');
  await page.getByRole('button', { name: 'Set up an authenticator app' }).click();
  const line = await page.getByText(/Cannot scan\? Type this key instead:/).innerText();
  const secret = line.split(':')[1].trim();
  await page.getByLabel('6-digit code').fill(code(secret));
  await page.getByRole('button', { name: 'Turn it on' }).click();
  await expect(page.getByText('The second sign-in step is on.', { exact: false })).toBeVisible();

  // a second computer with only the password
  const s = await token('member');
  const other = await browser.newContext(); const two = await other.newPage();
  await two.addInitScript((x) => { sessionStorage.setItem('dedro.introSeen', '1'); if (!localStorage.getItem('sb-127-auth-token')) localStorage.setItem('sb-127-auth-token', JSON.stringify(x)); }, s);
  for (const where of ['/', '/wallet', '/security', '/reset-password']) {
    await two.goto(where);
    await expect(two.getByText('Enter your code', { exact: true })).toBeVisible();
    await expect(two.getByRole('tab')).toHaveCount(0);
  }
  for (const r of [await rest(s.access_token, '/profiles?select=id'), await rest(s.access_token, '/rpc/export_my_data', {}), await rest(s.access_token, '/rpc/delete_my_account', {}), await rest(s.access_token, '/rpc/wallet_send', { p_username: 'stg_founder', p_rupees: 10, p_note: '' })]) {
    expect(r.status).toBe(403); expect(r.text).toContain('second_step_needed');
  }
  await two.getByLabel('6-digit code').fill(code(secret) === '000000' ? '111111' : '000000');
  await two.getByRole('button', { name: 'Confirm code' }).click();
  await expect(two.getByText('That code is not right', { exact: false })).toBeVisible();
  await two.waitForTimeout(800);   // the button ignores a second tap within 700 ms
  await two.getByLabel('6-digit code').fill(code(secret));
  await two.getByRole('button', { name: 'Confirm code' }).click();
  await expect(two.getByText('Enter your code', { exact: true })).toHaveCount(0);
  await two.goto('/security'); await expect(two.getByText('On · signed in with it')).toBeVisible();

  await two.getByRole('button', { name: 'Remove' }).click(); await two.getByRole('button', { name: /Tap again to remove this app/ }).click();
  await expect(two.getByRole('button', { name: 'Set up an authenticator app' })).toBeVisible();
  await other.close();
  expect((await rest((await token('member')).access_token, '/profiles?select=id&limit=1')).status).toBe(200);
});

test('"Sign out my other devices" ends the others and keeps this one', async ({ page }) => {
  const away = await token('member2');
  const here = await signIn(page, 'member2', 'user') as unknown as { refresh_token: string };
  await page.goto('/security'); await page.getByRole('button', { name: 'Sign out my other devices' }).click();
  await expect(page.getByText('Your other devices are signed out.', { exact: false })).toBeVisible();
  expect(await renew(away.refresh_token)).not.toBe(200);
  expect(await renew(here.refresh_token)).toBe(200);
});

test('a notification kind switched off stays off', async ({ page }) => {
  const uid = await id('member2');
  await db.query('delete from public.notification_settings where user_id = $1', [uid]);
  await signIn(page, 'member2', 'user'); await page.goto('/notifications');
  await page.getByRole('button', { name: 'Settings', exact: true }).click(); await expect(page).toHaveURL(/\/security/);
  await expect(page.getByText('Notices about your account and safety always arrive.', { exact: false })).toBeVisible();
  const off = page.getByText('Network: connections, messages, follows').locator('xpath=..').getByRole('button', { name: 'Off' });
  await off.click(); await page.waitForTimeout(900); await page.reload();
  await expect(page.getByText('Network: connections, messages, follows').locator('xpath=..').getByRole('button', { name: 'Off' })).toHaveAttribute('aria-pressed', 'true');
  await db.query("select public.notify($1, 'network', 'Muted one', '', '/'), public.notify($1, 'account', 'Always one', '', '/')", [uid]);
  await page.goto('/notifications');
  await expect(page.getByText('Always one')).toBeVisible(); await expect(page.getByText('Muted one')).toHaveCount(0);
});
