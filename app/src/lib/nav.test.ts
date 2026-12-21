import { test } from 'node:test';
import assert from 'node:assert/strict';
import { findCurrent, NAV, NAV_FOUNDER, NAV_INVESTOR, NAV_USER } from './nav.ts';

test('no two menu items open the same page', () => {
  const all = NAV.flatMap((g) => g.items.map((i) => String(i.href)));
  assert.equal(new Set(all).size, all.length);
});
test('query match wins over the bare path', () => {
  assert.equal(findCurrent('/portfolio', { view: 'investments' })?.item.label, 'Investments');
  assert.equal(findCurrent('/portfolio', {})?.item.label, 'Overview');
  assert.equal(findCurrent('/ai', { ws: 'finance' })?.group.title, 'Research');
  assert.equal(findCurrent('/ai', { ws: 'business' }, NAV_FOUNDER)?.group.title, 'Grow');
});

test('each mode has no repeated page, and Investor and Founder keep their own tools apart', () => {
  for (const nav of [NAV_INVESTOR, NAV_FOUNDER, NAV_USER]) {
    const all = nav.flatMap((g) => g.items.map((i) => String(i.href)));
    assert.equal(new Set(all).size, all.length);
  }
  const inv = NAV_INVESTOR.flatMap((g) => g.items.map((i) => String(i.href)));
  const fnd = NAV_FOUNDER.flatMap((g) => g.items.map((i) => String(i.href)));
  for (const h of ['/portfolio', '/watchlist', '/analytics', '/holdings']) { assert.ok(inv.includes(h)); assert.ok(!fnd.includes(h)); }
  for (const h of ['/employer', '/companies', '/add-business', '/team', '/studio']) { assert.ok(fnd.includes(h)); assert.ok(!inv.includes(h)); }
});

test('every view reaches KYC, profile and settings', () => {
  for (const nav of [NAV_INVESTOR, NAV_FOUNDER, NAV_USER]) {
    const all = nav.flatMap((g) => g.items.map((i) => String(i.href)));
    for (const h of ['/kyc', '/profile', '/settings', '/support']) assert.ok(all.includes(h), h);
  }
});

test('the five essentials come first in every view', () => {
  for (const nav of [NAV_INVESTOR, NAV_FOUNDER, NAV_USER]) {
    assert.deepEqual(nav[0].items.map((i) => String(i.href)), ['/events', '/events?view=special', '/ideas', '/portfolio?view=wallet', '/support']);
  }
});

test('each environment links to its own four tab pages from the menu', () => {
  const has = (nav: typeof NAV_USER, h: string) => nav.some((g) => g.items.some((i) => String(i.href) === h));
  assert.ok(has(NAV_USER, '/') && has(NAV_USER, '/explore'));
  for (const h of ['/intel', '/dealflow', '/portfolio']) assert.ok(has(NAV_INVESTOR, h), h);
  for (const h of ['/pulse', '/venture', '/execute']) assert.ok(has(NAV_FOUNDER, h), h);
});
