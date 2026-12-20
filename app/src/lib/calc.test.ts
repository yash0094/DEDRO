import { test } from 'node:test';
import assert from 'node:assert/strict';
import { cagr, csv, maxDrawdown, series, split, totals, volatility, type Investment } from './calc.ts';

const inv = (id: string, amount: number, on: string, vals: [string, number][], category = 'Private company'): Investment =>
  ({ id, name: id, category, sector: 'Tech', stage: 'seed', risk: 'medium', notes: '', amount, invested_on: on, company_id: null, valuations: vals.map(([valued_on, value]) => ({ valued_on, value })) });

test('totals use the latest valuation', () => {
  const t = totals([inv('a', 100000, '2026-01-10', [['2026-03-01', 120000], ['2026-06-01', 150000]]), inv('b', 50000, '2026-02-01', [])]);
  assert.deepEqual(t, { invested: 150000, current: 200000, gain: 50000, pct: 33.33, up: true });
});
test('series starts at the first month and steps up with valuations', () => {
  const s = series([inv('a', 100, '2026-01-15', [['2026-03-02', 130]])], '2026-04-01');
  assert.deepEqual(s.map((p) => p.value), [100, 100, 130, 130]);
  assert.equal(s[0].month, '2026-01');
});
test('split shares add to 100', () => {
  const s = split([inv('a', 75, '2026-01-01', [], 'Equity'), inv('b', 25, '2026-01-01', [], 'Bonds')], 'category');
  assert.equal(s[0].name, 'Equity'); assert.equal(s[0].pct + s[1].pct, 100);
});
test('risk numbers', () => {
  assert.equal(maxDrawdown([100, 120, 90, 130]), -25);
  assert.equal(maxDrawdown([1, 2, 3]), 0);
  assert.equal(volatility([100, 100, 100]), 0);
  assert.equal(cagr(100, 121, 2), 10);
});
test('csv escapes quotes', () => { assert.equal(csv([['a"b', 1]]), '"a""b","1"'); });

test('csv: text that looks like a formula is defused, numbers stay numbers', () => {
  const out = csv([['=HYPERLINK("http://evil","x")', '+1', '-2', '@SUM(A1)', 'normal', -250.5, '2026-12-20']]);
  assert.equal(out, `"'=HYPERLINK(""http://evil"",""x"")","'+1","'-2","'@SUM(A1)","normal","-250.5","2026-12-20"`);
});
