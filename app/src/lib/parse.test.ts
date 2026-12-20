import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseAmount, parseDate } from './parse.ts';

test('amounts: only positive numbers below 100 billion', () => {
  assert.equal(parseAmount('5,000'), 5000);
  assert.equal(parseAmount('₹ 1250.456'), 1250.46);
  for (const bad of ['', '0', '-5', 'abc', '1e12', 'NaN', 'Infinity']) assert.equal(parseAmount(bad), null, bad);
});
test('dates: real calendar days only', () => {
  assert.equal(parseDate('2026-12-31'), '2026-12-31');
  assert.equal(parseDate('2028-02-29'), '2028-02-29');
  for (const bad of ['2026-02-30', '2026-13-01', '31-12-2026', '', '2026-1-1']) assert.equal(parseDate(bad), null, bad);
});
