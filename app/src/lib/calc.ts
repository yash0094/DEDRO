// Pure money maths used by the Calculators and Portfolio screens.
// No React, no network — unit-tested in calc.test.ts.

const round2 = (n: number) => Math.round(n * 100) / 100;

export function simpleInterest(principal: number, ratePct: number, years: number) {
  const interest = round2((principal * ratePct * years) / 100);
  return { interest, total: round2(principal + interest) };
}

export function compoundInterest(principal: number, ratePct: number, years: number, timesPerYear = 1) {
  const total = round2(principal * (1 + ratePct / 100 / timesPerYear) ** (timesPerYear * years));
  return { interest: round2(total - principal), total };
}

export function profitLoss(cost: number, revenue: number) {
  const amount = round2(revenue - cost);
  const pct = cost === 0 ? 0 : round2((amount / cost) * 100);
  return { amount, pct, isProfit: amount >= 0 };
}

export function margins(turnover: number, costOfGoods: number, expenses: number) {
  const gross = round2(turnover - costOfGoods);
  const net = round2(gross - expenses);
  const pct = (v: number) => (turnover === 0 ? 0 : round2((v / turnover) * 100));
  return { gross, net, grossPct: pct(gross), netPct: pct(net) };
}

export function cagr(start: number, end: number, years: number) {
  if (start <= 0 || years <= 0) return 0;
  return round2(((end / start) ** (1 / years) - 1) * 100);
}

// ---------------------------------------------------------------------------
// Portfolio series: total value per month, from what the user recorded.
// ---------------------------------------------------------------------------
export type InvestmentRecord = {
  id: string;
  company_id: string;
  amount_invested: number;
  invested_on: string; // YYYY-MM-DD
  valuations: { valued_on: string; value: number }[];
};

export type Point = { month: string; value: number }; // month = YYYY-MM

const monthKey = (d: string) => d.slice(0, 7);

function nextMonth(m: string) {
  const [y, mo] = m.split('-').map(Number);
  return mo === 12 ? `${y + 1}-01` : `${y}-${String(mo + 1).padStart(2, '0')}`;
}

/** Value of one investment at the end of `month` (latest valuation on or before it). */
function valueAt(inv: InvestmentRecord, month: string): number {
  if (monthKey(inv.invested_on) > month) return 0;
  const past = inv.valuations
    .filter((v) => monthKey(v.valued_on) <= month)
    .sort((a, b) => a.valued_on.localeCompare(b.valued_on));
  return past.length ? past[past.length - 1].value : inv.amount_invested;
}

export function portfolioSeries(investments: InvestmentRecord[], today = new Date().toISOString().slice(0, 10)): Point[] {
  if (!investments.length) return [];
  let month = investments.map((i) => monthKey(i.invested_on)).sort()[0];
  const end = monthKey(today);
  const out: Point[] = [];
  while (month <= end && out.length < 240) {
    out.push({ month, value: round2(investments.reduce((sum, inv) => sum + valueAt(inv, month), 0)) });
    month = nextMonth(month);
  }
  return out;
}

export function portfolioTotals(investments: InvestmentRecord[], today?: string) {
  const invested = round2(investments.reduce((s, i) => s + i.amount_invested, 0));
  const series = portfolioSeries(investments, today);
  const current = series.length ? series[series.length - 1].value : 0;
  return { invested, current, ...profitLoss(invested, current) };
}

export const inr = (n: number) =>
  '₹' + n.toLocaleString('en-IN', { maximumFractionDigits: 2 });
