import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  simpleInterest, compoundInterest, profitLoss, margins, cagr, portfolioSeries, portfolioTotals,
} from './calc.ts';

test('simple interest', () => {
  assert.deepEqual(simpleInterest(10000, 8, 2), { interest: 1600, total: 11600 });
});

test('compound interest, yearly and monthly', () => {
  assert.deepEqual(compoundInterest(10000, 10, 2), { interest: 2100, total: 12100 });
  assert.equal(compoundInterest(10000, 12, 1, 12).total, 11268.25);
});

test('profit and loss', () => {
  assert.deepEqual(profitLoss(1000, 1250), { amount: 250, pct: 25, isProfit: true });
  assert.deepEqual(profitLoss(1000, 800), { amount: -200, pct: -20, isProfit: false });
  assert.equal(profitLoss(0, 0).pct, 0);
});

test('margins', () => {
  assert.deepEqual(margins(100000, 60000, 15000), { gross: 40000, net: 25000, grossPct: 40, netPct: 25 });
});

test('cagr', () => {
  assert.equal(cagr(100, 121, 2), 10);
  assert.equal(cagr(0, 100, 2), 0);
});

test('empty portfolio is all zero', () => {
  assert.deepEqual(portfolioSeries([]), []);
  const t = portfolioTotals([]);
  assert.equal(t.invested, 0);
  assert.equal(t.current, 0);
});

test('portfolio uses latest valuation per month', () => {
  const inv = [{
    id: 'a', company_id: 'c', amount_invested: 1000, invested_on: '2026-01-15',
    valuations: [{ valued_on: '2026-03-01', value: 1300 }, { valued_on: '2026-02-10', value: 1100 }],
  }];
  assert.deepEqual(portfolioSeries(inv, '2026-04-02'), [
    { month: '2026-01', value: 1000 },
    { month: '2026-02', value: 1100 },
    { month: '2026-03', value: 1300 },
    { month: '2026-04', value: 1300 },
  ]);
  const t = portfolioTotals(inv, '2026-04-02');
  assert.equal(t.amount, 300);
  assert.equal(t.pct, 30);
});

test('a later investment only counts from its month', () => {
  const inv = [
    { id: 'a', company_id: 'c1', amount_invested: 500, invested_on: '2026-11-01', valuations: [] },
    { id: 'b', company_id: 'c2', amount_invested: 200, invested_on: '2026-12-05', valuations: [] },
  ];
  assert.deepEqual(portfolioSeries(inv, '2027-01-01'), [
    { month: '2026-11', value: 500 },
    { month: '2026-12', value: 700 },
    { month: '2027-01', value: 700 },
  ]);
});
