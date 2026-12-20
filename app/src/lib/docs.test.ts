import assert from 'node:assert/strict';
import { test } from 'node:test';
import { safeName } from './parse.ts';

test('safeName strips path tricks and odd characters', () => {
  assert.equal(safeName('../../etc/passwd'), 'etc-passwd');
  assert.equal(safeName('My Plan (final).pdf'), 'My-Plan-final-.pdf');
  assert.equal(safeName('...'), 'file');
  assert.ok(safeName('a'.repeat(200) + '.pdf').length <= 60);
});
