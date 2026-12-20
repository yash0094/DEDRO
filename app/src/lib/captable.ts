export type Holder = { id: string; name: string; kind: string; shares: number };

/** Each holder's share of all shares, as a percentage with two decimals. */
export function ownership<T extends Holder>(hs: T[]): { total: number; rows: (T & { pct: number })[] } {
  const total = hs.reduce((a, h) => a + h.shares, 0);
  return { total, rows: hs.map((h) => ({ ...h, pct: total ? Math.round((h.shares / total) * 10000) / 100 : 0 })) };
}

/** A new round: an investor puts in `invest` at a pre-money valuation. Shares are issued at the round price. */
export function round(total: number, invest: number, preMoney: number) {
  if (!(total > 0) || !(invest > 0) || !(preMoney > 0)) return null;
  const price = preMoney / total;
  const newShares = Math.round(invest / price);
  const after = total + newShares;
  return { price, newShares, after, investorPct: Math.round((newShares / after) * 10000) / 100, dilution: Math.round((newShares / after) * 10000) / 100 };
}
