import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import type { Investment } from './calc.ts';
import { byMonth, concentration, drift, holdingFlows, incomeLast12, riskAlerts, stress, summary, triggered, xirr, type Flow } from './invest.ts';

const inv = (o: Partial<Investment>): Investment => ({ id: 'i1', name: 'A', category: 'Equity', sector: '', stage: '', risk: 'low', notes: '', amount: 1000, invested_on: '2025-01-01', company_id: null, valuations: [], ...o });
const flow = (o: Partial<Flow>): Flow => ({ investment_id: 'i1', kind: 'dividend', amount: 10, flow_on: '2025-06-01', ...o });

describe('xirr', () => {
  it('one year, 10 percent', () => assert.equal(xirr([{ date: '2025-01-01', amount: -1000 }, { date: '2026-01-01', amount: 1100 }]), 10));
  it('two years, doubling is about 41.42 percent a year', () => assert.ok(Math.abs((xirr([{ date: '2024-01-01', amount: -100 }, { date: '2026-01-01', amount: 200 }]) as number) - 41.4) < 0.1));
  it('a loss is negative', () => assert.ok((xirr([{ date: '2025-01-01', amount: -1000 }, { date: '2026-01-01', amount: 800 }]) as number) < 0));
  it('needs money out and money back', () => { assert.equal(xirr([{ date: '2025-01-01', amount: -1000 }]), null); assert.equal(xirr([{ date: '2025-01-01', amount: 1000 }, { date: '2026-01-01', amount: 5 }]), null); });
  it('is silent over less than 30 days (annualising would mislead)', () => assert.equal(xirr([{ date: '2025-01-01', amount: -1000 }, { date: '2025-01-15', amount: 1100 }]), null));
  it('handles several flows', () => {
    const r = xirr([{ date: '2025-01-01', amount: -1000 }, { date: '2025-07-01', amount: -500 }, { date: '2025-10-01', amount: 50 }, { date: '2026-01-01', amount: 1800 }]) as number;
    assert.ok(r > 15 && r < 40);
  });
  it('is stable for a flow order that is not sorted', () => assert.equal(xirr([{ date: '2026-01-01', amount: 1100 }, { date: '2025-01-01', amount: -1000 }]), 10));
});

describe('holding flows and summary', () => {
  it('signs flows from the investor side', () => {
    const f = holdingFlows(inv({ valuations: [{ valued_on: '2025-12-01', value: 1500 }] }), [flow({ kind: 'contribution', amount: 200 }), flow({ amount: 30 })], '2026-01-01');
    assert.deepEqual(f.map((x) => x.amount), [-1000, -200, 30, 1500]);
  });
  it('skips flows of other holdings and a zero value', () => {
    const f = holdingFlows(inv({ valuations: [{ valued_on: '2025-12-01', value: 0 }] }), [flow({ investment_id: 'other' })], '2026-01-01');
    assert.deepEqual(f.map((x) => x.amount), [-1000]);
  });
  it('totals money in, value, cash received and gain', () => {
    const s = summary([inv({ valuations: [{ valued_on: '2025-12-01', value: 1300 }] })], [flow({ kind: 'contribution', amount: 200 }), flow({ amount: 50 }), flow({ kind: 'interest', amount: 20 }), flow({ kind: 'proceeds', amount: 100 })], '2026-01-01');
    assert.equal(s.moneyIn, 1200); assert.equal(s.valueNow, 1300); assert.equal(s.income, 70); assert.equal(s.proceeds, 100);
    assert.equal(s.gain, 270); assert.equal(s.returnPct, 22.5);
  });
  it('a plain holding with no flows is just value minus amount', () => { const s = summary([inv({ valuations: [{ valued_on: '2025-12-01', value: 1100 }] })], [], '2026-01-01'); assert.equal(s.gain, 100); assert.equal(s.returnPct, 10); assert.ok(s.irr !== null && s.irr > 9 && s.irr < 11); });
  it('ignores flows of holdings not in the list', () => assert.equal(summary([inv({})], [flow({ investment_id: 'zzz', amount: 999 })], '2026-01-01').income, 0));
  it('an empty portfolio is all zeros with no rate', () => { const s = summary([], [], '2026-01-01'); assert.equal(s.moneyIn, 0); assert.equal(s.returnPct, 0); assert.equal(s.irr, null); });
  it('a fully sold holding counts the proceeds', () => {
    const s = summary([inv({ valuations: [{ valued_on: '2025-09-01', value: 0 }] })], [flow({ kind: 'proceeds', amount: 1400, flow_on: '2025-09-01' })], '2026-01-01');
    assert.equal(s.valueNow, 0); assert.equal(s.gain, 400);
  });
});

describe('concentration and risk alerts', () => {
  const four = [inv({ id: '1', name: 'Big', amount: 7000 }), inv({ id: '2', name: 'B', amount: 1000 }), inv({ id: '3', name: 'C', amount: 1000 }), inv({ id: '4', name: 'D', amount: 1000 })];
  it('finds the biggest holding and the top three', () => { const c = concentration(four)!; assert.equal(c.top1.name, 'Big'); assert.equal(c.top1.pct, 70); assert.equal(c.top3, 90); assert.equal(c.level, 'high'); });
  it('an even spread is low', () => { const c = concentration(Array.from({ length: 10 }, (_, i) => inv({ id: String(i), name: 'N' + i, amount: 100 })))!; assert.equal(c.level, 'low'); assert.equal(c.hhi, 1000); });
  it('one holding is 100 percent and high', () => { const c = concentration([inv({})])!; assert.equal(c.top1.pct, 100); assert.equal(c.hhi, 10000); assert.equal(c.level, 'high'); });
  it('nothing held gives nothing', () => assert.equal(concentration([]), null));
  it('alerts describe the mix in words', () => { const a = riskAlerts(four); assert.ok(a.some((x) => x.includes('Big is 70%'))); assert.ok(a.some((x) => x.includes('one asset type'))); });
  it('a balanced portfolio has no alerts', () => assert.deepEqual(riskAlerts(Array.from({ length: 10 }, (_, i) => inv({ id: String(i), name: 'N' + i, amount: 100, category: ['Equity', 'Bonds', 'Mutual fund', 'Commodity', 'Other'][i % 5], risk: 'medium' }))), []));
  it('flags a mostly high-risk book', () => assert.ok(riskAlerts([inv({ id: '1', amount: 600, risk: 'high', category: 'Equity' }), inv({ id: '2', amount: 400, risk: 'low', category: 'Bonds' })]).some((x) => x.includes('high risk'))));
});

describe('stress and drift', () => {
  const book = [inv({ id: '1', amount: 600, category: 'Equity' }), inv({ id: '2', amount: 400, category: 'Bonds' })];
  it('applies a fall to one asset type', () => { const s = stress(book, { Equity: -20 }); assert.equal(s.after, 880); assert.equal(s.delta, -120); assert.equal(s.pct, -12); });
  it('a wildcard shock hits everything', () => assert.equal(stress(book, { '*': -10 }).pct, -10));
  it('no shock changes nothing', () => assert.equal(stress(book, {}).delta, 0));
  it('drift shows the gap and the amount to close it', () => {
    const d = drift(book, { Equity: 50, Bonds: 50 });
    assert.equal(d[0].diff, 10); assert.equal(d.find((x) => x.name === 'Equity')!.move, -100); assert.equal(d.find((x) => x.name === 'Bonds')!.move, 100);
  });
  it('a target for something not held shows a gap to buy', () => { const d = drift(book, { Equity: 50, Bonds: 30, Commodity: 20 }); assert.equal(d.find((x) => x.name === 'Commodity')!.move, 200); });
  it('moves net to zero when targets sum to 100', () => assert.equal(Math.round(drift(book, { Equity: 50, Bonds: 30, Commodity: 20 }).reduce((s, x) => s + x.move, 0)), 0));
});

describe('cash flow history and alerts', () => {
  const fl = [flow({ flow_on: '2025-06-10', amount: 10 }), flow({ flow_on: '2025-06-20', kind: 'interest', amount: 5 }), flow({ flow_on: '2025-07-01', kind: 'contribution', amount: 100 }), flow({ flow_on: '2024-01-01', amount: 99 })];
  it('groups by month', () => { const m = byMonth(fl); assert.deepEqual(m.map((x) => x.month), ['2024-01', '2025-06', '2025-07']); assert.equal(m[1].income, 15); assert.equal(m[2].added, 100); });
  it('income over the last 12 months leaves out old and non-income flows', () => assert.equal(incomeLast12(fl, '2026-01-01'), 15));
  it('triggers above and below alerts', () => {
    const w = [{ symbol: 'AAA', alert_above: 100, alert_below: null }, { symbol: 'BBB', alert_above: null, alert_below: 50 }, { symbol: 'CCC', alert_above: 100, alert_below: 10 }, { symbol: 'NOPE', alert_above: 1, alert_below: null }];
    const t = triggered(w, (s) => ({ AAA: 101, BBB: 49, CCC: 60 } as Record<string, number>)[s] ?? null);
    assert.deepEqual(t.map((x) => x.symbol), ['AAA', 'BBB']);
  });
});
