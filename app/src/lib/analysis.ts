/**
 * Technical analysis on a price series. Pure functions, unit-tested in analysis.test.ts.
 * These describe past prices. They do not predict anything and are not investment advice.
 * Every function returns an array the same length as its input, with null where there is not enough history yet.
 */
export type Num = number | null;
export type Candle = { t: number; o: number; h: number; l: number; c: number };
const r4 = (n: number) => Math.round(n * 10000) / 10000;

/** Simple moving average over the last n values. */
export function sma(xs: number[], n: number): Num[] {
  const out: Num[] = [];
  let sum = 0;
  for (let i = 0; i < xs.length; i++) {
    sum += xs[i];
    if (i >= n) sum -= xs[i - n];
    out.push(n > 0 && i >= n - 1 ? r4(sum / n) : null);
  }
  return out;
}

/** Exponential moving average. Starts from the simple average of the first n values. */
export function ema(xs: number[], n: number): Num[] {
  const out: Num[] = [];
  const k = 2 / (n + 1);
  let prev: number | null = null;
  for (let i = 0; i < xs.length; i++) {
    if (n <= 0 || i < n - 1) { out.push(null); continue; }
    if (prev === null) prev = xs.slice(0, n).reduce((s, x) => s + x, 0) / n;
    else prev = xs[i] * k + prev * (1 - k);
    out.push(r4(prev));
  }
  return out;
}

/** Relative strength index (Wilder). 0 to 100. Above 70 is often read as overbought, below 30 as oversold. */
export function rsi(xs: number[], n = 14): Num[] {
  const out: Num[] = xs.map(() => null);
  if (xs.length <= n || n < 1) return out;
  let gain = 0, loss = 0;
  for (let i = 1; i <= n; i++) { const d = xs[i] - xs[i - 1]; if (d > 0) gain += d; else loss -= d; }
  gain /= n; loss /= n;
  const val = () => (gain === 0 && loss === 0 ? 50 : loss === 0 ? 100 : 100 - 100 / (1 + gain / loss));
  out[n] = r4(val());
  for (let i = n + 1; i < xs.length; i++) {
    const d = xs[i] - xs[i - 1];
    gain = (gain * (n - 1) + (d > 0 ? d : 0)) / n;
    loss = (loss * (n - 1) + (d < 0 ? -d : 0)) / n;
    out[i] = r4(val());
  }
  return out;
}

/** MACD: fast EMA minus slow EMA, its signal line, and the histogram between them. */
export function macd(xs: number[], fast = 12, slow = 26, signal = 9): { macd: Num[]; signal: Num[]; hist: Num[] } {
  const f = ema(xs, fast), s = ema(xs, slow);
  const line: Num[] = xs.map((_, i) => (f[i] !== null && s[i] !== null ? r4((f[i] as number) - (s[i] as number)) : null));
  const first = line.findIndex((v) => v !== null);
  const sig: Num[] = xs.map(() => null);
  if (first >= 0) {
    const e = ema(line.slice(first) as number[], signal);
    e.forEach((v, i) => { sig[first + i] = v; });
  }
  const hist: Num[] = xs.map((_, i) => (line[i] !== null && sig[i] !== null ? r4((line[i] as number) - (sig[i] as number)) : null));
  return { macd: line, signal: sig, hist };
}

/** Bollinger bands: the moving average, and k standard deviations above and below it. */
export function bollinger(xs: number[], n = 20, k = 2): { mid: Num[]; upper: Num[]; lower: Num[] } {
  const mid = sma(xs, n);
  const upper: Num[] = [], lower: Num[] = [];
  for (let i = 0; i < xs.length; i++) {
    const m = mid[i];
    if (m === null) { upper.push(null); lower.push(null); continue; }
    const w = xs.slice(i - n + 1, i + 1);
    const sd = Math.sqrt(w.reduce((s, x) => s + (x - m) ** 2, 0) / n);
    upper.push(r4(m + k * sd)); lower.push(r4(m - k * sd));
  }
  return { mid, upper, lower };
}

/** Candles from a series of closing prices only. Each candle groups `bucket` closes: open is the first, close the last, high and low are the extremes. */
export function candles(points: { t: number; v: number }[], bucket: number): Candle[] {
  const b = Math.max(1, Math.floor(bucket));
  const out: Candle[] = [];
  for (let i = 0; i < points.length; i += b) {
    const g = points.slice(i, i + b);
    const vs = g.map((p) => p.v);
    out.push({ t: g[g.length - 1].t, o: g[0].v, h: Math.max(...vs), l: Math.min(...vs), c: g[g.length - 1].v });
  }
  return out;
}

/**
 * Support and resistance: prices where the series turned several times. A turning point is a value that is the highest
 * (or lowest) within `win` steps on both sides. Nearby turning points (within `tol`) are merged. Returns up to three of each, nearest the last price first.
 */
export function levels(xs: number[], win = 5, tol = 0.015): { support: number[]; resistance: number[] } {
  const hi: number[] = [], lo: number[] = [];
  for (let i = win; i < xs.length - win; i++) {
    const w = xs.slice(i - win, i + win + 1);
    if (xs[i] === Math.max(...w)) hi.push(xs[i]);
    if (xs[i] === Math.min(...w)) lo.push(xs[i]);
  }
  const merge = (arr: number[]) => {
    const groups: number[][] = [];
    for (const v of [...arr].sort((a, b) => a - b)) {
      const g = groups[groups.length - 1];
      if (g && Math.abs(v - g[g.length - 1]) / g[g.length - 1] <= tol) g.push(v); else groups.push([v]);
    }
    return groups.map((g) => ({ v: r4(g.reduce((s, x) => s + x, 0) / g.length), n: g.length }));
  };
  const last = xs[xs.length - 1];
  const near = (a: { v: number }, b: { v: number }) => Math.abs(a.v - last) - Math.abs(b.v - last);
  const all = [...merge(hi), ...merge(lo)];
  return {
    support: all.filter((x) => x.v < last).sort(near).slice(0, 3).map((x) => x.v),
    resistance: all.filter((x) => x.v > last).sort(near).slice(0, 3).map((x) => x.v),
  };
}

/** A plain-words trend from the 20 and 50 step averages: 'up', 'down' or 'sideways'. Needs 50 values. */
export function trend(xs: number[]): 'up' | 'down' | 'sideways' | null {
  const a = sma(xs, 20), b = sma(xs, 50);
  const x = a[a.length - 1], y = b[b.length - 1];
  if (x === null || y === null || !y) return null;
  const gap = (x - y) / y;
  return gap > 0.01 ? 'up' : gap < -0.01 ? 'down' : 'sideways';
}

/** Percentage change over the last n steps (null when there is not enough history). */
export function change(xs: number[], n: number): number | null {
  if (xs.length <= n || n < 1 || !xs[xs.length - 1 - n]) return null;
  return Math.round(((xs[xs.length - 1] / xs[xs.length - 1 - n]) - 1) * 10000) / 100;
}

/** Highest, lowest, and the share of steps that rose. Annualised volatility assumes 252 steps a year (daily data). */
export function summary(xs: number[]) {
  if (xs.length < 2) return null;
  const rets: number[] = [];
  for (let i = 1; i < xs.length; i++) if (xs[i - 1] > 0) rets.push(xs[i] / xs[i - 1] - 1);
  const mean = rets.reduce((s, x) => s + x, 0) / (rets.length || 1);
  const sd = Math.sqrt(rets.reduce((s, x) => s + (x - mean) ** 2, 0) / Math.max(1, rets.length - 1));
  return {
    high: Math.max(...xs), low: Math.min(...xs), last: xs[xs.length - 1],
    upDays: Math.round((rets.filter((x) => x > 0).length / (rets.length || 1)) * 100),
    volatility: Math.round(sd * Math.sqrt(252) * 10000) / 100,
  };
}

/** The last value of an indicator that has one. */
export const lastOf = (xs: Num[]): number | null => { for (let i = xs.length - 1; i >= 0; i--) if (xs[i] !== null) return xs[i]; return null; };

/** Plain-words readings of the latest indicator values. Descriptions of the past, never advice. */
export function readings(xs: number[]): string[] {
  const out: string[] = [];
  const r = lastOf(rsi(xs));
  if (r !== null) out.push(r >= 70 ? `RSI ${r.toFixed(0)}: recent gains have been strong (often called overbought).` : r <= 30 ? `RSI ${r.toFixed(0)}: recent losses have been strong (often called oversold).` : `RSI ${r.toFixed(0)}: neither stretched up nor down.`);
  const m = macd(xs); const h = lastOf(m.hist);
  if (h !== null) out.push(h > 0 ? 'MACD is above its signal line: momentum has been rising.' : h < 0 ? 'MACD is below its signal line: momentum has been falling.' : 'MACD is on its signal line.');
  const b = bollinger(xs); const u = lastOf(b.upper), l = lastOf(b.lower), last = xs[xs.length - 1];
  if (u !== null && l !== null) out.push(last > u ? 'Price is above the upper Bollinger band: a stretched move.' : last < l ? 'Price is below the lower Bollinger band: a stretched move.' : 'Price is inside its Bollinger bands.');
  const t = trend(xs);
  if (t) out.push(t === 'up' ? 'Trend: the 20-step average is above the 50-step average.' : t === 'down' ? 'Trend: the 20-step average is below the 50-step average.' : 'Trend: the 20 and 50-step averages are close together.');
  return out;
}
