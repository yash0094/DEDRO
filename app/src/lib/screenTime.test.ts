import assert from 'node:assert/strict';
import { test } from 'node:test';
import { fmtDuration, MAX_GAP_MS, ScreenClock } from './screenTime.ts';
import { shouldRelock } from './lockRule.ts';

test('clock adds up seconds and keeps the leftover fraction', () => {
  const c = new ScreenClock(); c.start(0); c.tick(60_500); c.tick(120_700);
  assert.equal(c.waiting, 120); c.tick(121_300); assert.equal(c.waiting, 121);
});
test('stop counts the last bit, then nothing counts while stopped', () => {
  const c = new ScreenClock(); c.start(1000); c.stop(31_000);
  assert.equal(c.waiting, 30); assert.equal(c.running, false);
  c.tick(900_000); assert.equal(c.waiting, 30);
});
test('a long gap (phone asleep) counts at most MAX_GAP_MS', () => {
  const c = new ScreenClock(); c.start(0); c.tick(3_600_000);
  assert.equal(c.waiting, MAX_GAP_MS / 1000);
});
test('take sends at most 300 and giveBack restores them', () => {
  const c = new ScreenClock(); c.start(0); for (let t = 1; t <= 10; t++) c.tick(t * 60_000);
  assert.equal(c.waiting, 600); assert.equal(c.take(), 300); assert.equal(c.waiting, 300);
  c.giveBack(300); assert.equal(c.waiting, 600);
});
test('start twice does not reset the clock', () => {
  const c = new ScreenClock(); c.start(0); c.start(50_000); c.tick(60_000); assert.equal(c.waiting, 60);
});
test('reset clears everything', () => { const c = new ScreenClock(); c.start(0); c.tick(10_000); c.reset(); assert.equal(c.waiting, 0); assert.equal(c.running, false); });
test('durations read well', () => {
  assert.equal(fmtDuration(0), '0m'); assert.equal(fmtDuration(59), '0m'); assert.equal(fmtDuration(60), '1m');
  assert.equal(fmtDuration(3725), '1h 02m'); assert.equal(fmtDuration(86400), '24h 00m'); assert.equal(fmtDuration(-5), '0m');
});
test('app lock: every time means lock whenever you come back', () => {
  assert.equal(shouldRelock({ awayAt: 1000, now: 1500, delay: 'now', unlockedAt: null }), true);
  assert.equal(shouldRelock({ awayAt: null, now: 9000, delay: 'now', unlockedAt: null }), false);
});
test('app lock: the unlock sheet flicker does not lock again', () => {
  assert.equal(shouldRelock({ awayAt: 1000, now: 2000, delay: 'now', unlockedAt: 1200 }), false);
  assert.equal(shouldRelock({ awayAt: 5000, now: 9000, delay: 'now', unlockedAt: 1200 }), true);
});
test('app lock: 30 second choice waits', () => {
  assert.equal(shouldRelock({ awayAt: 0, now: 29_000, delay: '30s', unlockedAt: null }), false);
  assert.equal(shouldRelock({ awayAt: 0, now: 30_000, delay: '30s', unlockedAt: null }), true);
});
