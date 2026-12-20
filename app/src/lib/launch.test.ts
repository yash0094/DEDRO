import { test } from 'node:test';
import assert from 'node:assert/strict';
import { runwayMonths, startupNeed, revenueRange } from './launch.ts';
import { ownership, round } from './captable.ts';

test('runway', () => {
  assert.equal(runwayMonths(600000, 100000, 0), 6);
  assert.equal(runwayMonths(600000, 100000, 40000), 10);
  assert.equal(runwayMonths(600000, 100000, 100000), null);
  assert.equal(runwayMonths(0, 100000, 0), 0);
});
test('startup need and revenue range', () => {
  assert.equal(startupNeed(200000, 50000, 6), 500000);
  assert.deepEqual(revenueRange(1000000), [2000000, 6000000]);
});
test('ownership adds up to about 100', () => {
  const o = ownership([{ id: '1', name: 'A', kind: 'founder', shares: 600 }, { id: '2', name: 'B', kind: 'investor', shares: 400 }]);
  assert.equal(o.total, 1000); assert.deepEqual(o.rows.map((r) => r.pct), [60, 40]);
  assert.equal(ownership([]).total, 0);
});
test('a round dilutes existing holders', () => {
  const r = round(1000000, 2500000, 7500000)!;
  assert.equal(r.price, 7.5); assert.equal(r.newShares, 333333); assert.equal(r.investorPct, 25);
  assert.equal(round(0, 1, 1), null); assert.equal(round(10, -1, 5), null);
});
