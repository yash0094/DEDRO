import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { active, daysLeft, facets, filterRounds, NO_FILTER, rupees, share, sortRounds, type Round } from './discovery.ts';

const r = (o: Partial<Round> & { co?: Partial<NonNullable<Round['company']>> }): Round => ({
  id: 'r', title: 'Seed round', target_rupees: 5000000, min_ticket: 10000, closes_on: '2027-02-01', raised: 1000000, investors: 3, company_id: 'c',
  company: { name: 'Atlas', industry: 'Energy', stage: 'seed', city: 'Bengaluru', verified: true, ...(o.co ?? {}) }, ...o,
});
const list = [r({ id: '1' }), r({ id: '2', title: 'Series A', target_rupees: 20000000, min_ticket: 100000, closes_on: '2027-01-10', raised: 15000000, co: { name: 'Orbit', industry: 'Mobility', stage: 'series-a', city: 'Pune', verified: false } }), r({ id: '3', company: null, target_rupees: 1000000, raised: 100000 })];
const ids = (xs: Round[]) => xs.map((x) => x.id);

describe('filterRounds', () => {
  it('no filter keeps all', () => assert.deepEqual(ids(filterRounds(list, NO_FILTER)), ['1', '2', '3']));
  it('text matches title, company and industry', () => { assert.deepEqual(ids(filterRounds(list, { ...NO_FILTER, text: 'orbit' })), ['2']); assert.deepEqual(ids(filterRounds(list, { ...NO_FILTER, text: 'energy' })), ['1']); assert.deepEqual(ids(filterRounds(list, { ...NO_FILTER, text: 'series' })), ['2']); });
  it('industry, stage and city', () => { assert.deepEqual(ids(filterRounds(list, { ...NO_FILTER, industry: 'Mobility' })), ['2']); assert.deepEqual(ids(filterRounds(list, { ...NO_FILTER, stage: 'seed' })), ['1']); assert.deepEqual(ids(filterRounds(list, { ...NO_FILTER, city: 'Pune' })), ['2']); });
  it('budget hides rounds whose minimum is above it', () => assert.deepEqual(ids(filterRounds(list, { ...NO_FILTER, budget: 50000 })), ['1', '3']));
  it('target range', () => assert.deepEqual(ids(filterRounds(list, { ...NO_FILTER, minTarget: 2000000, maxTarget: 10000000 })), ['1']));
  it('verified only drops unverified and unknown companies', () => assert.deepEqual(ids(filterRounds(list, { ...NO_FILTER, verifiedOnly: true })), ['1']));
  it('filters combine', () => assert.deepEqual(ids(filterRounds(list, { ...NO_FILTER, industry: 'Energy', verifiedOnly: true, budget: 20000 })), ['1']));
});
describe('sorting and facets', () => {
  it('soonest closing first', () => assert.deepEqual(ids(sortRounds(list, 'closing')), ['2', '1', '3']));
  it('most funded first', () => assert.equal(sortRounds(list, 'progress')[0].id, '2'));
  it('biggest target first', () => assert.equal(sortRounds(list, 'target')[0].id, '2'));
  it('does not change the original', () => { const copy = ids(list); sortRounds(list, 'target'); assert.deepEqual(ids(list), copy); });
  it('lists options once, sorted', () => { const f = facets(list); assert.deepEqual(f.industries, ['Energy', 'Mobility']); assert.deepEqual(f.cities, ['Bengaluru', 'Pune']); assert.deepEqual(f.stages, ['seed', 'series-a']); });
});
describe('helpers', () => {
  it('share is capped at 100 and safe at zero target', () => { assert.equal(share({ raised: 1, target_rupees: 4 }), 25); assert.equal(share({ raised: 9, target_rupees: 4 }), 100); assert.equal(share({ raised: 1, target_rupees: 0 }), 0); });
  it('days left', () => { assert.equal(daysLeft('2027-01-10', '2027-01-01'), 9); assert.equal(daysLeft('2027-01-01', '2027-01-01'), 0); assert.ok(daysLeft('2026-12-01', '2027-01-01') < 0); });
  it('counts switched-on filters', () => { assert.equal(active(NO_FILTER), 0); assert.equal(active({ ...NO_FILTER, text: ' ', industry: 'X', budget: 0, verifiedOnly: true }), 3); });
  it('reads typed rupees', () => { assert.equal(rupees(''), null); assert.equal(rupees(' ₹1,50,000 '), 150000); assert.ok(Number.isNaN(rupees('abc')!)); assert.ok(Number.isNaN(rupees('-5')!)); assert.ok(Number.isNaN(rupees('1e15')!)); });
});
