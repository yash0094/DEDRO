import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { enrich, lastFour, quarterLabel } from './fundamentals.ts';

const q = (d: string, rev: number | null, pr: number | null) => ({ quarter_end: d, revenue_cr: rev, net_profit_cr: pr, eps: null });
const list = [q('2025-03-31', 100, 10), q('2025-06-30', 110, 11), q('2025-09-30', 120, 12), q('2025-12-31', 130, 13), q('2026-03-31', 150, 30)];
describe('fundamentals', () => {
  it('sorts newest first', () => assert.equal(enrich(list)[0].quarter_end, '2026-03-31'));
  it('works out margin as profit over revenue', () => { assert.equal(enrich(list)[0].margin, 20); assert.equal(enrich(list)[4].margin, 10); });
  it('works out growth against the same quarter a year earlier', () => { assert.equal(enrich(list)[0].yoy, 50); assert.equal(enrich(list)[1].yoy, null); });
  it('has no growth or margin when figures are missing or zero', () => {
    const e = enrich([q('2025-03-31', 0, 5), q('2026-03-31', 100, null), q('2024-03-31', null, null)]);
    assert.equal(e[0].margin, null); assert.equal(e[0].yoy, null); assert.equal(e[1].margin, null);
  });
  it('a loss gives a negative margin', () => assert.equal(enrich([q('2026-03-31', 100, -25)])[0].margin, -25));
  it('sums the last four quarters', () => assert.deepEqual(lastFour(list), { revenue: 510, profit: 66 }));
  it('needs four known quarters', () => { assert.equal(lastFour(list.slice(0, 3)), null); assert.equal(lastFour([...list.slice(1), q('2026-06-30', null, null)]), null); });
  it('names quarters by calendar quarter', () => { assert.equal(quarterLabel('2026-03-31'), 'Q1 2026'); assert.equal(quarterLabel('2025-12-31'), 'Q4 2025'); });
  it('does not change its input', () => { const c = JSON.stringify(list); enrich(list); assert.equal(JSON.stringify(list), c); });
});
