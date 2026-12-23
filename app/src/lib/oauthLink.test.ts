import assert from 'node:assert/strict';
import { test } from 'node:test';
import { tokensFromUrl } from './oauthLink.ts';

test('reads the sign-in that Supabase puts after #', () => {
  assert.deepEqual(tokensFromUrl('dedro://auth-callback#access_token=a.b.c&expires_in=3600&refresh_token=r1&token_type=bearer'), { access_token: 'a.b.c', refresh_token: 'r1' });
});
test('reads it after ? too', () => {
  assert.deepEqual(tokensFromUrl('dedro://auth-callback?access_token=x&refresh_token=y'), { access_token: 'x', refresh_token: 'y' });
});
test('passes on an error from Google or Supabase', () => {
  assert.deepEqual(tokensFromUrl('dedro://auth-callback#error=access_denied&error_description=User+cancelled'), { error: 'User cancelled' });
});
test('nothing to read', () => {
  assert.equal(tokensFromUrl('dedro://auth-callback'), null);
  assert.equal(tokensFromUrl(null), null);
});
