import assert from 'node:assert/strict';
import { test } from 'node:test';
import { adult, safeName } from './parse.ts';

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
