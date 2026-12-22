import { test } from 'node:test';
import assert from 'node:assert/strict';
import { clock, fileProblem, kindOf, preview, sizeText, tally } from './chatText.ts';

test('a message with no words says what it carries', () => {
  assert.equal(preview({ body: '', file_kind: 'voice' }), 'Voice message');
  assert.equal(preview({ body: '', file_kind: 'image' }), 'Photo');
  assert.equal(preview({ body: '', file_kind: 'file' }), 'File');
  assert.equal(preview({ body: 'Lunch?', kind: 'poll' }), 'Poll: Lunch?');
  assert.equal(preview({ body: 'hello', file_kind: 'video' }), 'hello');
});
test('only allowed files up to 15 MB can be sent', () => {
  assert.equal(fileProblem('application/pdf', 1000), null);
  assert.match(fileProblem('application/x-msdownload', 1000) ?? '', /cannot be sent/);
  assert.match(fileProblem('image/png', 15 * 1024 * 1024 + 1) ?? '', /15 MB/);
  assert.equal(fileProblem('image/png', 15 * 1024 * 1024), null);
  assert.equal(fileProblem('image/svg+xml', 10) !== null, true);   // drawings with code in them are refused
});
test('kinds, sizes and lengths read plainly', () => {
  assert.equal(kindOf('audio/webm'), 'voice'); assert.equal(kindOf('video/mp4'), 'video'); assert.equal(kindOf('image/jpeg'), 'image'); assert.equal(kindOf('text/csv'), 'file');
  assert.equal(sizeText(500), '1 KB'); assert.equal(sizeText(2.5 * 1048576), '2.5 MB'); assert.equal(sizeText(0), '');
  assert.equal(clock(65), '1:05'); assert.equal(clock(0), '0:00'); assert.equal(clock(null), '');
});
test('reactions are counted per kind, in a fixed order, with yours marked', () => {
  const t = tally([{ id: 1, user_id: 'a', emoji: '❤️' }, { id: 2, user_id: 'b', emoji: '👍' }, { id: 3, user_id: 'a', emoji: '👍' }], 'a');
  assert.deepEqual(t, [['👍', 2, true], ['❤️', 1, true]]);
  assert.deepEqual(tally([{ id: 1, user_id: 'b', emoji: '🎉' }], 'a'), [['🎉', 1, false]]);
});
