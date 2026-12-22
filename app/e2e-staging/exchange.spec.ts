import { expect, test, type Browser, type Page } from '@playwright/test';
import { signIn, world } from './people';

// Phase 1 (Talk), tapped on the real screens against the staging database: group chats, replies, reactions, polls, files,
// a voice message from the browser's pretend microphone, search, reporting a message, private communities and a company channel.

test.use({
  permissions: ['microphone', 'camera'],
  launchOptions: { executablePath: process.env.CHROME_PATH || undefined, args: ['--no-sandbox', '--disable-background-networking', '--disable-component-update', '--disable-sync', '--no-first-run', '--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream'] },
});
test.describe.configure({ mode: 'serial' });

const BASE = 'http://127.0.0.1:8100';
const crash: string[] = [];
test.beforeEach(({ page }) => { page.on('pageerror', (e) => crash.push(e.message)); });
test.afterEach(() => { expect(crash.splice(0), 'no crashes').toEqual([]); });
const press = async (page: Page, name: string | RegExp) => { await page.getByRole('button', { name, exact: typeof name === 'string' ? true : undefined }).last().click(); await page.waitForTimeout(700); };
async function token(who: string) { return (await (await fetch(`${BASE}/auth/v1/token?grant_type=password`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ email: `${who}@staging.test`, password: 'Staging-Pass-1' }) })).json()).access_token as string; }
async function rest(who: string, method: string, path: string, body?: unknown) {
  const r = await fetch(`${BASE}/rest/v1/${path}`, { method, headers: { 'content-type': 'application/json', authorization: `Bearer ${await token(who)}`, prefer: 'return=representation' }, body: body ? JSON.stringify(body) : undefined });
  return { s: r.status, b: await r.json().catch(() => null) };
}
async function as(browser: Browser, who: string, path: string) { const ctx = await browser.newContext({ permissions: ['microphone', 'camera'] }); const p = await ctx.newPage(); p.on('pageerror', (e) => crash.push(e.message)); await signIn(p, who); await p.goto(path); await p.waitForTimeout(1500); return p; }
const tag = Date.now().toString(36).slice(-5);
const group = `Seed round ${tag}`;
let groupId = '';

test('setup: Meera and Karan are connected', async () => {
  const have = await rest('member', 'GET', `connections?or=(and(requester_id.eq.${world.ids.member},addressee_id.eq.${world.ids.member2}),and(requester_id.eq.${world.ids.member2},addressee_id.eq.${world.ids.member}))`);
  if (!have.b?.length) { const c = await rest('member', 'POST', 'connections', { addressee_id: world.ids.member2 }); expect(c.s).toBeLessThan(300); expect((await rest('member2', 'PATCH', `connections?id=eq.${c.b[0].id}`, { status: 'accepted' })).s).toBeLessThan(300); }
  else if (have.b[0].status !== 'accepted') await rest(have.b[0].requester_id === world.ids.member ? 'member2' : 'member', 'PATCH', `connections?id=eq.${have.b[0].id}`, { status: 'accepted' });
});

test('Messages keeps its title and words, and adds search and New group', async ({ page }) => {
  await signIn(page, 'member'); await page.goto('/messages'); await page.waitForTimeout(1500);
  await expect(page.getByText('Messages', { exact: true }).first()).toBeVisible();
  await expect(page.getByText('Direct chats with your connections.')).toBeVisible();
  await expect(page.getByLabel('Search messages')).toBeVisible();
  await expect(page.getByRole('button', { name: 'New group', exact: true })).toBeVisible();
});

test('a member starts a group with two connections, writes, replies, reacts and sends a poll', async ({ page }) => {
  await signIn(page, 'member'); await page.goto('/messages/new-group'); await page.waitForTimeout(1500);
  await page.getByLabel('Group name').fill(group);
  await page.getByRole('checkbox', { name: 'Farah Khan' }).click(); await page.getByRole('checkbox', { name: 'Karan Shah' }).click();
  await press(page, 'Create group');
  await expect(page).toHaveURL(/\/messages\/group\/[0-9a-f-]{36}/); groupId = page.url().split('/').pop()!.split('?')[0];
  await expect(page.getByText(group).first()).toBeVisible();
  await expect(page.getByText(/started the group/)).toBeVisible();
  await expect(page.getByText(/3 people/)).toBeVisible();
  await page.getByLabel('Message', { exact: true }).fill('Hello group, pitch deck is ready'); await press(page, 'Send');
  await expect(page.getByText('Hello group, pitch deck is ready')).toBeVisible();
  // Reply
  await page.getByRole('button', { name: 'Reply, react and more' }).last().click(); await page.waitForTimeout(500);
  await press(page, 'Reply');
  await expect(page.getByText(/Replying to You/)).toBeVisible();
  await page.getByLabel('Message', { exact: true }).fill('Sharing it tonight'); await press(page, 'Send');
  await expect(page.getByText('Sharing it tonight')).toBeVisible();
  await expect(page.getByRole('button', { name: /^Reply to You: Hello group/ })).toBeVisible();
  // Reaction
  await page.getByRole('button', { name: 'Reply, react and more' }).last().click(); await page.waitForTimeout(500);
  await press(page, 'React with 🎉');
  await expect(page.getByRole('button', { name: /^🎉 1, yours/ }).last()).toBeVisible({ timeout: 8000 });
  // Poll
  await press(page, 'Attach a file, recording or poll'); await press(page, 'Poll');
  await page.getByLabel('Question').fill('Demo day: Friday or Saturday?'); await page.getByLabel('Answer 1').fill('Friday'); await page.getByLabel('Answer 2').fill('Saturday');
  await press(page, 'Send poll');
  await expect(page.getByText('Demo day: Friday or Saturday?')).toBeVisible();
  await page.getByRole('radio', { name: /^Friday/ }).click(); await page.waitForTimeout(1500);
  await expect(page.getByText(/1 of 3 voted/)).toBeVisible();
});

test('a file and a voice message are sent, and only group members can open them', async ({ page }) => {
  await signIn(page, 'member'); await page.goto(`/messages/group/${groupId}`); await page.waitForTimeout(1800);
  await press(page, 'Attach a file, recording or poll');
  const [chooser] = await Promise.all([page.waitForEvent('filechooser'), page.getByRole('button', { name: 'File or photo', exact: true }).click()]);
  await chooser.setFiles({ name: 'term-sheet-notes.txt', mimeType: 'text/plain', buffer: Buffer.from('Valuation notes for the group') });
  await expect(page.getByRole('button', { name: 'Open term-sheet-notes.txt' })).toBeVisible({ timeout: 10000 });
  // Voice: the browser's pretend microphone records for about 2 seconds.
  await press(page, 'Attach a file, recording or poll'); await press(page, 'Record a voice message');
  await expect(page.getByText(/Recording voice/)).toBeVisible(); await page.waitForTimeout(2300);
  await press(page, 'Send recording');
  await expect(page.locator('audio[aria-label^="Voice recording"]')).toBeVisible({ timeout: 10000 });
  const files = await rest('member', 'GET', `group_messages?conversation_id=eq.${groupId}&file_path=not.is.null&select=file_path,file_kind,file_seconds`);
  expect(files.b.map((x: { file_kind: string }) => x.file_kind).sort()).toEqual(['file', 'voice']);
  expect(files.b.find((x: { file_kind: string }) => x.file_kind === 'voice').file_seconds).toBeGreaterThanOrEqual(1);
  // An outsider (the investor) cannot open the file, even with its exact path.
  const path = files.b.find((x: { file_kind: string }) => x.file_kind === 'file').file_path;
  const out = await fetch(`${BASE}/storage/v1/object/sign/chat-files/${path}`, { method: 'POST', headers: { 'content-type': 'application/json', authorization: `Bearer ${await token('investor')}` }, body: JSON.stringify({ expiresIn: 60 }) });
  expect(out.status).toBeGreaterThanOrEqual(400);
  const inn = await fetch(`${BASE}/storage/v1/object/sign/chat-files/${path}`, { method: 'POST', headers: { 'content-type': 'application/json', authorization: `Bearer ${await token('founder')}` }, body: JSON.stringify({ expiresIn: 60 }) });
  expect(inn.status).toBe(200);
});

test('another member sees the group, the names and the voice message, and votes; search finds the message', async ({ browser }) => {
  const f = await as(browser, 'founder', '/messages');
  await expect(f.getByText('Groups', { exact: true })).toBeVisible();
  await expect(f.getByText(group)).toBeVisible();
  await f.getByText(group).click(); await f.waitForTimeout(1800);
  await expect(f.getByText('Hello group, pitch deck is ready').first()).toBeVisible();
  await expect(f.locator('audio[aria-label^="Voice recording"]')).toBeVisible();        // the voice message plays for other members too
  await expect(f.getByText('Meera Joshi', { exact: true }).filter({ visible: true }).first()).toBeVisible();          // names show on other people's messages
  await f.getByRole('radio', { name: /^Saturday/ }).click(); await f.waitForTimeout(1500);
  await expect(f.getByText(/2 of 3 voted/)).toBeVisible();
  await f.goto('/messages'); await f.waitForTimeout(1500);
  await f.getByLabel('Search messages').fill('pitch deck'); await f.waitForTimeout(1500);
  await f.getByRole('button', { name: new RegExp(`${group} · group`) }).first().click(); await f.waitForTimeout(1500);
  await expect(f).toHaveURL(new RegExp(`/messages/group/${groupId}\\?m=`));
  await f.context().close();
});

test('group admin tools: only admins post, members list, leave', async ({ browser }) => {
  const m = await as(browser, 'member', `/messages/group/${groupId}`);
  await m.getByRole('button', { name: /Open the group details/ }).click(); await m.waitForTimeout(600);
  await press(m, 'Only admins post');
  const k = await as(browser, 'member2', `/messages/group/${groupId}`);
  await expect(k.getByText('Only the group admins can post here.')).toBeVisible();
  const refused = await rest('member2', 'POST', 'group_messages', { conversation_id: groupId, body: 'sneaky' });
  expect(refused.s).toBeGreaterThanOrEqual(400);                              // the database refuses too, not only the screen
  await press(m, 'Everyone can post'); await m.context().close();
  await k.reload(); await k.waitForTimeout(1800);
  await k.getByRole('button', { name: /Open the group details/ }).click(); await k.waitForTimeout(600);
  await press(k, 'Leave group');
  await expect(k).toHaveURL(/\/messages$/);
  await k.context().close();
});

test('one-to-one chat keeps its words and gains reactions, reporting (an admin removes the message), replies and photos', async ({ browser }) => {
  const m = await as(browser, 'member', `/messages/${world.ids.founder}`);
  await expect(m.getByLabel('Message', { exact: true })).toBeVisible(); await expect(m.getByPlaceholder('Write a message')).toBeVisible();
  const words = `This is spam test ${tag}`;
  await m.getByLabel('Message', { exact: true }).fill(words); await press(m, 'Send');
  await expect(m.getByText(words)).toBeVisible();
  await expect(m.getByText(/· Sent$|· Seen$/).last()).toBeVisible();
  await m.getByRole('button', { name: 'Reply, react and more' }).last().click(); await m.waitForTimeout(400);
  await press(m, 'React with 👍'); await expect(m.getByRole('button', { name: /^👍 1, yours/ }).last()).toBeVisible({ timeout: 8000 });
  await m.context().close();
  const f = await as(browser, 'founder', `/messages/${world.ids.member}`);
  await expect(f.getByText(words)).toBeVisible();
  await f.getByRole('button', { name: 'Reply, react and more' }).last().click(); await f.waitForTimeout(400);
  await press(f, 'Report');
  await f.getByLabel('What is wrong?').fill('Testing the report of a chat message'); await press(f, 'Send report');
  await f.context().close();
  const a = await as(browser, 'admin', '/admin');
  await a.getByRole('tab', { name: 'Reports', exact: true }).click(); await a.waitForTimeout(1200);
  await expect(a.getByText(`“${words}”`)).toBeVisible();
  await a.getByRole('button', { name: 'Remove message', exact: true }).last().click(); await a.waitForTimeout(1500);
  await expect(a.getByText(`“${words}”`)).toHaveCount(0);
  const left = await rest('member', 'GET', `messages?body=eq.${encodeURIComponent(words)}&select=id`);
  expect(left.b.length).toBe(0);
  await a.context().close();
  // Reply and a photo in the one-to-one chat.
  const m2 = await as(browser, 'member', `/messages/${world.ids.founder}`);
  await m2.getByLabel('Message', { exact: true }).fill(`Agenda ${tag}`); await press(m2, 'Send'); await expect(m2.getByText(`Agenda ${tag}`)).toBeVisible();
  await m2.getByRole('button', { name: 'Reply, react and more' }).last().click(); await m2.waitForTimeout(400); await press(m2, 'Reply');
  await m2.getByLabel('Message', { exact: true }).fill('Adding the venue photo'); await press(m2, 'Send');
  await expect(m2.getByRole('button', { name: new RegExp(`^Reply to You: Agenda ${tag}`) })).toBeVisible();
  await press(m2, 'Attach a file, recording or poll');
  const [ch] = await Promise.all([m2.waitForEvent('filechooser'), m2.getByRole('button', { name: 'File or photo', exact: true }).click()]);
  await ch.setFiles({ name: 'venue.png', mimeType: 'image/png', buffer: Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64') });
  await expect(m2.getByRole('img', { name: /Photo: venue\.png/ }).or(m2.getByLabel(/Photo: venue\.png/))).toBeVisible({ timeout: 10000 });
  const photo = await rest('founder', 'GET', `messages?sender_id=eq.${world.ids.member}&file_kind=eq.image&select=file_path,file_name`);
  expect(photo.b.some((x: { file_name: string }) => x.file_name === 'venue.png')).toBe(true);
  await m2.context().close();
});

test('a private community: people ask to join, the owner lets them in', async ({ browser }) => {
  const name = `Angels circle ${tag}`;
  const f = await as(browser, 'founder', '/communities');
  await press(f, 'Create a community');
  await f.getByLabel('Name').fill(name); await f.getByLabel('Topic (optional)').fill('Angel investing');
  await press(f, 'Private: people ask to join'); await press(f, 'Create');
  await expect(f).toHaveURL(/\/community\/[0-9a-f-]{36}/); const cid = f.url().split('/').pop()!;
  await expect(f.getByText('🔒 Private')).toBeVisible();
  await f.getByLabel('Start a discussion').fill('Welcome'); await f.getByLabel('Details').fill('Members-only notes go here.'); await press(f, 'Post');
  const k = await as(browser, 'member2', '/communities');
  await k.getByLabel('Search communities').fill(name); await k.waitForTimeout(500);
  await expect(k.getByText('Members only').first()).toBeVisible();
  await press(k, 'Ask to join'); await expect(k.getByRole('button', { name: 'Asked · take back' })).toBeVisible();
  await k.goto(`/community/${cid}`); await k.waitForTimeout(1500);
  await expect(k.getByText('Members-only notes go here.')).toHaveCount(0);   // the discussions stay hidden
  await expect(k.getByText(/You asked to join/)).toBeVisible();
  await f.reload(); await f.waitForTimeout(1800);
  await expect(f.getByText('Asking to join · 1')).toBeVisible();
  await press(f, 'Let in'); await expect(f.getByText('Asking to join · 1')).toHaveCount(0);
  await k.reload(); await k.waitForTimeout(1800);
  await expect(k.getByText('Members-only notes go here.')).toBeVisible();
  await f.context().close(); await k.context().close();
});

test("a company channel: the team starts discussions, members reply", async ({ browser }) => {
  const f = await as(browser, 'founder', `/company/${world.co}`);
  const open = f.getByRole('button', { name: 'Open a channel', exact: true });
  if (await open.count()) await open.click(); else await f.getByRole('button', { name: 'Channel', exact: true }).click();
  await f.waitForTimeout(1800);
  await expect(f).toHaveURL(/\/community\/[0-9a-f-]{36}/); const cid = f.url().split('/').pop()!;
  await expect(f.getByText('Company channel')).toBeVisible();
  await f.getByLabel('Start a discussion').fill(`Launch update ${tag}`); await f.getByLabel('Details').fill('We ship on Monday.'); await press(f, 'Post');
  const m = await as(browser, 'member', `/community/${cid}`);
  await press(m, 'Join'); await m.waitForTimeout(800);
  await expect(m.getByText("Only the company's team starts discussions in this channel. You can reply to them.")).toBeVisible();
  await m.getByLabel('Reply').first().fill('Congratulations!'); await press(m, 'Reply');
  await expect(m.getByText('Congratulations!')).toBeVisible();
  const own = await rest('member', 'POST', 'threads', { community_id: cid, title: 'Not allowed', body: 'members cannot start one' });
  expect(own.s).toBeGreaterThanOrEqual(400);
  await m.goto(`/company/${world.co}`); await m.waitForTimeout(1500);
  await expect(m.getByRole('button', { name: 'Channel', exact: true })).toBeVisible();
  await f.context().close(); await m.context().close();
});

test('a guest can read but sees no New group button', async ({ page }) => {
  await signIn(page, 'guest'); await page.goto('/messages'); await page.waitForTimeout(1500);
  await expect(page.getByText('Messages', { exact: true }).first()).toBeVisible();
  await expect(page.getByRole('button', { name: 'New group', exact: true })).toHaveCount(0);
});
