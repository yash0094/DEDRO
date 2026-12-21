import { test } from 'node:test';
import assert from 'node:assert/strict';
import { activeTab, HOME, TAB_ROUTES, TABS, tabPath, validTab } from './tabs.ts';

test('each environment has exactly four tabs, in the agreed order', () => {
  assert.deepEqual(TABS.user.map((t) => t[1]), ['CORE', 'CIRCLE', 'EXPLORE', 'CREDO']);
  assert.deepEqual(TABS.investor.map((t) => t[1]), ['INTEL', 'DEALS', 'CAPITAL', 'CREDO']);
  assert.deepEqual(TABS.founder.map((t) => t[1]), ['PULSE', 'VENTURE', 'EXECUTE', 'CREDO']);
});
test('every tab has a page file, an icon, and CREDO is the same page everywhere', () => {
  for (const m of ['user', 'investor', 'founder'] as const) {
    assert.equal(new Set(TABS[m].map((t) => t[0])).size, 4);
    for (const [route, label, icon] of TABS[m]) { assert.ok((TAB_ROUTES as readonly string[]).includes(route), route); assert.ok(label && icon); }
    assert.deepEqual(TABS[m][3], ['profile', 'CREDO', 'user']);
  }
});
test('each environment starts on its own first tab', () => {
  for (const m of ['user', 'investor', 'founder'] as const) assert.equal(HOME[m], tabPath(TABS[m][0][0]));
  assert.equal(HOME.user, '/');
});
test('pages outside the bar light up the tab they belong to, or nothing', () => {
  assert.equal(activeTab('user', 'events'), 'circle');
  assert.equal(activeTab('user', 'ideas'), 'index');
  assert.equal(activeTab('user', 'portfolio'), null);   // the wallet is opened from the menu, not the bar
  assert.equal(activeTab('investor', 'portfolio'), 'portfolio');
  assert.equal(activeTab('founder', 'index'), null);
  assert.equal(activeTab('founder', 'execute'), 'execute');
});
test('a remembered tab only counts inside its own environment', () => {
  assert.equal(validTab('founder', 'venture'), 'venture');
  assert.equal(validTab('founder', 'intel'), null);
  assert.equal(validTab('user', 42), null);
});
