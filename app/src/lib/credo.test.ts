import assert from 'node:assert/strict';
import { test } from 'node:test';
import { connectState, CONNECT_LABEL, investorsShown, parseCounts, short, tabsFor } from './credo.ts';

test('connect states', () => {
  assert.equal(connectState(null, 'me'), 'connect');
  assert.equal(connectState({ status: 'pending', requester_id: 'me' }, 'me'), 'pending');
  assert.equal(connectState({ status: 'pending', requester_id: 'you' }, 'me'), 'incoming');
  assert.equal(connectState({ status: 'accepted', requester_id: 'you' }, 'me'), 'connected');
  assert.equal(connectState({ status: 'declined', requester_id: 'me' }, 'me'), 'declined');
  assert.equal(CONNECT_LABEL.pending, 'Request pending');
});
test('investors tile privacy', () => {
  assert.equal(investorsShown(5, { own: true, publicView: false, enabled: false }), 5);
  assert.equal(investorsShown(5, { own: true, publicView: true, enabled: false }), null);
  assert.equal(investorsShown(5, { own: false, publicView: false, enabled: false }), null);
  assert.equal(investorsShown(5, { own: false, publicView: false, enabled: true }), 5);
  assert.equal(investorsShown(null, { own: true, publicView: false, enabled: true }), null);
});
test('saved tab is owner only', () => {
  assert.deepEqual(tabsFor(true, false).map((t) => t[0]), ['posts', 'videos', 'saved', 'documents']);
  assert.deepEqual(tabsFor(true, true).map((t) => t[0]), ['posts', 'videos', 'documents']);
  assert.deepEqual(tabsFor(false, false).map((t) => t[0]), ['posts', 'videos', 'documents']);
});
test('counts and short numbers', () => {
  assert.deepEqual(parseCounts({ posts: 3, network: '4', connected: 2 }), { posts: 3, network: 4, connected: 2 });
  assert.deepEqual(parseCounts(null), { posts: 0, network: 0, connected: 0 });
  assert.equal(short(999), '999'); assert.equal(short(1200), '1.2K'); assert.equal(short(2000000), '2M');
});
