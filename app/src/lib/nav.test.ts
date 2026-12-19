import { test } from 'node:test';
import assert from 'node:assert/strict';
import { findCurrent, NAV } from './nav.ts';

test('no two menu items open the same page', () => {
  const all = NAV.flatMap((g) => g.items.map((i) => String(i.href)));
  assert.equal(new Set(all).size, all.length);
});
test('query match wins over the bare path', () => {
  assert.equal(findCurrent('/portfolio', { view: 'wallet' })?.item.label, 'Wallet');
  assert.equal(findCurrent('/portfolio', {})?.item.label, 'Portfolio');
  assert.equal(findCurrent('/ai', { ws: 'finance' })?.group.title, 'AI');
});
