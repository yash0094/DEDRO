import assert from 'node:assert/strict';
import { test } from 'node:test';
import { compact, controlsVisible, loadLanesWithSignals, motionReducer, motionStart, parseTags, rank, score, topicWeights, videoProblem, type Rankable, type Signals } from './feed.ts';

const NOW = Date.parse('2026-12-20T12:00:00Z');
const mk = (id: string, over: Partial<Rankable> = {}): Rankable => ({ id, author_id: 'a' + id, format: 'update', topic: 'general', tags: [], created_at: '2026-12-20T11:00:00Z', likes: 0, comments: 0, ...over });
const sig = (over: Partial<Signals> = {}): Signals => ({ now: NOW, followed: new Set(), topics: {}, seen: new Set(), hidden: new Set(), bookmarks: new Set(), ...over });

test('playing hides every control; a tap pauses and shows them; a tap again hides them', () => {
  let s = motionStart;
  assert.equal(controlsVisible(s), false);
  s = motionReducer(s, { type: 'tap' }); assert.equal(s.paused, true); assert.equal(controlsVisible(s), true);
  s = motionReducer(s, { type: 'tap' }); assert.equal(s.paused, false); assert.equal(controlsVisible(s), false);
});
test('swiping to the next video plays it with the controls hidden, even if the last one was paused', () => {
  let s = motionReducer(motionStart, { type: 'tap' });
  s = motionReducer(s, { type: 'go', index: 1 });
  assert.deepEqual(s, { index: 1, paused: false });
  assert.equal(controlsVisible(s), false);
});
test('landing on the same video again changes nothing (no accidental resume)', () => {
  const s = motionReducer(motionStart, { type: 'tap' });
  assert.equal(motionReducer(s, { type: 'go', index: 0 }), s);
});
test('the app going to the background pauses', () => { assert.equal(motionReducer(motionStart, { type: 'blur' }).paused, true); });

test('video checks: type, size and length', () => {
  assert.equal(videoProblem({ mime: 'video/mp4', bytes: 10e6, seconds: 30 }), null);
  assert.match(videoProblem({ mime: 'video/avi', bytes: 1, seconds: 1 })!, /MP4/);
  assert.match(videoProblem({ mime: 'video/mp4', bytes: 41 * 1048576, seconds: 10 })!, /40 MB/);
  assert.match(videoProblem({ mime: 'video/mp4', bytes: 1, seconds: 60 })!, /45 seconds/);
  assert.equal(videoProblem({ mime: 'video/mp4', bytes: 40 * 1048576, seconds: 45 }), null);
  assert.ok(videoProblem({ mime: undefined, bytes: 1, seconds: 1 }));
});

test('tags: lower-case, no repeats, max 5', () => {
  assert.deepEqual(parseTags('Hello #AI #ai #fin_tech #x #a1 #b2 #c3 #d4 #e5'), ['ai', 'fin_tech', 'a1', 'b2', 'c3']);
  assert.deepEqual(parseTags('no tags here'), []);
});

test('newer beats older, a followed creator beats a stranger, seen posts sink', () => {
  const s = sig({ followed: new Set(['af']) });
  assert.ok(score(mk('n'), s) > score(mk('o', { created_at: '2026-12-10T11:00:00Z' }), s));
  assert.ok(score(mk('f', { author_id: 'af' }), s) > score(mk('s'), s));
  assert.ok(score(mk('x'), sig({ seen: new Set(['x']) })) < score(mk('x'), sig()));
});
test('popularity is only a small nudge: a fresh quiet post still beats an old viral one', () => {
  const s = sig();
  assert.ok(score(mk('q'), s) > score(mk('v', { created_at: '2026-12-01T11:00:00Z', likes: 100000, comments: 50000 }), s));
});
test('interests from likes and saves lift matching topics and tags', () => {
  const w = topicWeights([{ topic: 'finance', tags: ['ipo'] }, { topic: 'finance', tags: [] }]);
  assert.equal(w.finance, 2); assert.equal(w['#ipo'], 1);
  const s = sig({ topics: w });
  assert.ok(score(mk('a', { topic: 'finance' }), s) > score(mk('b', { topic: 'general' }), s));
});
test('rank hides held and hidden posts and is repeatable', () => {
  const list = [mk('1'), mk('2', { held: true }), mk('3'), mk('4')];
  const out = rank(list, sig({ hidden: new Set(['4']) }));
  assert.deepEqual(out.map((p) => p.id).sort(), ['1', '3']);
  assert.deepEqual(rank(list, sig()).map((p) => p.id), rank([...list].reverse(), sig()).map((p) => p.id));
});
test('rank spreads the same creator out when an equally good post exists', () => {
  const list = [mk('1', { author_id: 'z' }), mk('2', { author_id: 'z' }), mk('3', { author_id: 'y' })];
  const out = rank(list, sig());
  assert.notEqual(out[0].author_id, out[1].author_id);
});
test('compact numbers', () => { assert.equal(compact(950), '950'); assert.equal(compact(1200), '1.2K'); assert.equal(compact(2000000), '2M'); });


test('five feed lanes reuse one shared signals load', async () => {
  const filters = ['video', 'opportunity', 'knowledge', 'story', 'poll'];
  let signalLoads = 0;
  const used: Signals[] = [];
  const result = await loadLanesWithSignals(
    async () => { signalLoads += 1; return sig(); },
    filters,
    async (filter, signals) => { used.push(signals); return filter; },
  );
  assert.equal(signalLoads, 1);
  assert.equal(used.length, 5);
  assert.ok(used.every((signals) => signals === used[0]));
  assert.deepEqual(result, filters);
});
