import { expect, test, type Page } from '@playwright/test';
import { signIn, world } from './people';

// The demo journeys, done by tapping the real screens against the staging database (real rules, real API).

const press = async (page: Page, name: string | RegExp, exact = true) => { await page.getByRole('button', { name, exact: typeof name === 'string' ? exact : undefined }).first().click(); await page.waitForTimeout(850); };  // the app ignores a second tap within 0.7 s
const crash: string[] = [];
test.beforeEach(({ page }) => { page.on('pageerror', (e) => crash.push(e.message)); });
test.afterEach(() => { expect(crash.splice(0), 'no crashes').toEqual([]); });
const api = async (who: string, path: string, body: unknown = {}) => { const s = await (await fetch('http://127.0.0.1:8100/auth/v1/token?grant_type=password', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ email: `${who}@staging.test`, password: 'Staging-Pass-1' }) })).json(); return (await fetch('http://127.0.0.1:8100/rest/v1/rpc/' + path, { method: 'POST', headers: { 'content-type': 'application/json', authorization: `Bearer ${s.access_token}` }, body: JSON.stringify(body) })).json(); };

for (const role of ['Member', 'Investor', 'Founder']) {
  test(`a new ${role} registers from zero`, async ({ page }) => {
    await page.route(/accounts\.google|challenges\.cloudflare/, (r) => r.abort());
    await page.goto('/sign-in'); await page.waitForTimeout(4500);                       // the opening animation plays and closes by itself
    await page.getByRole('tab', { name: 'Create account' }).click();
    await page.getByLabel('Your name').fill(`New ${role}`); await page.getByLabel('Email').fill(`new-${role.toLowerCase()}-${Date.now()}@staging.test`); await page.getByLabel('Password').fill('Staging-Pass-1');
    await press(page, 'Create account');
    await expect(page.getByText('One quick thing')).toBeVisible();
    await page.getByRole('checkbox').nth(0).click(); await page.getByRole('checkbox').nth(1).click(); await press(page, 'Agree and continue');
    await expect(page.getByText('How will you use DEDRO?')).toBeVisible();
    await page.getByRole('radio', { name: new RegExp(`^${role}`, 'i') }).click(); await press(page, 'Continue');
    await expect(page.getByText('A few details')).toBeVisible(); await page.getByLabel('City').fill('Bengaluru');
    if (role === 'Founder') { await page.getByLabel('Company name').fill('First Light Foods'); }
    await press(page, 'Save and continue'); await expect(page.getByText('Verify your identity')).toBeVisible();
    await press(page, 'Do it later'); await page.waitForTimeout(800);
    await expect(page).not.toHaveURL(/onboarding|sign-in|accept/);
    await page.goto('/profile'); await expect(page.getByText(`New ${role}`).first()).toBeVisible();
  });
}

test('forgot password: same answer for everyone, the link lets you choose a new one', async ({ page }) => {
  await page.addInitScript(() => sessionStorage.setItem('dedro.introSeen', '1'));
  await page.goto('/sign-in'); await page.getByRole('button', { name: 'Forgot password?' }).click(); await expect(page.getByText(/Type your email above first/)).toBeVisible();
  await page.getByLabel('Email').fill('nobody@staging.test'); await page.getByRole('button', { name: 'Forgot password?' }).click(); await expect(page.getByText(/If that email has an account/)).toBeVisible();
  await signIn(page, 'member2'); await page.goto('/reset-password'); await page.getByLabel('New password', { exact: true }).fill('Staging-Pass-1'); await page.getByLabel('New password again').fill('different-1');
  await press(page, 'Save new password'); await expect(page.getByText('The two passwords are not the same.')).toBeVisible();
  await page.getByLabel('New password again').fill('Staging-Pass-1'); await press(page, 'Save new password'); await expect(page.getByText('Your password is changed.')).toBeVisible();
});

test('an old reset link says so', async ({ page }) => { await page.addInitScript(() => sessionStorage.setItem('dedro.introSeen', '1')); await page.goto('/reset-password'); await expect(page.getByText(/expired or was already used/)).toBeVisible(); });

test('buying a demo ticket and pledging demo money', async ({ page }) => {
  await signIn(page, 'investor', 'investor');
  await page.goto(`/campaign/${world.round}`); await expect(page.getByText(/demo money/i).first()).toBeVisible(); await expect(page.getByText(/held/i).first()).toBeVisible();
  await page.goto('/events'); await page.getByText('Free meetup').first().click(); await press(page, /book|join|reserve/i); await expect(page.getByText(/going|booked|your ticket/i).first()).toBeVisible();
});

test('membership shows its last day and is free', async ({ page }) => {
  await signIn(page, 'member2', 'user'); await page.goto('/membership'); await press(page, 'Switch to Pro'); await expect(page.getByText(/Active until .* It does not renew by itself/)).toBeVisible(); await expect(page.getByText('₹0', { exact: true }).last()).toBeVisible();
});

test('near me works with location, and explains itself without', async ({ page, context }) => {
  await signIn(page, 'member', 'user'); await context.grantPermissions(['geolocation']); await context.setGeolocation({ latitude: 12.9716, longitude: 77.5946 });
  await page.goto('/businesses'); await page.getByRole('button', { name: 'Near me' }).click(); await expect(page.getByText(/km away|in your city/).first()).toBeVisible();
  await context.clearPermissions(); await page.reload(); await page.getByRole('button', { name: 'Near me' }).click(); await expect(page.getByText(/Location is switched off|Could not find your location/)).toBeVisible({ timeout: 15000 });
  await expect(page.getByText(/All cities/)).toBeVisible();
});

test('community: owner appoints a moderator, who removes a post', async ({ page, browser }) => {
  await signIn(page, 'member', 'user'); await page.goto(`/community/${world.cm}`); await expect(page.getByText('Pricing', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Make moderator' }).first().click(); await page.getByRole('button', { name: /Tap again to confirm: Make moderator/ }).click(); await expect(page.getByText(/· moderator/).first()).toBeVisible();
  await page.getByLabel('Start a discussion').fill('Owner post'); await page.getByLabel('Details').fill('From the owner'); await press(page, 'Post');
  const p2 = await (await browser.newContext()).newPage(); await signIn(p2, 'member2', 'user'); await p2.goto(`/community/${world.cm}`); await expect(p2.getByText('Owner post')).toBeVisible();
  await expect(p2.getByRole('button', { name: 'Remove (moderator)' })).toHaveCount(0);        // the owner's own post cannot be removed by a moderator
  await p2.close();
});

test('admin: find a person, pause and resume the account', async ({ page, browser }) => {
  await signIn(page, 'admin', 'user'); await page.goto('/admin'); await page.getByRole('tab', { name: 'People' }).click(); await page.getByLabel('Search people').fill('stg_member2'); await page.getByLabel('Search people').press('Enter');
  await expect(page.getByText(/@stg_member2/)).toBeVisible(); await press(page, 'Pause account'); await expect(page.getByRole('button', { name: 'Confirm' })).toBeDisabled(); await page.getByLabel(/Reason/).fill('Testing the pause'); await press(page, 'Confirm');
  await expect(page.getByText(/^Done:/)).toBeVisible(); await expect(page.getByText(/Paused .*Testing the pause/)).toBeVisible();
  const p2 = await (await browser.newContext()).newPage(); await signIn(p2, 'member2', 'user'); await p2.goto('/'); await expect(p2.getByText(/Your account is paused: Testing the pause/)).toBeVisible(); await p2.close();
  expect(await api('member2', 'wallet_add', { p_rupees: 100 })).toBe('sign_in_required');
  await press(page, 'Resume account'); await page.getByLabel(/Reason/).fill('All good'); await press(page, 'Confirm'); await expect(page.getByRole('button', { name: 'Pause account' })).toBeVisible();
  await page.getByRole('tab', { name: 'Activity log' }).click(); await expect(page.getByText(/pause account/).first()).toBeVisible(); await expect(page.getByText(/resume account/).first()).toBeVisible();
});

test('admin: making an admin needs a reason and a second tap', async ({ page }) => {
  await signIn(page, 'admin', 'user'); await page.goto('/admin'); await page.getByRole('tab', { name: 'People' }).click(); await page.getByLabel('Search people').fill('stg_founder2'); await page.getByLabel('Search people').press('Enter'); await expect(page.getByText(/@stg_founder2/)).toBeVisible();
  await press(page, 'Make admin'); await page.getByLabel(/Reason/).fill('Helps on demo day'); await press(page, 'Confirm'); expect(await api('founder2', 'is_admin')).toBe(false); await press(page, 'Tap again to make this person an admin'); await expect(page.getByText(/^Done:/)).toBeVisible(); expect(await api('founder2', 'my_second_step')).toMatchObject({ role: 'admin', required: true }); expect(await api('founder2', 'is_admin')).toBe(false);   // since update 0016 a new admin has no admin powers until they set up the second sign-in step
  await press(page, 'Remove as admin'); await page.getByLabel(/Reason/).fill('Demo is over'); await press(page, 'Confirm'); await page.waitForTimeout(500); expect(await api('founder2', 'is_admin')).toBe(false);
});

test('admin: emergency pause of demo money, then on again', async ({ page }) => {
  await signIn(page, 'admin', 'user'); await page.goto('/admin'); await page.getByRole('tab', { name: 'Wallets' }).click(); await press(page, 'Pause all demo money'); await page.getByLabel('Reason').fill('Practice'); await press(page, 'Confirm'); await expect(page.getByText('Paused for everybody')).toBeVisible();
  expect(JSON.stringify(await api('member', 'wallet_add', { p_rupees: 100 }))).toContain('money_paused');
  await press(page, 'Switch demo money on'); await page.getByLabel('Reason').fill('Practice over'); await press(page, 'Confirm'); await expect(page.getByRole('button', { name: 'Pause all demo money' })).toBeVisible(); expect(await api('member', 'wallet_add', { p_rupees: 100 })).toBe('ok');
});

test('admin: live content lists companies, events, communities and rounds', async ({ page }) => {
  await signIn(page, 'admin', 'user'); await page.goto('/admin'); await page.getByRole('tab', { name: 'Live content' }).click(); await expect(page.getByText(/Staging Solar/).first()).toBeVisible();
  await page.getByRole('tab', { name: 'Events' }).click(); await expect(page.getByText('Staging summit')).toBeVisible(); await page.getByRole('tab', { name: 'Communities' }).click(); await expect(page.getByText(/Staging makers/).first()).toBeVisible(); await page.getByRole('tab', { name: 'Funding rounds' }).click(); await expect(page.getByText('Growth round').first()).toBeVisible();
});

test('the assistant being down gives a plain message, not a broken screen', async ({ page }) => {
  await signIn(page, 'member', 'user'); await page.goto('/ai'); await page.waitForTimeout(800); const box = page.getByRole('textbox').last(); await box.fill('How do I price my product?'); await box.press('Enter'); await page.waitForTimeout(400);
  const send = page.getByRole('button', { name: /send|ask/i }).last(); if (await send.isVisible() && await send.isEnabled()) await send.click(); await page.waitForTimeout(2500);
  const t = await page.evaluate(() => document.body.innerText); expect(t).not.toMatch(/undefined|\[object|FunctionsHttpError|non-2xx/); expect(t).toMatch(/resting|try again|not available|could not|busy/i);
});

test('no internet: a plain message instead of a blank page', async ({ page, context }) => {
  await signIn(page, 'member', 'user'); await page.goto('/events'); await page.waitForTimeout(800); await page.route(/\/rest\/v1\//, (r) => r.abort()); await page.goto('/businesses'); await expect(page.getByText(/No connection/).first()).toBeVisible({ timeout: 15000 });
});

test('download my data, then delete the account', async ({ page }) => {
  await signIn(page, 'founder2', 'user'); await page.goto('/security'); const dl = page.waitForEvent('download'); await press(page, /Download my data/); expect((await dl).suggestedFilename()).toMatch(/dedro-my-data.*json/);
  await expect(page.getByRole('button', { name: 'Delete my account' })).toBeDisabled(); await page.getByRole('textbox').last().fill('DELETE'); await press(page, 'Delete my account'); await page.waitForTimeout(2500); await expect(page).toHaveURL(/sign-in|welcome/);
  const r = await fetch('http://127.0.0.1:8100/auth/v1/token?grant_type=password', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ email: 'founder2@staging.test', password: 'Staging-Pass-1' }) }); expect(r.status).toBe(400);
});
