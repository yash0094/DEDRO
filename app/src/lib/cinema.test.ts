import assert from 'node:assert/strict';
import { test } from 'node:test';
import { OPENING_EXIT_MS, OPENING_MS, PALETTES, rgba, seg, SWITCH_EXIT_MS, SWITCH_MS } from './cinema.ts';

test('the opening and a mode change both last three seconds', () => {
  assert.equal(OPENING_MS, 3000);
  assert.ok(OPENING_EXIT_MS < OPENING_MS);
  assert.equal(SWITCH_MS, 3000);
  assert.ok(SWITCH_EXIT_MS < SWITCH_MS);
});

test('each mode has its own light, on a near-black background', () => {
  const looks = Object.values(PALETTES).map((p) => [p.a, p.b, p.c, p.motif].join());
  assert.equal(new Set(looks).size, 4);
  for (const p of Object.values(PALETTES)) {
    const n = parseInt(p.bg.slice(1), 16);
    assert.ok(Math.max(n >> 16, (n >> 8) & 255, n & 255) < 40, p.bg);
  }
});

test('helpers stay in range', () => {
  assert.equal(seg(-10, 0, 100), 0);
  assert.equal(seg(200, 0, 100), 1);
  assert.equal(rgba('#2070FF', 2), 'rgba(32,112,255,1.000)');
});
