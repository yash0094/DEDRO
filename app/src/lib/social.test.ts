import { test } from 'node:test';
import assert from 'node:assert/strict';
import { normalizeSocial } from './social.ts';

test('handles become links', () => {
  assert.equal(normalizeSocial('x', '@yash'), 'https://x.com/yash');
  assert.equal(normalizeSocial('instagram', 'apes.mma'), 'https://instagram.com/apes.mma');
  assert.equal(normalizeSocial('linkedin', 'yash-dn'), 'https://www.linkedin.com/in/yash-dn');
});
test('full links are kept, empty is null', () => {
  assert.equal(normalizeSocial('x', 'https://x.com/yash'), 'https://x.com/yash');
  assert.equal(normalizeSocial('instagram', 'instagram.com/apes.mma'), 'https://instagram.com/apes.mma');
  assert.equal(normalizeSocial('x', '   '), null);
});
test('unsafe or wrong-site links are refused', () => {
  assert.throws(() => normalizeSocial('x', 'javascript:alert(1)'));
  assert.throws(() => normalizeSocial('x', 'http://x.com/yash'));
  assert.throws(() => normalizeSocial('x', 'https://evil.com/x.com/yash'));
  assert.throws(() => normalizeSocial('instagram', 'https://x.com/yash'));
  assert.throws(() => normalizeSocial('linkedin', 'https://linkedin.com.evil.com/in/a'));
});
