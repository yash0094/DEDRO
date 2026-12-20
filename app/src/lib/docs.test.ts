import assert from 'node:assert/strict';
import { test } from 'node:test';
import { adult, countdown, safeName } from './parse.ts';

test('safeName strips path tricks and odd characters', () => {
  assert.equal(safeName('../../etc/passwd'), 'etc-passwd');
  assert.equal(safeName('My Plan (final).pdf'), 'My-Plan-final-.pdf');
  assert.equal(safeName('...'), 'file');
  assert.ok(safeName('a'.repeat(200) + '.pdf').length <= 60);
});

test('adult: 18 or older on the given day', () => {
  const today = new Date(Date.UTC(2026, 11, 20));
  assert.equal(adult('2008-12-20', today), true);
  assert.equal(adult('2008-12-21', today), false);
  assert.equal(adult('1899-12-31', today), false);
  assert.equal(adult('not-a-date', today), false);
});

test('countdown labels', () => {
  const now = Date.UTC(2026, 11, 20, 12);
  assert.equal(countdown(new Date(now + 5 * 864e5).toISOString(), now), 'In 5 days');
  assert.equal(countdown(new Date(now + 3 * 36e5).toISOString(), now), 'In 3 hours');
  assert.equal(countdown(new Date(now - 1000).toISOString(), now), 'Happening now');
});

import { checkIdea } from './ideas.ts';
test('checkIdea asks only for name, problem and solution', () => {
  assert.equal(checkIdea({ title: 'Cafe club app', problem: 'No quiet cafes to work in', solution: 'List cafes by quiet hours' }), null);
  assert.match(checkIdea({ title: 'App', problem: 'No quiet cafes to work in', solution: 'List cafes by quiet hours' })!, /name/);
  assert.match(checkIdea({ title: 'Cafe club app', problem: 'short', solution: 'List cafes by quiet hours' })!, /problem/);
});
