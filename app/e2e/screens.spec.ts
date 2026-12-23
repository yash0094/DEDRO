import { expect, test } from '@playwright/test';
import { mockBackend } from './mock';

// A person needs more than 0.7 s to read a confirm button; the app deliberately ignores taps that come faster than that (double-tap guard),
// so the tests pause like a person would between two different taps.
const human = (page: import('@playwright/test').Page) => page.waitForTimeout(800);

// Each test opens the real screens in a browser, taps like a person, and checks what is shown and what the app sends.

test('new account must agree to the terms before anything else', async ({ page }) => {
  const m = await mockBackend(page, { profile: { terms_accepted_at: null, terms_version: null, adult_confirmed_at: null } });
  await page.goto('/');
  await expect(page.getByText('One quick thing')).toBeVisible();
  const agree = page.getByRole('button', { name: 'Agree and continue' });
  await expect(agree).toBeDisabled();
  await page.getByRole('checkbox').first().click();
  await expect(agree).toBeDisabled(); // the 18+ box is needed too
  await page.getByRole('checkbox').nth(1).click();
  await expect(agree).toBeEnabled();
  await agree.click();
  await expect.poll(() => m.count('accept_terms')).toBe(1);
  await expect.poll(() => m.count('confirm_adult')).toBe(1);
  expect(m.last('accept_terms')?.body).toEqual({ v: '2026-12c' });
});

test('someone who already agreed goes straight to Home, with the first-week card', async ({ page }) => {
  await mockBackend(page);
  await page.goto('/');
  await expect(page.getByText('One quick thing')).toHaveCount(0);
  await expect(page.getByText('Your first week')).toBeVisible();
  await page.getByText('Hide', { exact: true }).click();
  await expect(page.getByText('Your first week')).toHaveCount(0);
  await page.reload();
  await expect(page.getByText('Your first week')).toHaveCount(0); // stays hidden
});

test('paid ticket: first tap asks to confirm, a fast double tap books only once', async ({ page }) => {
  const m = await mockBackend(page);
  await page.goto('/event/e1');
  await expect(page.getByText('DEMO MONEY').first()).toBeVisible();
  await page.getByRole('button', { name: /Buy a ticket/ }).click();
  await human(page);
  const confirm = page.getByRole('button', { name: /Confirm: pay/ });
  await expect(confirm).toBeVisible();
  expect(m.count('book_event')).toBe(0);
  await confirm.dblclick();
  await expect.poll(() => m.count('book_event')).toBe(1);
  await page.waitForTimeout(800);
  expect(m.count('book_event')).toBe(1);
  expect(m.last('book_event')?.body).toEqual({ p_event: 'e1' });
});

test('a refused booking shows a plain message', async ({ page }) => {
  await mockBackend(page, { rpc: { book_event: () => 'event_full' } });
  await page.goto('/event/e1');
  await page.getByRole('button', { name: /Buy a ticket/ }).click();
  await human(page);
  await page.getByRole('button', { name: /Confirm: pay/ }).click();
  await expect(page.getByText('This event is full.')).toBeVisible();
});

test('guest cannot buy a ticket', async ({ page }) => {
  await mockBackend(page, { guest: true });
  await page.goto('/event/e1');
  await expect(page.getByText('Sign in with an account to book.')).toBeVisible();
  await expect(page.getByRole('button', { name: /Buy a ticket/ })).toHaveCount(0);
});

test('pledge sends the right amount and shows the demo-money label', async ({ page }) => {
  const m = await mockBackend(page);
  await page.goto('/campaign/k1');
  await expect(page.getByText('DEMO MONEY').first()).toBeVisible();
  await page.getByLabel('Amount (₹)').fill('25000');
  await page.getByRole('button', { name: 'Pledge from my wallet' }).click();
  await expect.poll(() => m.count('pledge_campaign')).toBe(1);
  expect(m.last('pledge_campaign')?.body).toMatchObject({ p_campaign: 'k1', p_rupees: 25000 });
});

test('pledge below the minimum is stopped on the screen, nothing is sent', async ({ page }) => {
  const m = await mockBackend(page);
  await page.goto('/campaign/k1');
  await page.getByLabel('Amount (₹)').fill('500');
  await page.getByRole('button', { name: 'Pledge from my wallet' }).click();
  await expect(page.getByText(/The minimum is/)).toBeVisible();
  expect(m.count('pledge_campaign')).toBe(0);
});

test('a held pledge shows its state, the receipt button and withdraw', async ({ page }) => {
  await mockBackend(page, { withPledge: true });
  await page.goto('/campaign/k1');
  await expect(page.getByText('Held safely until the company closes the round')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Share receipt' })).toBeVisible();
  await expect(page.getByRole('button', { name: /Withdraw and get a refund/ })).toBeVisible();
});

test('admin resets a wallet: needs a reason and a second tap', async ({ page }) => {
  const m = await mockBackend(page, { profile: { role: 'admin' } });
  await page.goto('/admin');
  await page.getByText('Wallets', { exact: true }).first().click();
  await page.getByRole('button', { name: 'Reset to ₹0' }).first().click();
  const go = page.getByRole('button', { name: 'Reset wallet' });
  await expect(go).toBeDisabled();
  await page.getByLabel('Reason (shown to the person)').fill('Stuck during demo');
  await go.click();
  await human(page);
  await expect(page.getByRole('button', { name: /Tap again to confirm/ })).toBeVisible();
  expect(m.count('admin_reset_wallet')).toBe(0);
  await page.getByRole('button', { name: /Tap again to confirm/ }).click();
  await expect.poll(() => m.count('admin_reset_wallet')).toBe(1);
  expect(m.last('admin_reset_wallet')?.body).toEqual({ p_user: 'u2', p_reason: 'Stuck during demo' });
});

test('a normal user cannot use the admin screen', async ({ page }) => {
  const m = await mockBackend(page);
  await page.goto('/admin');
  await expect(page.getByRole('button', { name: 'Reset to ₹0' })).toHaveCount(0);
  expect(m.count('admin_reset_wallet')).toBe(0);
});

test('a double tap on the first button never confirms a payment by accident', async ({ page }) => {
  const m = await mockBackend(page);
  await page.goto('/event/e1');
  await page.getByRole('button', { name: /Buy a ticket/ }).dblclick();
  await page.waitForTimeout(1200);
  expect(m.count('book_event')).toBe(0); // the second tap was ignored, so it is still waiting for a real confirm
  await expect(page.getByRole('button', { name: /Confirm: pay/ })).toBeVisible();
});

test('welcome page: the top "Get started" button fits on narrow phones', async ({ page }) => {
  await page.addInitScript(() => sessionStorage.setItem('dedro.introSeen', '1'));
  for (const width of [320, 360, 390, 412, 430]) {
    await page.setViewportSize({ width, height: 800 });
    await page.goto('/');
    const button = page.getByRole('button', { name: 'Get started', exact: true }).first();
    await expect(button).toBeVisible();
    const box = (await button.boundingBox())!;
    expect(box.x + box.width, `button ends inside a ${width}px screen`).toBeLessThanOrEqual(width - 12);
    await expect(page.getByText('THE INTEGRATED WORLD OF BUSINESS', { exact: true }).first()).toBeVisible();
    await page.screenshot({ path: `/tmp/shots/top-${width}.png`, clip: { x: 0, y: 0, width, height: 70 } });
  }
});
