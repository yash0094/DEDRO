/** Money maths for Portfolio, Holdings and Analytics. Pure functions, unit-tested in calc.test.ts. */
export type Point = { month: string; value: number }; // month = YYYY-MM
export type Investment = {
  id: string; name: string; category: string; sector: string; stage: string; risk: string; notes: string;
  amount: number; invested_on: string; company_id: string | null; valuations: { valued_on: string; value: number }[];
  region?: string;
};

export const inr = (n: number) => '₹' + n.toLocaleString('en-IN', { maximumFractionDigits: 2 });
const r2 = (n: number) => Math.round(n * 100) / 100;
const mk = (d: string) => d.slice(0, 7);
const nextMonth = (m: string) => { const [y, mo] = m.split('-').map(Number); return mo === 12 ? `${y + 1}-01` : `${y}-${String(mo + 1).padStart(2, '0')}`; };

/** Value at the end of a month: the latest valuation on or before it, else the amount invested. */
export function valueAt(inv: Investment, month: string): number {
  if (mk(inv.invested_on) > month) return 0;
  const past = inv.valuations.filter((v) => mk(v.valued_on) <= month).sort((a, b) => a.valued_on.localeCompare(b.valued_on));
  return past.length ? past[past.length - 1].value : inv.amount;
}
export function currentValue(inv: Investment): number {
  const v = [...inv.valuations].sort((a, b) => a.valued_on.localeCompare(b.valued_on));
  return v.length ? v[v.length - 1].value : inv.amount;
}

/** Month-by-month total value from the first investment to today. */
export function series(list: Investment[], today = new Date().toISOString().slice(0, 10)): Point[] {
  if (!list.length) return [];
  let m = list.map((i) => mk(i.invested_on)).sort()[0];
  const end = mk(today), out: Point[] = [];
  while (m <= end && out.length < 600) { out.push({ month: m, value: r2(list.reduce((s, i) => s + valueAt(i, m), 0)) }); m = nextMonth(m); }
  return out;
}

export function totals(list: Investment[]) {
  const invested = r2(list.reduce((s, i) => s + i.amount, 0));
  const current = r2(list.reduce((s, i) => s + currentValue(i), 0));
  const gain = r2(current - invested);
  return { invested, current, gain, pct: invested ? r2((gain / invested) * 100) : 0, up: gain >= 0 };
}

/** Share of total value per group (category, sector, stage). Sorted biggest first. */
export function split(list: Investment[], key: 'category' | 'sector' | 'stage' | 'region') {
  const sum = list.reduce((s, i) => s + currentValue(i), 0) || 1;
  const m = new Map<string, number>();
  for (const i of list) m.set(i[key] || 'Other', (m.get(i[key] || 'Other') ?? 0) + currentValue(i));
  return [...m.entries()].map(([name, value]) => ({ name, value: r2(value), pct: r2((value / sum) * 100) })).sort((a, b) => b.value - a.value);
}

/** Largest fall from a peak, in percent (0 when values only go up). */
export function maxDrawdown(points: number[]): number {
  let peak = -Infinity, worst = 0;
  for (const v of points) { peak = Math.max(peak, v); if (peak > 0) worst = Math.min(worst, (v - peak) / peak); }
  return r2(worst * 100);
}
/** Standard deviation of month-to-month returns, in percent. */
export function volatility(points: number[]): number {
  const rets: number[] = [];
  for (let i = 1; i < points.length; i++) if (points[i - 1] > 0) rets.push(points[i] / points[i - 1] - 1);
  if (rets.length < 2) return 0;
  const mean = rets.reduce((s, x) => s + x, 0) / rets.length;
  return r2(Math.sqrt(rets.reduce((s, x) => s + (x - mean) ** 2, 0) / (rets.length - 1)) * 100);
}
/** Compound annual growth rate in percent. */
export function cagr(start: number, end: number, years: number): number {
  if (start <= 0 || years <= 0) return 0;
  return r2((Math.pow(end / start, 1 / years) - 1) * 100);
}

export function csv(rows: (string | number)[][]): string {
  // A text cell that starts with = + - @ (or a tab/return) can run as a formula when the file is opened in Excel/Sheets ("CSV injection").
  // Real numbers are left alone; text gets a leading ' so it stays plain text.
  const cell = (v: string | number) => { const t = String(v); return typeof v === 'string' && /^[=+\-@\t\r]/.test(t) ? `'${t}` : t; };
  return rows.map((row) => row.map((v) => `"${cell(v).replace(/"/g, '""')}"`).join(',')).join('\n');
}
