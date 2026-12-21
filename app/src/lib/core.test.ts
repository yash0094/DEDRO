import assert from 'node:assert/strict';
import { test } from 'node:test';
import { CATEGORIES, inCategory, modeBoost } from './core.ts';

const P = (id: string, o = {}) => ({ id, author_id: 'a' + id, company_id: null as string | null, topic: 'general', format: 'update', ...o });
const none = { connected: new Set<string>(), followedCompanies: new Set<string>(), followedPeople: new Set<string>() };

test('categories keep the required order', () => {
  assert.deepEqual(CATEGORIES.map((c) => c[1]), ['FOR YOU', 'CONNECTED', 'BUSINESS', 'TASKS', 'FINANCE']);
});
test('modeBoost reorders but never adds or removes', () => {
  const l = [P('1'), P('2'), P('3'), P('4', { topic: 'finance' }), P('5')];
  const out = modeBoost(l, 'investor');
  assert.equal(out.length, 5);
  assert.deepEqual(out.map((x) => x.id).sort(), ['1', '2', '3', '4', '5']);
  assert.equal(out[0].id, '4');
  assert.deepEqual(modeBoost(l, 'user', 0).map((x) => x.id), ['1', '2', '3', '4', '5']);
});
test('connected means accepted connections, followed people or followed companies only', () => {
  assert.equal(inCategory(P('1'), 'connected', none), false);
  assert.equal(inCategory(P('1'), 'connected', { ...none, connected: new Set(['a1']) }), true);
  assert.equal(inCategory(P('1', { company_id: 'c' }), 'connected', { ...none, followedCompanies: new Set(['c']) }), true);
});
test('business, tasks and finance pick their own posts', () => {
  assert.equal(inCategory(P('1', { topic: 'business' }), 'business', none), true);
  assert.equal(inCategory(P('1'), 'business', none), false);
  assert.equal(inCategory(P('1', { format: 'opportunity' }), 'tasks', none), true);
  assert.equal(inCategory(P('1', { topic: 'finance' }), 'finance', none), true);
  assert.equal(inCategory(P('1', { topic: 'finance' }), 'tasks', none), false);
});
