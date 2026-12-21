import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { breakEven, comps, dcf, exitScenarios, memo, returns, round, rounds } from './dealmath.ts';

describe('dcf', () => {
  it('discounts each year and adds a terminal value', () => {
    // 100 a year for 2 years at 10%, growing 0%: pv = 90.91 + 82.64, terminal = 100/0.10/1.21 = 826.45
    const r = dcf([100, 100], 10, 0)!;
    assert.equal(r.pv, 173.55); assert.equal(r.tv, 826.45); assert.equal(r.ev, 1000);
    assert.equal(r.tvShare, 82.64);
  });
  it('is refused when the discount rate is not above growth', () => { assert.equal(dcf([100], 5, 5), null); assert.equal(dcf([100], 5, 8), null); });
  it('is refused with no flows, a zero rate or silly numbers', () => { assert.equal(dcf([], 10, 2), null); assert.equal(dcf([100], 0, -1), null); assert.equal(dcf([NaN], 10, 2), null); });
  it('higher discount rate gives a lower value', () => assert.ok(dcf([100, 120, 140], 15, 3)!.ev < dcf([100, 120, 140], 10, 3)!.ev));
  it('handles negative early cash flows', () => assert.ok(dcf([-50, -20, 30, 80], 12, 3)!.ev > 0));
});

describe('rounds and dilution', () => {
  it('a 10 crore raise at 40 crore pre gives the new investor 20 percent', () => {
    const r = round({ preMoney: 40, raise: 10, ownedPct: 100 })!;
    assert.equal(r.postMoney, 50); assert.equal(r.newInvestorPct, 20); assert.equal(r.ownedAfter, 80); assert.equal(r.diluted, 20);
  });
  it('dilutes a smaller holding in proportion', () => assert.equal(round({ preMoney: 40, raise: 10, ownedPct: 10 })!.ownedAfter, 8));
  it('rejects nonsense', () => { assert.equal(round({ preMoney: 0, raise: 1, ownedPct: 5 }), null); assert.equal(round({ preMoney: 1, raise: -1, ownedPct: 5 }), null); assert.equal(round({ preMoney: 1, raise: 1, ownedPct: 120 }), null); });
  it('chains rounds', () => {
    const r = rounds(100, [{ preMoney: 40, raise: 10 }, { preMoney: 100, raise: 25 }])!;
    assert.equal(r[0].ownedAfter, 80); assert.equal(r[1].ownedAfter, 64);
  });
  it('a bad round stops the chain', () => assert.equal(rounds(100, [{ preMoney: 40, raise: 10 }, { preMoney: 0, raise: 5 }]), null));
});

describe('returns and exits', () => {
  it('multiple and yearly rate', () => assert.deepEqual(returns(100, 400, 2), { moic: 4, irr: 100 }));
  it('losing everything is minus 100', () => assert.deepEqual(returns(100, 0, 3), { moic: 0, irr: -100 }));
  it('a loss gives a negative rate', () => assert.ok(returns(100, 50, 2)!.irr < 0));
  it('needs positive money and time', () => { assert.equal(returns(0, 5, 1), null); assert.equal(returns(5, 5, 0), null); });
  it('exit scenarios use ownership after later dilution', () => {
    const s = exitScenarios({ invest: 10, entryPostMoney: 100, years: 5, futureDilution: 20, exits: [{ label: 'Low', exitValue: 100 }, { label: 'High', exitValue: 1000 }] })!;
    assert.equal(s.entryPct, 10); assert.equal(s.exitPct, 8);
    assert.equal(s.rows[0].proceeds, 8); assert.equal(s.rows[0].moic, 0.8);
    assert.equal(s.rows[1].proceeds, 80); assert.equal(s.rows[1].moic, 8);
  });
  it('refuses a ticket bigger than the whole company', () => assert.equal(exitScenarios({ invest: 200, entryPostMoney: 100, years: 3, futureDilution: 0, exits: [] }), null));
  it('refuses dilution of 100 percent or more', () => assert.equal(exitScenarios({ invest: 10, entryPostMoney: 100, years: 3, futureDilution: 100, exits: [] }), null));
  it('break-even exit value', () => { assert.equal(breakEven(10, 100, 0), 100); assert.equal(breakEven(10, 100, 20), 125); assert.equal(breakEven(10, 100, 100), null); });
});

describe('comparable multiples', () => {
  it('median of an odd list', () => assert.equal(comps([2, 8, 4], 10)!.median, 4));
  it('median of an even list', () => assert.equal(comps([2, 4, 6, 8], 10)!.median, 5));
  it('applies the multiples to the metric', () => assert.deepEqual(comps([2, 4, 6], 10)!.implied, { low: 20, median: 40, high: 60 }));
  it('ignores bad entries and needs two good ones', () => { assert.equal(comps([3, NaN, -1, 0], 10), null); assert.equal(comps([3, 5], 0), null); });
});

describe('memo', () => {
  const base = { name: 'Orbit Labs', sector: 'Mobility', stage: 'Due diligence', ticket: 500000, valuation: 50000000, risk: 'medium', conviction: 4, thesis: 'Strong unit economics.', done: 3, total: 6, open: ['Review cap table'], decision: '' };
  it('repeats the numbers from the card', () => { const t = memo(base); assert.match(t, /Orbit Labs/); assert.match(t, /₹5,00,000/); assert.match(t, /1% of that value/); assert.match(t, /3 of 6 checks/); assert.match(t, /- Review cap table/); });
  it('says plainly what is missing', () => { const t = memo({ ...base, thesis: '', ticket: 0, valuation: 0 }); assert.match(t, /Not written yet/); assert.match(t, /not set/); assert.match(t, /No decision recorded yet/); });
  it('does not say 0 of 0 when there are no checks', () => { const t = memo({ ...base, done: 0, total: 0, open: [] }); assert.match(t, /no checks recorded/); assert.doesNotMatch(t, /0 of 0/); });
  it('always carries the not-advice line', () => assert.match(memo(base), /not investment advice/));
});
