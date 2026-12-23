import assert from 'node:assert/strict';
import { test } from 'node:test';
import { OPENING_EXIT_MS, OPENING_MS, PALETTES, rgba, seg, SWITCH_MS, switchLight, veilAt } from './cinema.ts';

test('the opening and a mode change both last three seconds', () => {
  assert.equal(OPENING_MS, 3000);
  assert.ok(OPENING_EXIT_MS < OPENING_MS);
  assert.equal(SWITCH_MS, 3000);
});

test('the veil of a mode change is dark at first, deepens, and is completely gone at the end', () => {
  assert.equal(veilAt(0), 0.72);
  assert.equal(veilAt(150), 1);
  assert.equal(veilAt(2500), 1);                      // stays dark while the DEDRO name is on show
  assert.ok(veilAt(2850) < 0.7 && veilAt(2850) > 0);
  assert.equal(veilAt(SWITCH_MS), 0);
  assert.equal(veilAt(SWITCH_MS + 500), 0);
  assert.equal(switchLight(SWITCH_MS), 0);
});

test('an interrupted change carries on from where the veil was', () => {
  assert.equal(veilAt(0, 0.9), 0.9);
  assert.equal(veilAt(SWITCH_MS, 0.9), 0);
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
