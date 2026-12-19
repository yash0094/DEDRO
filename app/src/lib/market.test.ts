import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ASSETS, history, quote } from './market.ts';

const NOW = Date.UTC(2026, 11, 20, 12);
test('history is stable and ranges agree', () => {
  const a = history('DL50', 30, NOW), b = history('DL50', 365, NOW);
  assert.equal(a.length, 30);
  assert.deepEqual(a, b.slice(-30));
  assert.deepEqual(a, history('DL50', 30, NOW));
});
test('prices stay positive for every asset', () => {
  for (const x of ASSETS) for (const p of history(x.symbol, 1825, NOW)) assert.ok(p.v > 0, x.symbol);
});
test('quote change is price minus previous close', () => {
  const h = history('ORBT', 2, NOW), q = quote('ORBT', NOW);
  assert.equal(Math.round((q.price - h[0].v) * 100) / 100, q.change);
});
