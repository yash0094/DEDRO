import { currentValue, series, type Investment, type Point } from './calc.ts';

/** Pure money maths for VAULT: performance over a period, who earned what, SIP schedule. Unit-tested in vault.test.ts. */
export const PERIODS = [['7D', 7], ['30D', 30], ['90D', 90], ['ALL', 0]] as const;
export type Period = (typeof PERIODS)[number][0];
export const daysOf = (p: Period) => PERIODS.find((x) => x[0] === p)![1];

const r2 = (n: number) => Math.round(n * 100) / 100;
const iso = (d: Date) => d.toISOString().slice(0, 10);
const addDays = (d: string, n: number) => { const x = new Date(d + 'T00:00:00Z'); x.setUTCDate(x.getUTCDate() + n); return iso(x); };

/** Value of one holding on a date: nothing before it was bought, then the latest valuation on or before the date, else what was paid. */
export function valueOn(inv: Investment, date: string): number {
  if (inv.invested_on > date) return 0;
  let best: { valued_on: string; value: number } | null = null;
  for (const v of inv.valuations) if (v.valued_on <= date && (!best || v.valued_on > best.valued_on)) best = v;
  return best ? best.value : inv.amount;
}

/** Gain of one holding over the last `days` days. Money put in during the period is not counted as profit. */
export function gainOver(inv: Investment, days: number, today: string) {
  const start = days ? addDays(today, -days) : inv.invested_on;
  const boughtBefore = inv.invested_on <= start;
  const base = boughtBefore ? valueOn(inv, start) : inv.amount;
  const end = valueOn(inv, today);
  if (inv.invested_on > today) return { base: 0, end: 0, gain: 0, pct: 0 };
  const gain = r2(end - base);
  return { base: r2(base), end: r2(end), gain, pct: base ? r2((gain / base) * 100) : 0 };
}

/** Total gain, percentage and chart points for 7, 30, 90 days or all time. */
export function performance(list: Investment[], days: number, today = iso(new Date())) {
  if (!list.length) return { gain: 0, pct: 0, base: 0, points: [] as Point[] };
  let base = 0, gain = 0;
  for (const i of list) { const g = gainOver(i, days, today); base += g.base; gain += g.gain; }
  let points: Point[];
  if (!days) points = series(list, today);
  else {
    const step = days <= 30 ? 1 : Math.ceil(days / 30);
    points = [];
    for (let k = days; k >= 0; k -= step) { const d = addDays(today, -k); points.push({ month: d, value: r2(list.reduce((s, i) => s + valueOn(i, d), 0)) }); }
    if (points[points.length - 1].month !== today) points.push({ month: today, value: r2(list.reduce((s, i) => s + valueOn(i, today), 0)) });
  }
  return { gain: r2(gain), pct: base ? r2((gain / base) * 100) : 0, base: r2(base), points };
}

/** Gain between two chosen dates. Money first put in during the period is not counted as profit. */
export function gainBetween(list: Investment[], from: string, to: string) {
  let base = 0, gain = 0;
  for (const i of list) {
    if (i.invested_on > to) continue;
    const b = i.invested_on > from ? i.amount : valueOn(i, from);
    base += b; gain += valueOn(i, to) - b;
  }
  return { gain: r2(gain), pct: base ? r2((gain / base) * 100) : 0, base: r2(base) };
}

/** Each holding's gain in the period, best first. Holdings that did not earn are included with a negative or zero gain. */
export function contributors(list: Investment[], days: number, today = iso(new Date())) {
  return list.filter((i) => i.invested_on <= today).map((i) => ({ id: i.id, name: i.name, category: i.category, ...gainOver(i, days, today) })).sort((a, b) => b.gain - a.gain);
}

export type Sip = { id: string; name: string; amount: number; day_of_month: number; active: boolean; started_on: string };

/** The next contribution date on or after today (a plan runs on its day each month). */
export function nextSip(plan: Pick<Sip, 'day_of_month'>, today = iso(new Date())): string {
  const [y, m, d] = today.split('-').map(Number);
  const mk = (yy: number, mm: number) => `${yy}-${String(mm).padStart(2, '0')}-${String(plan.day_of_month).padStart(2, '0')}`;
  if (d <= plan.day_of_month) return mk(y, m);
  return m === 12 ? mk(y + 1, 1) : mk(y, m + 1);
}
/** True when this month's contribution is due (the day has come) and no contribution is recorded for this month yet. */
export function sipDue(plan: Sip, contributedMonths: string[], today = iso(new Date())): boolean {
  if (!plan.active || plan.started_on > today) return false;
  const [, , d] = today.split('-').map(Number);
  return d >= plan.day_of_month && !contributedMonths.includes(today.slice(0, 7));
}
export const monthlySip = (plans: Sip[]) => r2(plans.filter((p) => p.active).reduce((s, p) => s + p.amount, 0));

/** Donut slices: start angle and sweep in degrees, biggest first, smallest ones grouped as "Other" past `max`. */
export function donut(items: { name: string; value: number }[], max = 5) {
  const sorted = [...items].filter((x) => x.value > 0).sort((a, b) => b.value - a.value);
  const head = sorted.slice(0, max), rest = sorted.slice(max);
  const all = rest.length ? [...head, { name: 'Other', value: rest.reduce((s, x) => s + x.value, 0) }] : head;
  const total = all.reduce((s, x) => s + x.value, 0) || 1;
  let a = 0;
  return all.map((x) => { const sweep = (x.value / total) * 360; const out = { ...x, pct: r2((x.value / total) * 100), start: a, sweep }; a += sweep; return out; });
}
export { currentValue };
