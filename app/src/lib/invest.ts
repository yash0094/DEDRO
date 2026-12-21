import { currentValue, split, type Investment } from './calc.ts';

/**
 * Portfolio maths for CAPITAL: money in and out, returns (including IRR), concentration, stress tests, rebalancing.
 * Pure functions, unit-tested in invest.test.ts. Everything describes the records the person entered. Nothing is a forecast.
 *
 * How the numbers are defined (kept simple on purpose):
 *   Money in       = first amount + extra contributions
 *   Value now      = latest recorded value of what is still held (update it after a partial sale)
 *   Cash received  = income (dividends, interest, distributions) + sale proceeds
 *   Total gain     = value now + cash received - money in
 *   Realised vs unrealised is not split, because that needs the cost of each part sold, which is not tracked.
 */
export type FlowKind = 'contribution' | 'dividend' | 'interest' | 'distribution' | 'proceeds';
export type Flow = { id?: string; investment_id: string; kind: FlowKind; amount: number; flow_on: string; note?: string };
export const FLOW_LABEL: Record<FlowKind, string> = { contribution: 'Added money', dividend: 'Dividend', interest: 'Interest', distribution: 'Distribution', proceeds: 'Sale proceeds' };
export const INCOME: FlowKind[] = ['dividend', 'interest', 'distribution'];
const r2 = (n: number) => Math.round(n * 100) / 100;
const iso = (d: Date) => d.toISOString().slice(0, 10);
const DAY = 86400000;
const days = (a: string, b: string) => (Date.parse(b + 'T00:00:00Z') - Date.parse(a + 'T00:00:00Z')) / DAY;

/** Yearly return (percent) that makes the dated cash flows add up to zero. Needs money out and money back, over at least 30 days. */
export function xirr(cf: { date: string; amount: number }[]): number | null {
  const f = cf.filter((x) => Number.isFinite(x.amount) && x.amount !== 0);
  if (!f.some((x) => x.amount < 0) || !f.some((x) => x.amount > 0)) return null;
  const sorted = [...f].sort((a, b) => a.date.localeCompare(b.date));
  const t0 = sorted[0].date;
  if (days(t0, sorted[sorted.length - 1].date) < 30) return null;
  const npv = (r: number) => sorted.reduce((s, x) => s + x.amount / Math.pow(1 + r, days(t0, x.date) / 365), 0);
  let lo = -0.9999, hi = 100;
  let flo = npv(lo), fhi = npv(hi);
  if (!Number.isFinite(flo) || !Number.isFinite(fhi) || flo * fhi > 0) return null;
  for (let i = 0; i < 200; i++) {
    const mid = (lo + hi) / 2, fm = npv(mid);
    if (Math.abs(fm) < 1e-7) return r2(mid * 100);
    if (flo * fm < 0) { hi = mid; fhi = fm; } else { lo = mid; flo = fm; }
  }
  return r2(((lo + hi) / 2) * 100);
}

/** The dated cash flows of one holding, from the investor's side: money in is negative, money back is positive, value now counts as money back today. */
export function holdingFlows(inv: Investment, flows: Flow[], today = iso(new Date())): { date: string; amount: number }[] {
  const out = [{ date: inv.invested_on, amount: -inv.amount }];
  for (const f of flows) {
    if (f.investment_id !== inv.id) continue;
    out.push({ date: f.flow_on, amount: f.kind === 'contribution' ? -f.amount : f.amount });
  }
  const v = currentValue(inv);
  if (v > 0) out.push({ date: today, amount: v });
  return out;
}

export function summary(invs: Investment[], flows: Flow[], today = iso(new Date())) {
  const ids = new Set(invs.map((i) => i.id));
  const fl = flows.filter((f) => ids.has(f.investment_id));
  const sum = (k: FlowKind[]) => fl.filter((f) => k.includes(f.kind)).reduce((s, f) => s + f.amount, 0);
  const moneyIn = invs.reduce((s, i) => s + i.amount, 0) + sum(['contribution']);
  const valueNow = invs.reduce((s, i) => s + currentValue(i), 0);
  const income = sum(INCOME), proceeds = sum(['proceeds']);
  const gain = valueNow + income + proceeds - moneyIn;
  const all = invs.flatMap((i) => holdingFlows(i, fl, today));
  return {
    moneyIn: r2(moneyIn), valueNow: r2(valueNow), income: r2(income), proceeds: r2(proceeds), gain: r2(gain),
    returnPct: moneyIn > 0 ? r2((gain / moneyIn) * 100) : 0, irr: invs.length ? xirr(all) : null,
  };
}

/** How much of the portfolio sits in a few holdings. HHI runs from near 0 (very spread) to 10000 (one holding). */
export function concentration(invs: Investment[]) {
  const vals = invs.map((i) => ({ name: i.name, v: currentValue(i) })).filter((x) => x.v > 0).sort((a, b) => b.v - a.v);
  const total = vals.reduce((s, x) => s + x.v, 0);
  if (!total) return null;
  const pct = (n: number) => r2((vals.slice(0, n).reduce((s, x) => s + x.v, 0) / total) * 100);
  const hhi = Math.round(vals.reduce((s, x) => s + ((x.v / total) * 100) ** 2, 0));
  const top1 = pct(1);
  const level: 'low' | 'moderate' | 'high' = top1 >= 40 || hhi >= 2500 ? 'high' : top1 >= 25 || hhi >= 1500 ? 'moderate' : 'low';
  return { top1: { name: vals[0].name, pct: top1 }, top3: pct(3), hhi, level, count: vals.length };
}

/** Plain risk messages from the holdings. Describes the mix, never says what to do. */
export function riskAlerts(invs: Investment[]): string[] {
  const out: string[] = [];
  const c = concentration(invs);
  if (!c) return out;
  if (c.top1.pct >= 25) out.push(`${c.top1.name} is ${c.top1.pct}% of the portfolio.`);
  const cat = split(invs, 'category')[0];
  if (cat && cat.pct >= 60 && invs.length > 1) out.push(`${cat.pct}% is in one asset type (${cat.name}).`);
  const sec = split(invs.filter((i) => i.sector), 'sector')[0];
  if (sec && sec.pct >= 50 && invs.filter((i) => i.sector).length > 1) out.push(`${sec.pct}% of what has a sector is in ${sec.name}.`);
  const high = invs.filter((i) => i.risk === 'high').reduce((s, i) => s + currentValue(i), 0);
  const total = invs.reduce((s, i) => s + currentValue(i), 0);
  if (total && (high / total) * 100 >= 50) out.push(`${r2((high / total) * 100)}% is marked high risk.`);
  return out;
}

/** What the portfolio would be worth if each asset type moved by the given percentages. A what-if, not a forecast. */
export function stress(invs: Investment[], shocks: Record<string, number>) {
  const before = invs.reduce((s, i) => s + currentValue(i), 0);
  const after = invs.reduce((s, i) => s + currentValue(i) * (1 + (shocks[i.category] ?? shocks['*'] ?? 0) / 100), 0);
  return { before: r2(before), after: r2(after), delta: r2(after - before), pct: before ? r2(((after - before) / before) * 100) : 0 };
}

/** Rebalancing analysis: how far each asset type is from its target share, and the amount that would close the gap. */
export function drift(invs: Investment[], targets: Record<string, number>) {
  const total = invs.reduce((s, i) => s + currentValue(i), 0);
  const names = [...new Set([...invs.map((i) => i.category), ...Object.keys(targets)])];
  return names.map((name) => {
    const v = invs.filter((i) => i.category === name).reduce((s, i) => s + currentValue(i), 0);
    const now = total ? (v / total) * 100 : 0, want = targets[name] ?? 0;
    return { name, value: r2(v), now: r2(now), target: want, diff: r2(now - want), move: r2(((want - now) / 100) * total) };
  }).sort((a, b) => Math.abs(b.diff) - Math.abs(a.diff));
}

/** Money received by month, for the cash-flow history. */
export function byMonth(flows: Flow[]) {
  const m = new Map<string, { month: string; income: number; added: number; proceeds: number }>();
  for (const f of flows) {
    const k = f.flow_on.slice(0, 7);
    const row = m.get(k) ?? { month: k, income: 0, added: 0, proceeds: 0 };
    if (f.kind === 'contribution') row.added += f.amount; else if (f.kind === 'proceeds') row.proceeds += f.amount; else row.income += f.amount;
    m.set(k, row);
  }
  return [...m.values()].map((r) => ({ ...r, income: r2(r.income), added: r2(r.added), proceeds: r2(r.proceeds) })).sort((a, b) => a.month.localeCompare(b.month));
}

/** Income received in the last 12 months (a record of the past, not a promise of future income). */
export function incomeLast12(flows: Flow[], today = iso(new Date())): number {
  const from = iso(new Date(Date.parse(today + 'T00:00:00Z') - 365 * DAY));
  return r2(flows.filter((f) => INCOME.includes(f.kind) && f.flow_on > from && f.flow_on <= today).reduce((s, f) => s + f.amount, 0));
}

/** Watchlist alerts that are currently triggered. */
export function triggered(list: { symbol: string; alert_above: number | null; alert_below: number | null }[], price: (s: string) => number | null) {
  const out: { symbol: string; text: string }[] = [];
  for (const w of list) {
    const p = price(w.symbol);
    if (p === null) continue;
    if (w.alert_above !== null && p >= w.alert_above) out.push({ symbol: w.symbol, text: `${w.symbol} is at ${p}, at or above your ${w.alert_above} alert.` });
    if (w.alert_below !== null && p <= w.alert_below) out.push({ symbol: w.symbol, text: `${w.symbol} is at ${p}, at or below your ${w.alert_below} alert.` });
  }
  return out;
}
