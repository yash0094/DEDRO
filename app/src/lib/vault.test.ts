import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import type { Investment } from './calc.ts';
import { contributors, donut, gainOver, monthlySip, nextSip, performance, sipDue, valueOn } from './vault.ts';

const inv = (o: Partial<Investment>): Investment => ({ id: 'i', name: 'A', category: 'Equity', sector: '', stage: '', risk: 'low', notes: '', amount: 1000, invested_on: '2026-01-01', company_id: null, valuations: [], ...o });
const T = '2026-12-20';
const pick = (o: Record<string, unknown>, like: Record<string, unknown>) => Object.fromEntries(Object.keys(like).map((k) => [k, o[k]]));

describe('valueOn', () => {
  it('is zero before buying and the price paid without valuations', () => {
    assert.equal(valueOn(inv({ invested_on: '2026-06-01' }), '2026-05-31'), 0);
    assert.equal(valueOn(inv({}), T), 1000);
  });
  it('uses the latest valuation on or before the date', () => {
    const i = inv({ valuations: [{ valued_on: '2026-03-01', value: 1100 }, { valued_on: '2026-09-01', value: 1500 }] });
    assert.equal(valueOn(i, '2026-08-31'), 1100);
    assert.equal(valueOn(i, '2026-09-01'), 1500);
  });
});
describe('gainOver', () => {
  const i = inv({ valuations: [{ valued_on: '2026-11-01', value: 1200 }, { valued_on: '2026-12-10', value: 1300 }] });
  it('measures only the period', () => {
    assert.deepEqual(pick(gainOver(i, 30, T), { base: 1200, end: 1300, gain: 100 }), { base: 1200, end: 1300, gain: 100 });
    assert.deepEqual(pick(gainOver(i, 7, T), { base: 1300, gain: 0 }), { base: 1300, gain: 0 });
    assert.deepEqual(pick(gainOver(i, 0, T), { base: 1000, gain: 300, pct: 30 }), { base: 1000, gain: 300, pct: 30 });
  });
  it('money added during the period is not profit', () => {
    const fresh = inv({ invested_on: '2026-12-15', amount: 5000 });
    assert.deepEqual(pick(gainOver(fresh, 30, T), { base: 5000, gain: 0 }), { base: 5000, gain: 0 });
  });
  it('a holding bought in the future counts as nothing', () => {
    assert.equal(gainOver(inv({ invested_on: '2027-01-01' }), 30, T).gain, 0);
  });
});
describe('performance', () => {
  it('sums gains, builds points and handles an empty list', () => {
    const list = [inv({ id: 'a', valuations: [{ valued_on: '2026-12-01', value: 1100 }] }), inv({ id: 'b', amount: 2000, valuations: [{ valued_on: '2026-12-05', value: 1800 }] })];
    const p = performance(list, 30, T);
    assert.equal(p.gain, -100);
    assert.ok(p.points.length > 20);
    assert.deepEqual(p.points[p.points.length - 1], { month: T, value: 2900 });
    assert.deepEqual(performance([], 30, T), { gain: 0, pct: 0, base: 0, points: [] });
  });
  it('7 days has daily points; all time is monthly', () => {
    const list = [inv({})];
    assert.equal(performance(list, 7, T).points.length, 8);
    assert.equal(performance(list, 0, T).points[0].month, '2026-01');
  });
});
describe('contributors', () => {
  it('lists the best earner first', () => {
    const list = [inv({ id: 'a', name: 'Low', valuations: [{ valued_on: '2026-12-10', value: 900 }] }), inv({ id: 'b', name: 'High', valuations: [{ valued_on: '2026-12-10', value: 1400 }] })];
    assert.deepEqual(contributors(list, 30, T).map((x) => x.name), ['High', 'Low']);
  });
});
describe('SIP schedule', () => {
  it('finds the next date', () => {
    assert.equal(nextSip({ day_of_month: 25 }, '2026-12-20'), '2026-12-25');
    assert.equal(nextSip({ day_of_month: 5 }, '2026-12-20'), '2027-01-05');
    assert.equal(nextSip({ day_of_month: 20 }, '2026-12-20'), '2026-12-20');
  });
  it('is due once per month after its day', () => {
    const p = { id: 's', name: 'X', amount: 100, day_of_month: 5, active: true, started_on: '2026-01-01' };
    assert.equal(sipDue(p, [], T), true);
    assert.equal(sipDue(p, ['2026-12'], T), false);
    assert.equal(sipDue({ ...p, active: false }, [], T), false);
    assert.equal(sipDue({ ...p, day_of_month: 25 }, [], T), false);
    assert.equal(sipDue({ ...p, started_on: '2027-01-01' }, [], T), false);
  });
  it('adds only active plans', () => {
    assert.equal(monthlySip([{ id: '1', name: 'a', amount: 500, day_of_month: 1, active: true, started_on: T }, { id: '2', name: 'b', amount: 300, day_of_month: 1, active: false, started_on: T }]), 500);
  });
});
describe('donut', () => {
  it('slices add to 360 and small ones group as Other', () => {
    const d = donut([1, 2, 3, 4, 5, 6, 7].map((v, i) => ({ name: 'n' + i, value: v })), 3);
    assert.equal(d.length, 4);
    assert.equal(d[3].name, 'Other');
    assert.equal(Math.round(d.reduce((s, x) => s + x.sweep, 0)), 360);
    assert.deepEqual(donut([{ name: 'z', value: 0 }]), []);
  });
});
