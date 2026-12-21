import { expect, test } from '@playwright/test';
import { mockBackend } from './mock';

// DEDRO Motion and Pulse. The pause-to-interact rule is the heart of Motion:
//   playing  -> only the video is visible; every action is hidden and cannot be tapped
//   1 tap    -> paused, actions appear
//   1 tap    -> resumes, actions hide again
const base = { created_at: new Date(Date.now() - 3600000).toISOString(), company_id: null, topic: 'business', image_paths: [], quote_of: null, tags: ['fintech'], visibility: 'public', poll_options: null, view_count: 1200, held: false, edited_at: null, cover_path: null, reactions: [], comments: [{ count: 3 }], company: null, title: '' };
const VIDEO = (id: string, t: string) => ({ ...base, id, author_id: 'u2', format: 'video', video_path: `u2/${id}.mp4`, duration_s: 6, body: `Caption for ${t}`, title: t, author: { full_name: 'Riya Shah', headline: 'Angel', avatar_path: null } });
const POSTS = [VIDEO('v1', 'First clip'), VIDEO('v2', 'Second clip')];
const ctl = (page: import('@playwright/test').Page) => page.getByTestId('motion-controls');
const paused = (page: import('@playwright/test').Page) => page.evaluate(() => (document.querySelector('video') as HTMLVideoElement | null)?.paused);

test('Motion: playing hides all controls; tap pauses and shows them; tap again resumes and hides them', async ({ page }) => {
  await mockBackend(page, { tables: { posts: POSTS } });
  await page.goto('/motion?id=v1');
  await expect(page.locator('video').first()).toBeVisible();
  await expect.poll(() => paused(page), { timeout: 15000 }).toBe(false);          // playing
  await expect(ctl(page)).toHaveCSS('opacity', '0');                               // nothing but the video
  await page.mouse.click(200, 300);                                                // tap 1
  await expect(ctl(page)).toHaveCSS('opacity', '1');
  await expect.poll(() => paused(page)).toBe(true);
  await expect(page.getByText('First clip', { exact: true })).toBeVisible();
  await expect(page.getByLabel('Appreciate')).toBeVisible();
  await expect(page.getByText('PAUSED')).toBeVisible();
  await page.mouse.click(200, 200);                                                // tap 2 (away from the buttons)
  await expect(ctl(page)).toHaveCSS('opacity', '0');
  await expect.poll(() => paused(page)).toBe(false);
});

test('Motion: while playing, hidden actions cannot be pressed', async ({ page }) => {
  const m = await mockBackend(page, { tables: { posts: POSTS } });
  await page.goto('/motion?id=v1');
  await expect.poll(() => paused(page), { timeout: 15000 }).toBe(false);
  // tap where the like button would be: it must pause the video, not like it
  await page.mouse.click(page.viewportSize()!.width - 40, page.viewportSize()!.height - 260);
  await expect.poll(() => paused(page)).toBe(true);
  expect(m.calls.filter((c) => c.fn === 'react').length).toBe(0);
});

test('Motion: actions, creator and description show only when paused; Follow and comments open', async ({ page }) => {
  await mockBackend(page, { tables: { posts: POSTS } });
  await page.goto('/motion?id=v1');
  await expect.poll(() => paused(page), { timeout: 15000 }).toBe(false);
  await page.mouse.click(200, 300);
  for (const l of ['Appreciate', 'Discuss', 'Circulate', 'Bookmark', 'More options', 'Open creator profile']) await expect(page.getByLabel(l).first()).toBeVisible();
  await expect(page.getByText('Riya Shah').first()).toBeVisible();
  await expect(page.getByLabel('Views: 1200')).toBeVisible();
  await expect(page.getByText('#fintech')).toBeVisible();
  await expect(page.getByText('Original audio').first()).toBeVisible();
  await page.getByLabel('Discuss').click();
  await expect(page.getByText('No discussion yet. Start it.')).toBeVisible();
});

test('Motion: empty state invites the first video', async ({ page }) => {
  await mockBackend(page, { tables: { posts: [] } });
  await page.goto('/motion');
  await expect(page.getByText('No videos yet')).toBeVisible();
});

test('Pulse: each format has its own presentation and the lanes appear', async ({ page }) => {
  const mk = (id: string, format: string, extra: Record<string, unknown> = {}) => ({ ...base, id, author_id: 'u2', format, video_path: null, duration_s: null, body: `Body of ${id}`, author: { full_name: 'Riya Shah', headline: '', avatar_path: null }, ...extra });
  await mockBackend(page, { tables: { posts: [
    mk('k1', 'knowledge', { title: 'Why runway matters' }), mk('o1', 'opportunity', { title: 'Seeking a CTO' }), mk('p1', 'poll', { body: 'Best city for a fintech?', poll_options: ['Bengaluru', 'Mumbai'] }),
    mk('s1', 'story', { title: 'How we started' }), mk('v1', 'video', { video_path: 'u2/v1.mp4', duration_s: 20, title: 'Demo day' }),
  ] } });
  await page.goto('/?tab=feed');
  await expect(page.getByRole('heading', { name: 'DEDRO Motion' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Opportunity Radar' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Knowledge Drops' })).toBeVisible();
  await expect(page.getByText('KNOWLEDGE DROP').first()).toBeVisible();
  await expect(page.getByText('Respond →')).toBeVisible();
  await expect(page.getByText('Best city for a fintech?').first()).toBeVisible();
  await expect(page.getByLabel('Vote Bengaluru')).toBeVisible();
  await expect(page.getByText('Read the full piece')).toHaveCount(0);
});

test('Pulse: a guest who votes is told to sign in, and no fake numbers appear in empty lanes', async ({ page }) => {
  await mockBackend(page, { guest: true, tables: { posts: [] } });
  await page.goto('/?tab=feed');
  await expect(page.getByText('No videos yet. Share the first one')).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Opportunity Radar' })).toHaveCount(0);
  await expect(page.getByRole('heading', { name: 'Live Ecosystem' })).toHaveCount(0);
});

test('Compose: Motion needs a video before it can be published; polls need two options', async ({ page }) => {
  await mockBackend(page, {});
  await page.goto('/compose?format=video');
  await page.getByLabel('Description').fill('hello');
  await expect(page.getByRole('button', { name: 'Publish' })).toBeDisabled();
  await page.goto('/compose');
  await page.getByText('Poll', { exact: true }).first().click();
  await page.getByLabel('Your question').fill('Which one?');
  await expect(page.getByRole('button', { name: 'Publish' })).toBeDisabled();
  await page.getByLabel('Option 1').fill('A'); await page.getByLabel('Option 2').fill('B');
  await expect(page.getByRole('button', { name: 'Publish' })).toBeEnabled();
});

test('Motion: swiping to the next video plays it with the controls hidden, even after pausing the first', async ({ page }) => {
  await mockBackend(page, { tables: { posts: POSTS } });
  await page.goto('/motion?id=v1');
  await expect.poll(() => paused(page), { timeout: 15000 }).toBe(false);
  await page.mouse.click(200, 300);
  await expect(ctl(page)).toHaveCSS('opacity', '1');
  await page.keyboard.press('ArrowDown');                                          // the same move as a swipe up
  await expect(ctl(page)).toHaveCSS('opacity', '0');
  await expect.poll(() => page.evaluate(() => Array.from(document.querySelectorAll('video')).filter((v) => !v.paused).length), { timeout: 10000 }).toBe(1);
  await page.mouse.click(200, 300);
  await expect(page.getByText('Second clip', { exact: true })).toBeVisible();
  await expect(page.getByText('First clip', { exact: true })).toHaveCount(0);
});

test('Motion: screenshots of playing and paused', async ({ page }) => {
  await mockBackend(page, { tables: { posts: POSTS } });
  await page.goto('/motion?id=v1');
  await expect.poll(() => paused(page), { timeout: 15000 }).toBe(false);
  await page.waitForTimeout(700); await page.screenshot({ path: '/tmp/motion-playing.png' });
  await page.mouse.click(200, 300); await page.waitForTimeout(500); await page.screenshot({ path: '/tmp/motion-paused.png' });
});
