import { test } from 'node:test';
import assert from 'node:assert/strict';
import { findCurrent, NAV, NAV_FOUNDER, NAV_INVESTOR } from './nav.ts';

test('no two menu items open the same page', () => {
  const all = NAV.flatMap((g) => g.items.map((i) => String(i.href)));
  assert.equal(new Set(all).size, all.length);
});
test('query match wins over the bare path', () => {
  assert.equal(findCurrent('/portfolio', { view: 'wallet' })?.item.label, 'Wallet');
  assert.equal(findCurrent('/portfolio', {})?.item.label, 'Overview');
  assert.equal(findCurrent('/ai', { ws: 'finance' })?.group.title, 'Research');
  assert.equal(findCurrent('/ai', { ws: 'business' }, NAV_FOUNDER)?.group.title, 'Grow');
});

test('each mode has no repeated page, and Investor and Founder keep their own tools apart', () => {
  for (const nav of [NAV_INVESTOR, NAV_FOUNDER]) {
    const all = nav.flatMap((g) => g.items.map((i) => String(i.href)));
    assert.equal(new Set(all).size, all.length);
  }
  const inv = NAV_INVESTOR.flatMap((g) => g.items.map((i) => String(i.href)));
  const fnd = NAV_FOUNDER.flatMap((g) => g.items.map((i) => String(i.href)));
  for (const h of ['/portfolio', '/watchlist', '/analytics', '/holdings']) { assert.ok(inv.includes(h)); assert.ok(!fnd.includes(h)); }
  for (const h of ['/employer', '/companies', '/company/new', '/studio']) { assert.ok(fnd.includes(h)); assert.ok(!inv.includes(h)); }
});
