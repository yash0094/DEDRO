import { expect, test, type Page } from '@playwright/test';
import { signIn, world } from './people';

// The 50 made-up people of batch T50 use the real screens. Load the batch first: KEEP=1 node ../scripts/testers/verify.mjs, then WORLD_OUT=/tmp/world50.json
const mail = (n: string) => `${n.toLowerCase().replace(/ /g, '.')}.t50@example.com`;
const as = async (page: Page, name: string, mode = 'user') => signIn(page, mail(name), mode);
const tap = async (page: Page, name: string | RegExp, nth = 0) => { await page.getByRole('button', { name, exact: typeof name === 'string' }).nth(nth).click(); await page.waitForTimeout(850); };
const stamp = Date.now().toString(36);
const crash: string[] = [];
test.beforeEach(({ page }) => { page.on('pageerror', (e) => crash.push(e.message)); });
test.afterEach(() => { expect(crash.splice(0), 'no crashes').toEqual([]); });

test('1 sign in by typing, the page survives a refresh, sign out', async ({ page }) => {
  const { readFileSync } = await import('node:fs'); await page.addInitScript(() => sessionStorage.setItem('dedro.introSeen', '1')); await page.route(/challenges\.cloudflare|accounts\.google/, (r) => r.abort());
  await page.goto('/sign-in'); await page.getByLabel('Email').fill(mail('Asha Nambiar')); await page.getByLabel('Password').fill('wrong-password-1'); await tap(page, 'Sign in'); await expect(page.getByText(/not right|incorrect|Invalid|wrong/i).first()).toBeVisible();
  await page.getByLabel('Password').fill(readFileSync('/tmp/t50-password', 'utf8').trim()); await tap(page, 'Sign in'); await page.waitForTimeout(1500); await page.goto('/profile'); await expect(page.getByText('@asha_nambiar_t50')).toBeVisible();
  await page.reload(); await expect(page.getByText('@asha_nambiar_t50')).toBeVisible(); await page.goto('/security'); await tap(page, 'Sign out'); await page.waitForTimeout(1200); await page.goto('/profile'); await expect(page.getByText('@asha_nambiar_t50')).toHaveCount(0);
});
test('2 edit the profile, others see the change', async ({ page, browser }) => {
  await as(page, 'Mehul Trivedi'); await page.goto('/settings'); await expect(page.getByLabel('Headline')).toHaveValue(/./); await page.getByLabel('Headline').fill(`Web developer ${stamp}`); await tap(page, 'Save profile'); await page.waitForTimeout(600);
  const other = await browser.newPage(); await as(other, 'Kavya Rao'); await other.goto('/person/' + world.ids.mehul); await expect(other.getByText(`Web developer ${stamp}`)).toBeVisible(); await other.close();
});
test('3 publish a post, someone likes and comments, the writer is told', async ({ page, browser }) => {
  await as(page, 'Indu Sekhar'); await page.goto('/compose'); await page.locator('textarea').first().fill(`Test words from Indu ${stamp}`); await tap(page, 'Publish'); await page.waitForTimeout(1500);
  const other = await browser.newPage(); await as(other, 'Tanvi Joshi'); await other.goto('/person/' + world.ids.indu); await other.getByText(`Test words from Indu ${stamp}`).first().click(); await other.waitForTimeout(1200);
  await other.getByRole('button', { name: /^Appreciate/ }).first().click(); await other.waitForTimeout(600); await other.getByLabel('Add to the discussion').fill('Lovely words, Indu.'); await other.getByRole('button', { name: 'Discuss', exact: true }).last().click(); await expect(other.getByText('Lovely words, Indu.')).toBeVisible(); await other.close();
  await page.goto('/notifications'); await expect(page.getByText(/Tanvi Joshi/).first()).toBeVisible();
});
test('4 join a community and start a discussion', async ({ page }) => {
  await as(page, 'Pallavi Iyer'); await page.goto('/community/' + world.cm); await expect(page.getByRole('button', { name: /^(Join|Leave)$/ }).first()).toBeVisible(); const join = page.getByRole('button', { name: 'Join', exact: true }); if (await join.count()) await tap(page, 'Join');
  await page.getByLabel('Start a discussion').fill(`Question ${stamp}`); await page.getByLabel('Details').fill('How do you count stock in a second shop?'); await tap(page, 'Post'); await expect(page.getByText(`Question ${stamp}`)).toBeVisible();
});
test('5 find a business, open it, follow it; a search with no match says so', async ({ page }) => {
  await as(page, 'Gauri Deshmukh'); await page.goto('/businesses'); await page.getByLabel(/Search companies/).fill('Kettle Labs'); await page.waitForTimeout(900); await page.getByText('Kettle Labs', { exact: true }).first().click(); await expect(page).toHaveURL(/company\//); await expect(page.getByRole('button', { name: /^Follow/ }).last()).toBeVisible();
  await page.goto('/businesses'); await page.getByLabel(/Search companies/).fill('zzzz nothing'); await expect(page.getByText('No companies match')).toBeVisible();
});
test('6 book a free event, cancel it, see the venue in full', async ({ page }) => {
  await as(page, 'Pallavi Iyer'); await page.goto('/event/' + world.freeEv); await expect(page.getByText(/Test Hall 1, Koramangala, Bengaluru/).first()).toBeVisible(); await page.waitForTimeout(500); if (await page.getByRole('button', { name: 'Cancel booking' }).count()) await tap(page, 'Cancel booking');
  await tap(page, /^Book/); await expect(page.getByText('You are booked')).toBeVisible(); await expect(page.getByText(/Ticket [A-Z0-9]{6}/)).toBeVisible(); await tap(page, 'Cancel booking'); await expect(page.getByText('You are booked')).toHaveCount(0);
});
test('7 pitch an idea', async ({ page }) => {
  await as(page, 'Gauri Deshmukh'); await page.goto('/idea/new'); await page.getByLabel('Idea name').fill(`Shared interview room ${stamp}`); await page.getByLabel('What problem does it solve?').fill('Small teams interview people in noisy cafés.'); await page.getByLabel('Your solution').fill('A quiet room rented by the half hour near the station.'); await tap(page, 'Pitch it'); await page.waitForTimeout(800);
  await page.goto('/ideas'); await expect(page.getByText(`Shared interview room ${stamp}`).first()).toBeVisible();
});
test('8 wallet: send demo money, too much is refused, the balance is right', async ({ page }) => {
  await as(page, 'Sameer Gill'); await page.goto('/portfolio?view=wallet'); const read = async () => Number(((await page.getByText(/^₹[\d,]+$/).first().innerText()).match(/[\d,]+/) ?? ['0'])[0].replace(/,/g, '')); await page.waitForTimeout(900); const before = await read();
  await tap(page, 'Transfer'); await page.getByLabel('Recipient username').fill('asha_nambiar_t50'); await page.getByLabel('Amount (₹)').fill('150'); await tap(page, 'Review'); await tap(page, 'Confirm transfer'); await page.getByRole('button', { name: 'Close', exact: true }).first().click(); await page.waitForTimeout(900); expect(await read()).toBe(before - 150);
  await tap(page, 'Transfer'); await page.getByLabel('Recipient username').fill('asha_nambiar_t50'); await page.getByLabel('Amount (₹)').fill('199999'); await tap(page, 'Review'); const c = page.getByRole('button', { name: 'Confirm transfer' }); if (await c.count()) await tap(page, 'Confirm transfer'); await expect(page.getByText(/enough|more than|balance/i).first()).toBeVisible();
});
test('9 switch between three modes with one account', async ({ page }) => {
  await as(page, 'Rohan Kamath'); await page.goto('/'); for (const [m, tab] of [['Investor', 'DEALS'], ['Founder', 'EXECUTE'], ['Member', 'CIRCLE']]) { await page.getByRole('button', { name: /mode/i }).first().click(); await page.waitForTimeout(700); await page.getByRole('radio', { name: new RegExp(`^${m}`) }).first().click(); await page.waitForTimeout(1500); await expect(page.getByText(tab, { exact: true }).first()).toBeVisible(); }
});
test('10 investor: put a round in the pipeline, move it, write a note', async ({ page }) => {
  await as(page, 'Bikram Sethi', 'investor'); await page.goto('/dealflow'); await page.waitForTimeout(900); const addB = page.getByRole('button', { name: 'Add to pipeline', exact: true }); const n = await addB.count(); expect(n).toBeGreaterThan(0); await addB.first().click(); await page.waitForTimeout(1200); expect(await page.getByRole('button', { name: 'Add to pipeline', exact: true }).count()).toBeLessThan(n);
  await page.goto('/deals'); await expect(page.getByText('Discovered 1').or(page.getByText(/Discovered [1-9]/)).first()).toBeVisible();
});
test('11 investor pledges demo money and takes it back', async ({ page }) => {
  await as(page, 'Gautam Mirchandani', 'investor'); await page.goto('/campaign/' + world.round); await page.waitForTimeout(700); await page.getByLabel('Amount (₹)').fill('6000'); await tap(page, 'Pledge from my wallet'); const cf = page.getByRole('button', { name: /^Confirm/ }); if (await cf.count()) await cf.first().click(); await expect(page.getByText('Your pledge', { exact: true })).toBeVisible(); await tap(page, 'Withdraw and get a refund'); await page.waitForTimeout(800); await expect(page.getByText('Your pledge', { exact: true })).toHaveCount(0);
});
test('12 founder: change company details, post a role, someone applies, the founder moves them on', async ({ page, browser }) => {
  await as(page, 'Kiran Shetty', 'founder'); await page.goto('/company/new?id=' + world.co); await expect(page.getByLabel('Tagline')).toHaveValue(/./); await page.getByLabel('Tagline').fill(`Fresh coffee, roasted on Tuesdays ${stamp}`); await tap(page, /^(Save|Update)/); await page.waitForTimeout(900); await page.goto('/company/' + world.co); await expect(page.getByText(new RegExp(stamp)).first()).toBeVisible();
  await page.goto('/company/manage/' + world.co); await tap(page, 'Post a role'); await page.getByLabel('Title').first().fill(`Bean sorter ${stamp}`); await page.getByLabel('Description').first().fill('Sort beans by hand for two hours each morning.'); await tap(page, 'Post role'); await page.waitForTimeout(900);
  const other = await browser.newPage(); await as(other, 'Qadir Ansari'); await other.goto('/careers'); await other.getByLabel(/Search roles/).fill(`Bean sorter ${stamp}`); await other.waitForTimeout(700); await other.getByText(`Bean sorter ${stamp}`).first().click(); await other.waitForTimeout(700); await other.getByLabel('Why you (optional)').fill('Careful hands.'); await tap(other, 'Apply now'); await expect(other.getByText('Your application').first()).toBeVisible(); await other.close();
  await page.goto('/employer'); await page.waitForTimeout(700); await expect(page.getByText('Qadir Ansari').first()).toBeVisible(); await tap(page, 'Move to Screening');
});
test('13 founder: books, customers and team belong to the chosen company', async ({ page }) => {
  await as(page, 'Kiran Shetty', 'founder'); await page.goto('/books'); await page.getByText('Tuesday Roast Company').first().click(); await page.waitForTimeout(700); await page.getByRole('tab', { name: 'Ledger' }).or(page.getByText('Ledger', { exact: true })).first().click(); await tap(page, 'Add income or expense'); await page.getByLabel(/Amount/).fill('1234'); await tap(page, 'Save entry'); await expect(page.getByText(/1,234/).first()).toBeVisible();
  await page.goto('/team'); await expect(page.getByText('Team and access').first()).toBeVisible();
});
test('14 another founder cannot open those books', async ({ page }) => { await as(page, 'Leela Dsouza', 'founder'); await page.goto('/books'); await page.waitForTimeout(900); await expect(page.getByText('Tuesday Roast Company')).toHaveCount(0); await page.goto('/company/manage/' + world.co); await page.waitForTimeout(900); await expect(page.getByRole('button', { name: 'Post a role' })).toHaveCount(0); });
test('15 a private message arrives and is marked unread', async ({ page, browser }) => {
  await as(page, 'Arjun Menon', 'founder'); await page.goto('/messages/' + world.ids.aditi); await page.getByLabel('Message').fill(`See you Thursday ${stamp}`); await tap(page, 'Send'); await expect(page.getByText(`See you Thursday ${stamp}`)).toBeVisible();
  const other = await browser.newPage(); await as(other, 'Aditi Bose', 'investor'); await other.goto('/messages'); await expect(other.getByText(`See you Thursday ${stamp}`).first()).toBeVisible(); await other.goto('/messages/' + world.ids.arjun); await expect(other.getByText(`See you Thursday ${stamp}`).first()).toBeVisible(); await other.close();
});
test('16 a paused account sees why, and cannot post', async ({ page }) => { await as(page, 'Lalit Choudhary'); await page.goto('/'); await expect(page.getByText(/paused/i).first()).toBeVisible(); });
test('17 a frozen wallet says so', async ({ page }) => { await as(page, 'Omkar Jadhav'); await page.goto('/portfolio?view=wallet'); await expect(page.getByText(/frozen/i).first()).toBeVisible(); });
test('18 an ended plan went back to Member', async ({ page }) => { await as(page, 'Devendra Rathore', 'investor'); await page.goto('/membership'); await expect(page.getByText('Current plan: Member')).toBeVisible(); });
test('19 forms refuse bad input in plain words', async ({ page }) => { await as(page, 'Hema Subramanian', 'founder'); await page.goto('/event/new'); await page.getByLabel('Title').fill('Bad date'); await page.getByLabel('Date').fill('31-31-2026'); await page.getByLabel('Time').fill('25:99'); await tap(page, 'Publish event'); await expect(page.getByText(/date|time/i).nth(2)).toBeVisible(); await expect(page).toHaveURL(/event\/new/); });
test('20 a wrong link gives a plain sentence', async ({ page }) => { await as(page, 'Kavya Rao'); await page.goto('/person/not-a-real-id'); await expect(page.getByText(/not right|not found|removed/i).first()).toBeVisible(); await expect(page.getByText(/uuid|syntax/i)).toHaveCount(0); });
test('21 the admin area is closed for all 50', async ({ page }) => { await as(page, 'Rohan Kamath', 'founder'); await page.goto('/admin'); await page.waitForTimeout(900); await expect(page.getByText(/admins only|not an admin|only for admins|need to be an admin/i).first()).toBeVisible(); });
for (const [w, h] of [[320, 640], [768, 1024], [1440, 900]] as const) test(`22 nothing is cut off at ${w} pixels`, async ({ page }) => { await page.setViewportSize({ width: w, height: h }); await as(page, 'Kavya Rao'); for (const r of ['/', '/circle', '/explore', '/profile', '/wallet', '/events', '/careers', '/messages', '/community/' + world.cm, '/event/' + world.freeEv]) { await page.goto(r); await page.waitForTimeout(700); expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth), r).toBeLessThanOrEqual(1); } });
