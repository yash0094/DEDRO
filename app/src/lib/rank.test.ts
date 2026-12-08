import assert from 'node:assert/strict';
import { test } from 'node:test';
import { rankPosts } from './rank.ts';

const now = Date.parse('2026-12-08T12:00:00Z');
const post = (id: string, company_id: string, hoursAgo: number, label = 'business_update') =>
  ({ id, company_id, label, created_at: new Date(now - hoursAgo * 36e5).toISOString() });

test('followed company beats a slightly newer stranger', () => {
  const out = rankPosts([post('a', 'x', 1), post('b', 'y', 6)], { following: new Set(['y']), likedCompanies: new Set(), now });
  assert.equal(out[0].id, 'b');
});

test('very old followed post loses to a fresh one', () => {
  const out = rankPosts([post('old', 'y', 24 * 30), post('new', 'x', 1)], { following: new Set(['y']), likedCompanies: new Set(), now });
  assert.equal(out[0].id, 'new');
});

test('one company does not fill the top of the feed', () => {
  const posts = [post('1', 'x', 1), post('2', 'x', 2), post('3', 'x', 3), post('4', 'y', 4)];
  const out = rankPosts(posts, { following: new Set(), likedCompanies: new Set(), now });
  assert.ok(out.slice(0, 3).some((p) => p.company_id === 'y'));
});

test('keeps every post exactly once', () => {
  const posts = [post('1', 'x', 1), post('2', 'y', 2), post('3', 'z', 3)];
  const out = rankPosts(posts, { following: new Set(), likedCompanies: new Set(), now });
  assert.deepEqual(out.map((p) => p.id).sort(), ['1', '2', '3']);
});
