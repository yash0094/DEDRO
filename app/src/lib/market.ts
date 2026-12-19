/*
 * Simulated market. Every name and price here is fictional and generated on the device.
 * Deterministic: the same symbol and day always give the same history, so charts are stable,
 * and a small live wobble is added on top while the app is open. Not market data, not advice.
 */
export type Asset = { symbol: string; name: string; kind: 'index' | 'stock' | 'fund'; sector: string; base: number; vol: number };

export const ASSETS: Asset[] = [
  { symbol: 'DL50', name: 'DEDRO Large Cap 50', kind: 'index', sector: 'Index', base: 24800, vol: 0.009 },
  { symbol: 'DCLX', name: 'DEDRO Climate Index', kind: 'index', sector: 'Index', base: 740, vol: 0.014 },
  { symbol: 'DVI', name: 'DEDRO Venture Index', kind: 'index', sector: 'Index', base: 1280, vol: 0.016 },
  { symbol: 'DGTX', name: 'DEDRO Global Tech', kind: 'index', sector: 'Index', base: 8900, vol: 0.012 },
  { symbol: 'ORBT', name: 'Orbit Mobility', kind: 'stock', sector: 'Mobility', base: 412, vol: 0.022 },
  { symbol: 'ATLS', name: 'Atlas Energy Storage', kind: 'stock', sector: 'Energy', base: 186, vol: 0.025 },
  { symbol: 'NMBS', name: 'Nimbus Cloud', kind: 'stock', sector: 'Software', base: 935, vol: 0.02 },
  { symbol: 'KVRI', name: 'Kaveri Foods', kind: 'stock', sector: 'Consumer', base: 264, vol: 0.015 },
  { symbol: 'HRZN', name: 'Horizon Health', kind: 'stock', sector: 'Healthcare', base: 1520, vol: 0.017 },
  { symbol: 'FINQ', name: 'FinQuarry Payments', kind: 'stock', sector: 'Fintech', base: 728, vol: 0.024 },
  { symbol: 'STRL', name: 'Sterling Steel', kind: 'stock', sector: 'Industrials', base: 141, vol: 0.019 },
  { symbol: 'SLAR', name: 'Solaris Grid', kind: 'stock', sector: 'Energy', base: 318, vol: 0.023 },
  { symbol: 'DBAL', name: 'DEDRO Balanced Fund', kind: 'fund', sector: 'Fund', base: 58, vol: 0.005 },
  { symbol: 'DGLD', name: 'DEDRO Gold Fund', kind: 'fund', sector: 'Fund', base: 71, vol: 0.007 },
];
export const asset = (s: string) => ASSETS.find((a) => a.symbol === s);

// Small seeded random number generator (mulberry32).
function rng(seed: number) {
  return () => {
    seed |= 0; seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const hash = (s: string) => [...s].reduce((h, ch) => (Math.imul(h, 31) + ch.charCodeAt(0)) | 0, 7);
const DAY = 86400000;
const dayIndex = (t: number) => Math.floor(t / DAY);

/** Closing value for each of the last `days` days, oldest first, ending today. */
export function history(symbol: string, days: number, now = Date.now()): { t: number; v: number }[] {
  const a = asset(symbol); if (!a) return [];
  const end = dayIndex(now), start = end - Math.max(1, days);
  // Walk from a fixed origin so every range agrees with every other range.
  const origin = end - 1900;
  const r = rng(hash(symbol));
  let v = a.base * 0.72;
  const out: { t: number; v: number }[] = [];
  for (let d = origin; d <= end; d++) {
    const drift = 0.00028 + (hash(symbol) % 5) * 0.00004;
    v = Math.max(a.base * 0.2, v * (1 + drift + (r() - 0.5) * 2 * a.vol));
    if (d > start) out.push({ t: d * DAY, v: Math.round(v * 100) / 100 });
  }
  return out;
}

/** Today's price with a gentle live wobble, and the change against yesterday's close. */
export function quote(symbol: string, now = Date.now()) {
  const h = history(symbol, 2, now);
  const prev = h.length > 1 ? h[h.length - 2].v : h[0]?.v ?? 0;
  const close = h[h.length - 1]?.v ?? 0;
  const a = asset(symbol);
  const wob = Math.sin(now / 9000 + hash(symbol)) * (a?.vol ?? 0.01) * 0.25;
  const price = Math.round(close * (1 + wob) * 100) / 100;
  const change = Math.round((price - prev) * 100) / 100;
  return { price, change, pct: prev ? Math.round((change / prev) * 10000) / 100 : 0 };
}

export const RANGES = { '1D': 2, '1W': 7, '1M': 30, '3M': 90, '1Y': 365, '5Y': 1825 } as const;
export type Range = keyof typeof RANGES;

export const NEWS = [
  { t: 'Climate index leads as storage pilots expand', s: 'Sample headline', sector: 'Energy' },
  { t: 'Fintech payments volumes up for a third month', s: 'Sample headline', sector: 'Fintech' },
  { t: 'Venture index steady ahead of seed-round season', s: 'Sample headline', sector: 'Index' },
  { t: 'Consumer names mixed as input costs ease', s: 'Sample headline', sector: 'Consumer' },
];
export const CALENDAR = [
  { day: 'Mon', t: 'Sample: manufacturing survey' }, { day: 'Wed', t: 'Sample: inflation print' }, { day: 'Fri', t: 'Sample: policy meeting minutes' },
];
