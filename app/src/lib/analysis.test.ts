import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { bollinger, candles, change, ema, lastOf, levels, macd, readings, rsi, sma, summary, trend } from './analysis.ts';

describe('moving averages', () => {
  it('sma waits for n values', () => assert.deepEqual(sma([1, 2, 3, 4, 5], 3), [null, null, 2, 3, 4]));
  it('sma of n=1 is the series', () => assert.deepEqual(sma([4, 5], 1), [4, 5]));
  it('sma handles a window longer than the data', () => assert.deepEqual(sma([1, 2], 5), [null, null]));
  it('ema seeds with the simple average then smooths', () => assert.deepEqual(ema([1, 2, 3, 4, 5, 6, 7, 8, 9, 10], 3).slice(0, 5), [null, null, 2, 3, 4]));
  it('ema of a constant is that constant', () => assert.equal(lastOf(ema(Array(30).fill(7), 12)), 7));
});

describe('rsi', () => {
  it('a series that only rises reads 100', () => assert.equal(lastOf(rsi([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16], 14)), 100));
  it('a series that only falls reads 0', () => assert.equal(lastOf(rsi([16, 15, 14, 13, 12, 11, 10, 9, 8, 7, 6, 5, 4, 3, 2, 1], 14)), 0));
  it('a flat series reads 50', () => assert.equal(lastOf(rsi(Array(20).fill(5), 14)), 50));
  it('matches a hand-worked example (n = 2)', () => assert.deepEqual(rsi([10, 11, 10, 11, 12], 2), [null, null, 50, 75, 87.5]));
  it('needs more than n values', () => assert.deepEqual(rsi([1, 2, 3], 14), [null, null, null]));
  it('stays between 0 and 100', () => {
    const xs = Array.from({ length: 200 }, (_, i) => 100 + Math.sin(i / 3) * 10 + (i % 7));
    for (const v of rsi(xs)) if (v !== null) assert.ok(v >= 0 && v <= 100);
  });
});

describe('macd', () => {
  it('a flat series has no momentum', () => { const m = macd(Array(60).fill(10)); assert.equal(lastOf(m.macd), 0); assert.equal(lastOf(m.hist), 0); });
  it('lines up with the input and starts after the slow window', () => {
    const m = macd(Array.from({ length: 60 }, (_, i) => i + 1));
    assert.equal(m.macd.length, 60); assert.equal(m.macd[24], null); assert.notEqual(m.macd[25], null);
    assert.equal(m.signal[25], null); assert.notEqual(m.signal[33], null);
  });
  it('a steady climb gives a positive MACD', () => assert.ok((lastOf(macd(Array.from({ length: 80 }, (_, i) => 50 + i * 2)).macd) as number) > 0));
  it('a steady fall gives a negative MACD', () => assert.ok((lastOf(macd(Array.from({ length: 80 }, (_, i) => 300 - i * 2)).macd) as number) < 0));
});

describe('bollinger', () => {
  it('a flat series has zero-width bands', () => { const b = bollinger(Array(25).fill(4), 20); assert.equal(lastOf(b.upper), 4); assert.equal(lastOf(b.lower), 4); });
  it('matches a hand-worked example', () => {
    const b = bollinger([1, 2, 3, 4, 5], 5, 2);
    assert.equal(lastOf(b.mid), 3); assert.equal(lastOf(b.upper), 5.8284); assert.equal(lastOf(b.lower), 0.1716);
  });
  it('bands are symmetric around the average', () => {
    const b = bollinger(Array.from({ length: 40 }, (_, i) => 10 + (i % 5)), 10);
    const i = 39; assert.ok(Math.abs(((b.upper[i] as number) - (b.mid[i] as number)) - ((b.mid[i] as number) - (b.lower[i] as number))) < 1e-3);
  });
});

describe('candles', () => {
  it('groups closes into open, high, low, close', () => {
    const pts = [5, 7, 4, 6, 9, 8].map((v, i) => ({ t: i, v }));
    assert.deepEqual(candles(pts, 3), [{ t: 2, o: 5, h: 7, l: 4, c: 4 }, { t: 5, o: 6, h: 9, l: 6, c: 8 }]);
  });
  it('keeps a short last bucket', () => assert.equal(candles([1, 2, 3, 4].map((v, i) => ({ t: i, v })), 3).length, 2));
  it('a bucket of 1 is one candle per close', () => assert.equal(candles([1, 2, 3].map((v, i) => ({ t: i, v })), 1).length, 3));
});

describe('levels, trend, change, summary', () => {
  const wave = Array.from({ length: 120 }, (_, i) => 100 + Math.sin(i / 5) * 10);
  it('finds support below and resistance above the last price', () => {
    const last = wave[wave.length - 1]; const l = levels(wave);
    assert.ok(l.support.every((v) => v < last)); assert.ok(l.resistance.every((v) => v > last));
    assert.ok(l.support.length + l.resistance.length > 0);
  });
  it('a flat series has no levels', () => assert.deepEqual(levels(Array(40).fill(10)), { support: [], resistance: [] }));
  it('reads an up trend', () => assert.equal(trend(Array.from({ length: 80 }, (_, i) => 100 + i)), 'up'));
  it('reads a down trend', () => assert.equal(trend(Array.from({ length: 80 }, (_, i) => 200 - i)), 'down'));
  it('reads a flat trend as sideways', () => assert.equal(trend(Array(80).fill(100)), 'sideways'));
  it('is silent without 50 values', () => assert.equal(trend([1, 2, 3]), null));
  it('change over n steps', () => { assert.equal(change([100, 110, 121], 2), 21); assert.equal(change([1, 2], 5), null); });
  it('summary is sane', () => { const s = summary([100, 102, 101, 105])!; assert.equal(s.high, 105); assert.equal(s.low, 100); assert.equal(s.last, 105); assert.equal(s.upDays, 67); assert.ok(s.volatility > 0); });
  it('summary needs two values', () => assert.equal(summary([1]), null));
});

describe('readings', () => {
  it('says nothing about a series that is too short', () => assert.deepEqual(readings([1, 2, 3]), []));
  it('describes a long rising series in words, never as advice', () => {
    const r = readings(Array.from({ length: 120 }, (_, i) => 100 + i)).join(' ');
    assert.match(r, /RSI/); assert.match(r, /MACD/); assert.match(r, /Trend/);
    assert.doesNotMatch(r, /\b(buy|sell|should)\b/i);
  });
});
