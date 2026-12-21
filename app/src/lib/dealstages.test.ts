import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { byCategory, isLive, LEGACY_STAGES, nextStage, pipelineSummary, progress, STAGES, stageLabel, stagesFor, STARTER } from './dealstages.ts';

describe('stages', () => {
  it('offers only the original stages before the update', () => assert.deepEqual(stagesFor(false).map(([k]) => k), LEGACY_STAGES));
  it('offers all nine after it', () => assert.equal(stagesFor(true).length, 9));
  it('the original six are a subset of the nine, in order', () => { const all = STAGES.map(([k]) => k); let at = -1; for (const k of LEGACY_STAGES) { const i = all.indexOf(k); assert.ok(i > at); at = i; } });
  it('uses the plain names', () => { assert.equal(stageLabel('sourced'), 'Discovered'); assert.equal(stageLabel('passed'), 'Rejected'); assert.equal(stageLabel('offer'), 'Negotiation'); assert.equal(stageLabel('weird'), 'weird'); });
  it('live means still being worked', () => { assert.equal(isLive('diligence'), true); for (const s of ['invested', 'passed', 'archived']) assert.equal(isLive(s), false); });
  it('moves forward along the path', () => { assert.equal(nextStage('sourced', true), 'screening'); assert.equal(nextStage('sourced', false), 'reviewing'); assert.equal(nextStage('decision', true), null); assert.equal(nextStage('offer', false), null); assert.equal(nextStage('invested', true), null); });
});
describe('checks', () => {
  const ck = [{ id: '1', deal_id: 'a', label: 'x', done: true, category: 'legal' }, { id: '2', deal_id: 'a', label: 'y', done: false }, { id: '3', deal_id: 'b', label: 'z', done: true }];
  it('counts progress per deal', () => assert.deepEqual(progress(ck, 'a'), { n: 2, done: 1, pct: 50 }));
  it('a deal with no checks is 0 of 0', () => assert.deepEqual(progress(ck, 'none'), { n: 0, done: 0, pct: 0 }));
  it('groups by category and treats a missing one as general', () => { const g = byCategory(ck.filter((x) => x.deal_id === 'a')); assert.deepEqual(g.map((x) => x.category), ['general', 'legal']); });
  it('the starter list has no repeats and valid categories', () => { assert.equal(new Set(STARTER.map((s) => s.label)).size, STARTER.length); assert.ok(byCategory(STARTER).length >= 4); });
});
describe('pipeline summary', () => {
  const ds = [{ stage: 'sourced', ticket_rupees: 100 }, { stage: 'diligence', ticket_rupees: 200 }, { stage: 'invested', ticket_rupees: 500 }, { stage: 'passed', ticket_rupees: 50 }, { stage: 'archived', ticket_rupees: 9 }, { stage: 'passed', ticket_rupees: 0 }];
  it('counts and sums', () => { const s = pipelineSummary(ds); assert.equal(s.live, 2); assert.equal(s.inPlay, 300); assert.equal(s.closed, 1); assert.equal(s.closedTicket, 500); assert.equal(s.rejected, 2); assert.equal(s.perStage.passed, 2); });
  it('close rate is closed out of decided', () => assert.equal(pipelineSummary(ds).closeRate, 33));
  it('no decisions means no rate', () => assert.equal(pipelineSummary([{ stage: 'sourced', ticket_rupees: 1 }]).closeRate, null));
  it('an empty pipeline is all zeros', () => { const s = pipelineSummary([]); assert.equal(s.live, 0); assert.equal(s.inPlay, 0); assert.equal(s.closeRate, null); });
});
