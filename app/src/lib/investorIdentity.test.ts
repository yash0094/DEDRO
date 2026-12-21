import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { categoryLabel, completeness, splitList, ticketRange } from './investorIdentity.ts';

const f = (n: number) => `₹${n}`;
describe('categoryLabel', () => {
  it('names each type', () => { assert.equal(categoryLabel('vc'), 'Venture capital'); assert.equal(categoryLabel('family_office'), 'Family office'); });
  it('is empty for nothing or an unknown value', () => { assert.equal(categoryLabel(''), ''); assert.equal(categoryLabel(null), ''); assert.equal(categoryLabel('wizard'), ''); });
});
describe('splitList', () => {
  it('splits and trims', () => assert.deepEqual(splitList(' Climate, Fintech ,, ;Health\nAI '), ['Climate', 'Fintech', 'Health', 'AI']));
  it('handles empty and missing', () => { assert.deepEqual(splitList(''), []); assert.deepEqual(splitList(undefined), []); });
  it('caps the list at twelve', () => assert.equal(splitList(Array.from({ length: 30 }, (_, i) => `s${i}`).join(',')).length, 12));
});
describe('ticketRange', () => {
  it('shows a range', () => assert.equal(ticketRange(100, 500, f), '₹100 to ₹500'));
  it('shows one number when both match', () => assert.equal(ticketRange(500, 500, f), '₹500'));
  it('shows only a start', () => assert.equal(ticketRange(100, 0, f), 'From ₹100'));
  it('shows an upper limit alone as the range from zero', () => assert.equal(ticketRange(0, 500, f), '₹0 to ₹500'));
  it('is empty when nothing is set, also for strings from the database', () => { assert.equal(ticketRange(0, 0, f), ''); assert.equal(ticketRange(null, undefined, f), ''); assert.equal(ticketRange('250' as unknown as number, '900' as unknown as number, f), '₹250 to ₹900'); });
});
describe('completeness', () => {
  it('is zero for an empty profile and lists what is missing', () => { const x = completeness({}); assert.equal(x.pct, 0); assert.equal(x.missing.length, 6); });
  it('is 100 when everything is filled', () => assert.deepEqual(completeness({ category: 'angel', thesis: 'x', sectors: 'a', stages: 'b', ticket_max: 10, bio: 'hi' }), { pct: 100, missing: [] }));
  it('ignores blank spaces', () => assert.equal(completeness({ thesis: '   ' }).pct, 0));
});
