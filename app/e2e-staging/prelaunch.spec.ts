import { execFileSync } from 'node:child_process';
import { readdirSync, readFileSync, rmSync } from 'node:fs';
import { expect, test, type Browser, type Page } from '@playwright/test';
import { ADMIN_TOTP, signIn } from './people';
import { code } from '../../scripts/staging/totp.mjs';

// The pre-launch items (update 0016), tapped on the real screens against the staging copy:
// second sign-in step for admins, complaints with reference numbers, the grievance officer, status and incidents, e-mail choices and the e-mail sandbox.
test.describe.configure({ mode: 'serial' });
const BASE = 'http://127.0.0.1:8100', PASS = 'Staging-Pass-1';
const sql = (q: string) => execFileSync('psql', ['-qXAt', '-v', 'ON_ERROR_STOP=1', `postgres://postgres@127.0.0.1:${process.env.STAGING_PG_PORT ?? 55432}/dedro`, '-c', q], { encoding: 'utf8' }).trim();
const crash: string[] = [];
test.beforeEach(({ page }) => { page.on('pageerror', (e) => crash.push(e.message)); });
test.afterEach(() => { expect(crash.splice(0), 'no crashes').toEqual([]); });
const press = async (page: Page, name: string | RegExp) => { await page.getByRole('button', { name, exact: typeof name === 'string' ? true : undefined }).last().click(); await page.waitForTimeout(900); };
/** Signs in with the password only (no second step), the way a person with a stolen password would. */
async function passwordOnly(page: Page, email: string) {
  const s = await (await fetch(`${BASE}/auth/v1/token?grant_type=password`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ email, password: PASS }) })).json();
  await page.addInitScript((x) => { if (!localStorage.getItem('sb-127-auth-token')) localStorage.setItem('sb-127-auth-token', JSON.stringify(x)); /* only the first time: later pages keep the sign-in the app saved */ sessionStorage.setItem('dedro.introSeen', '1'); localStorage.setItem('dedro.mode', 'user'); }, s);
  await page.route(/https:\/\/(challenges\.cloudflare|accounts\.google|fonts\.g|android\.clients).*/, (r) => r.abort());
}
async function ctx(browser: Browser, who: string) { const p = await (await browser.newContext()).newPage(); p.on('pageerror', (e) => crash.push(e.message)); await signIn(p, who); return p; }
const tag = Date.now().toString(36).slice(-5);
let ref = '';

test('an admin with the password only gets no admin tools until the second step', async ({ page }) => {
  await passwordOnly(page, 'admin@staging.test'); await page.goto('/admin'); await page.waitForTimeout(2500);
  // since update 0018 a person with an authenticator app types the code before anything opens
  await expect(page.getByText('Enter your code', { exact: true })).toBeVisible();
  await expect(page.getByText('Second sign-in step').first()).toBeVisible();
  await expect(page.getByRole('tab', { name: 'Companies' })).toHaveCount(0);
  await page.getByLabel('6-digit code').fill('000000'); await press(page, 'Confirm code');
  await expect(page.getByText(/That code is not right/)).toBeVisible();
  await page.getByLabel('6-digit code').fill(code(ADMIN_TOTP)); await press(page, 'Confirm code'); await page.waitForTimeout(1500);
  await expect(page.getByRole('tab', { name: 'Companies' })).toBeVisible({ timeout: 10000 });
  expect(Number(sql(`select count(*) from admin_log where action = 'second_step_failed'`))).toBeGreaterThanOrEqual(1);
  expect(Number(sql(`select count(*) from admin_log where action = 'second_step_verified'`))).toBeGreaterThanOrEqual(1);
});

test('a new admin sets up an authenticator app from zero', async ({ page }) => {
  const email = `admin2-${tag}@staging.test`;
  const s = await (await fetch(`${BASE}/auth/v1/signup`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ email, password: PASS, data: { full_name: 'Second Admin' } }) })).json();
  for (const f of ['accept_terms', 'confirm_adult']) await fetch(`${BASE}/rest/v1/rpc/${f}`, { method: 'POST', headers: { 'content-type': 'application/json', authorization: `Bearer ${s.access_token}` }, body: JSON.stringify(f === 'accept_terms' ? { v: '2026-12c' } : {}) });
  sql(`update profiles set role = 'admin', account_type = 'user', username = 'stg_admin2_${tag}' where id = '${s.user.id}'`);
  await passwordOnly(page, email); await page.goto('/admin'); await page.waitForTimeout(2500);
  await expect(page.getByText(/Admin tools open only with a second sign-in step/)).toBeVisible();
  await press(page, 'Set up an authenticator app');
  const key = (await page.getByText(/Cannot scan\? Type this key instead:/).innerText()).split(':').pop()!.trim();
  expect(key).toMatch(/^[A-Z2-7]{16,}$/);
  await page.getByLabel('6-digit code').fill(code(key)); await press(page, 'Turn it on'); await page.waitForTimeout(1500);
  await expect(page.getByRole('tab', { name: 'Companies' })).toBeVisible({ timeout: 10000 });
  expect(sql(`select status::text from auth.mfa_factors where user_id = '${s.user.id}'`)).toBe('verified');
  expect(Number(sql(`select count(*) from notifications where user_id = '${s.user.id}' and title = 'Second sign-in step turned on'`))).toBe(1);
  await page.goto('/security'); await page.waitForTimeout(1500);
  await expect(page.getByText('On · signed in with it')).toBeVisible();
});

test('signed out, the Contact page shows the grievance officer (not invented) and the service status', async ({ page }) => {
  await page.route(/https:\/\/(challenges\.cloudflare|accounts\.google|fonts\.g|android\.clients).*/, (r) => r.abort());
  await page.addInitScript(() => sessionStorage.setItem('dedro.introSeen', '1'));
  await page.goto('/contact'); await page.waitForTimeout(2500);
  await expect(page.getByText('Contact and complaints').first()).toBeVisible();
  await expect(page.getByText('Grievance officer', { exact: true })).toBeVisible();
  await expect(page.getByText(/Being appointed/)).toBeVisible();
  await expect(page.getByText('Service status')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Sign in to make a complaint' })).toBeVisible();
});

test('a member makes a complaint and gets a reference number; admins answer; the member escalates', async ({ browser }) => {
  const m = await ctx(browser, 'member'); await m.goto('/complaints'); await m.waitForTimeout(1800);
  await m.getByRole('button', { name: 'A post or comment', exact: true }).click();
  await m.getByLabel('Short title').fill(`False post about my shop ${tag}`);
  await m.getByLabel('What happened').fill('A post says my shop sells fake goods. It is not true and customers are calling me.');
  await press(m, 'Send complaint');
  const t = await m.getByText(/Your reference number is DED-\d{4}-\d{6}/).innerText(); ref = /DED-\d{4}-\d{6}/.exec(t)![0];
  await expect(m.getByText(`${ref} · False post about my shop ${tag}`)).toBeVisible();
  const a = await ctx(browser, 'admin'); await a.goto('/admin?tab=complaints'); await a.waitForTimeout(2000);
  await a.getByText(new RegExp(`${ref} · False post`)).click(); await a.waitForTimeout(1200);
  await expect(a.getByText(/A post says my shop sells fake goods/)).toBeVisible();
  await a.getByRole('button', { name: 'Resolved', exact: true }).click();
  await a.getByLabel('Resolution (the person reads it)').fill('We removed the post and warned the person who wrote it.'); await press(a, 'Save');
  await m.reload(); await m.waitForTimeout(1800);
  await m.getByText(`${ref} · False post about my shop ${tag}`).click(); await m.waitForTimeout(1000);
  await expect(m.getByText(/DEDRO's answer: We removed the post/)).toBeVisible();
  await m.getByLabel('Why you escalate it').fill('The same post is back under another name today.'); await press(m, 'Escalate to the grievance officer');
  expect(sql(`select status from complaints where ref = '${ref}'`)).toBe('escalated');
  await a.reload(); await a.waitForTimeout(2000);
  await expect(a.getByText(new RegExp(`${ref} · False post`))).toBeVisible();
  await expect(a.getByText('Escalated').first()).toBeVisible();
  await m.context().close(); await a.context().close();
});

test('admin status: checks from the browser, an incident everybody can see', async ({ browser }) => {
  const a = await ctx(browser, 'admin'); await a.goto('/admin?tab=status'); await a.waitForTimeout(2000);
  await press(a, 'Check now'); await a.waitForTimeout(2500);
  for (const part of ['Website', 'Server (API)', 'Sign-in', 'Files']) await expect(a.getByText(part, { exact: true }).first()).toBeVisible();
  expect(Number(sql(`select count(*) from status_checks where source = 'admin'`))).toBeGreaterThanOrEqual(4);
  expect(sql(`select bool_and(ok) from status_checks where source = 'admin'`)).toBe('t');
  await press(a, 'Run the inside checks'); await a.waitForTimeout(1200);
  await expect(a.getByText(/MB of 500 MB/).first()).toBeVisible();
  await press(a, 'Report an incident');
  await a.getByLabel('What is wrong').fill(`Sign-in is slow ${tag}`); await a.getByLabel('What people should know').fill('We are looking at it.'); await press(a, 'Save');
  const p = await (await browser.newContext()).newPage(); await p.addInitScript(() => sessionStorage.setItem('dedro.introSeen', '1')); await p.route(/https:\/\/(challenges\.cloudflare|accounts\.google|fonts\.g|android\.clients).*/, (r) => r.abort());
  await p.goto('/contact'); await p.waitForTimeout(2500);
  await expect(p.getByText(new RegExp(`Sign-in is slow ${tag}`))).toBeVisible();
  sql(`update incidents set status = 'resolved', resolved_at = now() where title like 'Sign-in is slow %'`);
  await a.context().close(); await p.context().close();
});

test('e-mail choices are kept, and the sandbox writes the e-mails that are due', async ({ browser }) => {
  const m = await ctx(browser, 'member'); await m.goto('/security'); await m.waitForTimeout(2000);
  await expect(m.getByText('E-mails', { exact: true })).toBeVisible();
  await m.getByRole('button', { name: 'In the app only' }).nth(2).click(); await m.waitForTimeout(1200);   // the third kind: messages
  expect(sql(`select messages::text || applications::text from email_settings where user_id = (select id from profiles where username = 'stg_member')`)).toBe('falsetrue');
  await m.context().close();
  // A person with an address that is not a test address: the sandbox writes their e-mail as a file (nothing is sent).
  const id = sql(`insert into auth.users (id, email, raw_user_meta_data) values (gen_random_uuid(), 'sandbox-person-${tag}@dedro-mail.in', '{"full_name":"Sandbox Person"}') returning id`).split('\n')[0];
  sql(`select public.notify('${id}', 'account', 'Your account is paused', 'A test of the e-mail sandbox.', '/security')`);
  rmSync('/tmp/dedro-mail', { recursive: true, force: true });
  const out = execFileSync('node', ['--experimental-strip-types', '--no-warnings', '../scripts/email/sandbox.mjs'], { encoding: 'utf8' });
  expect(out).toMatch(/[1-9]\d* written/);
  const txt = readdirSync('/tmp/dedro-mail').filter((f) => f.endsWith('.txt')).map((f) => readFileSync(`/tmp/dedro-mail/${f}`, 'utf8')).find((x) => x.includes(`sandbox-person-${tag}`))!;
  expect(txt).toMatch(/Subject: Your account is paused/); expect(txt).toMatch(/Hello Sandbox,/);
  expect(sql(`select status from email_outbox where user_id = '${id}'`)).toBe('sent');
  expect(Number(sql(`select count(*) from email_outbox where status = 'queued' and user_id in (select id from auth.users where email like '%@staging.test')`))).toBe(0);   // test accounts are never sent
});
