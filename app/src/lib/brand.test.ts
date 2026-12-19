import { test } from 'node:test';
import assert from 'node:assert/strict';
import { brandKit, cardSvg, logoSvg } from './brand.ts';
test('brand kit is stable and uses valid hex colours', () => {
  const a = brandKit('Orbit Mobility'), b = brandKit('Orbit Mobility');
  assert.deepEqual(a, b);
  for (const k of ['primary', 'secondary', 'accent', 'dark', 'light'] as const) assert.match(a[k], /^#[0-9A-F]{6}$/);
});
test('svg output escapes user text', () => {
  const k = brandKit('<script>');
  assert.ok(!logoSvg(k, 2).includes('<script>'));
  assert.ok(!cardSvg(k, '<b>x</b>', '"q"', 'social').includes('<b>'));
});
