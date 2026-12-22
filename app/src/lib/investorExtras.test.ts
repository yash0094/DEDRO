import assert from 'node:assert/strict';
import { test } from 'node:test';
import { DEAL_STEPS, isDate, realisedSplit, stepCounts, stepOf } from './investorExtras.ts';
import { gainBetween } from './vault.ts';

test('every working stage belongs to one of the six steps', () => {
  assert.equal(DEAL_STEPS.length, 6);
  assert.deepEqual(['sourced', 'screening', 'reviewing', 'diligence', 'offer', 'decision', 'invested'].map(stepOf), [0, 1, 1, 2, 3, 4, 5]);
  assert.equal(stepOf('passed'), -1);
  assert.deepEqual(stepCounts([{ stage: 'reviewing' }, { stage: 'screening' }, { stage: 'archived' }]), [0, 2, 0, 0, 0, 0]);
});

test('realised and unrealised add up to the total gain, and are not guessed', () => {
  const flows = [{ investment_id: 'a', kind: 'proceeds', amount: 70, cost_rupees: 40 }, { investment_id: 'a', kind: 'dividend', amount: 5 }];
  const s = realisedSplit(90, 100, flows)!;
  assert.deepEqual(s, { realised: 35, unrealised: 30 });
  assert.equal(s.realised + s.unrealised, 90 + 70 + 5 - 100);
  assert.equal(realisedSplit(90, 100, [{ investment_id: 'a', kind: 'proceeds', amount: 70 }]), null);
  assert.equal(realisedSplit(90, 100, []), null);
});

test('gain between two dates does not count new money as profit', () => {
  const inv = { id: '1', name: 'x', amount: 100, invested_on: '2026-03-01', valuations: [{ valued_on: '2026-06-01', value: 130 }] } as never;
  assert.equal(gainBetween([inv], '2026-01-01', '2026-12-01').gain, 30);
  assert.equal(gainBetween([inv], '2026-07-01', '2026-12-01').gain, 0);
  assert.equal(gainBetween([inv], '2025-01-01', '2026-02-01').gain, 0);
  assert.equal(isDate('2026-02-30'), false);
  assert.equal(isDate('2026-02-28'), true);
});
