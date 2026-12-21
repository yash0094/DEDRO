/**
 * Deal calculators: discounted cash flow, rounds and dilution, return scenarios, comparable multiples, and a memo template.
 * Pure functions, unit-tested in dealmath.test.ts. These are arithmetic on the numbers you type in. They are not valuations, forecasts or advice.
 */
const r2 = (n: number) => Math.round(n * 100) / 100;

/** Discounted cash flow. `flows` are the expected cash flows for years 1..N. `rate` and `growth` are percentages a year. Needs rate above growth. */
export function dcf(flows: number[], rate: number, growth: number) {
  const r = rate / 100, g = growth / 100;
  if (!flows.length || flows.length > 30 || !flows.every(Number.isFinite) || !(r > 0) || !(r > g) || g < -0.5) return null;
  const pv = flows.reduce((s, f, i) => s + f / Math.pow(1 + r, i + 1), 0);
  const tv = (flows[flows.length - 1] * (1 + g)) / (r - g) / Math.pow(1 + r, flows.length);
  const ev = pv + tv;
  return { pv: r2(pv), tv: r2(tv), ev: r2(ev), tvShare: ev > 0 ? r2((tv / ev) * 100) : null };
}

/** One funding round. `ownedPct` is the share you or a founder hold before the round. */
export function round(a: { preMoney: number; raise: number; ownedPct: number }) {
  if (!(a.preMoney > 0) || !(a.raise > 0) || a.ownedPct < 0 || a.ownedPct > 100) return null;
  const post = a.preMoney + a.raise;
  const newPct = (a.raise / post) * 100;
  const after = a.ownedPct * (a.preMoney / post);
  return { postMoney: r2(post), newInvestorPct: r2(newPct), ownedAfter: r2(after), diluted: r2(a.ownedPct - after) };
}

/** Several rounds in a row: ownership after each. */
export function rounds(startPct: number, list: { preMoney: number; raise: number }[]) {
  let own = startPct;
  const out: { postMoney: number; investorPct: number; ownedAfter: number }[] = [];
  for (const x of list) {
    const r = round({ ...x, ownedPct: own });
    if (!r) return null;
    own = r.ownedAfter;
    out.push({ postMoney: r.postMoney, investorPct: r.newInvestorPct, ownedAfter: r.ownedAfter });
  }
  return out;
}

/** Multiple of the money put in, and the yearly rate that gets there. */
export function returns(invest: number, proceeds: number, years: number) {
  if (!(invest > 0) || proceeds < 0 || !(years > 0)) return null;
  const moic = proceeds / invest;
  return { moic: r2(moic), irr: proceeds === 0 ? -100 : r2((Math.pow(moic, 1 / years) - 1) * 100) };
}

/** What an investment could return at different exit values. Ownership at exit is what you bought, less later dilution. */
export function exitScenarios(a: { invest: number; entryPostMoney: number; years: number; futureDilution: number; exits: { label: string; exitValue: number }[] }) {
  if (!(a.invest > 0) || !(a.entryPostMoney > 0) || !(a.years > 0) || a.invest > a.entryPostMoney || a.futureDilution < 0 || a.futureDilution >= 100) return null;
  const entry = a.invest / a.entryPostMoney;
  const own = entry * (1 - a.futureDilution / 100);
  return {
    entryPct: r2(entry * 100), exitPct: r2(own * 100),
    rows: a.exits.map((e) => {
      const proceeds = e.exitValue * own;
      const x = returns(a.invest, proceeds, a.years);
      return { label: e.label, exitValue: e.exitValue, proceeds: r2(proceeds), moic: x?.moic ?? 0, irr: x?.irr ?? 0 };
    }),
  };
}

/** Comparable companies: a list of multiples (such as price to revenue) applied to the company's own metric. */
export function comps(multiples: number[], metric: number) {
  const m = multiples.filter((x) => Number.isFinite(x) && x > 0).sort((a, b) => a - b);
  if (m.length < 2 || !(metric > 0)) return null;
  const mid = m.length % 2 ? m[(m.length - 1) / 2] : (m[m.length / 2 - 1] + m[m.length / 2]) / 2;
  return { low: m[0], median: r2(mid), high: m[m.length - 1], implied: { low: r2(m[0] * metric), median: r2(mid * metric), high: r2(m[m.length - 1] * metric) } };
}

/** Break-even exit value: the company value at which you get your money back. */
export function breakEven(invest: number, entryPostMoney: number, futureDilution: number) {
  if (!(invest > 0) || !(entryPostMoney > 0) || futureDilution < 0 || futureDilution >= 100) return null;
  return r2(entryPostMoney / (1 - futureDilution / 100));
}

export type Memo = {
  name: string; sector: string; stage: string; ticket: number; valuation: number; risk: string; conviction: number; thesis: string;
  done: number; total: number; open: string[]; decision: string;
};
const inr = (n: number) => '₹' + n.toLocaleString('en-IN', { maximumFractionDigits: 0 });
/** A plain memo built only from what is on the deal card. It is a template, not an AI or an opinion. */
export function memo(d: Memo): string {
  const lines = [
    `INVESTMENT MEMORANDUM: ${d.name}`,
    '',
    `Sector: ${d.sector || 'not stated'}`,
    `Stage in our pipeline: ${d.stage}`,
    `Proposed ticket: ${d.ticket ? inr(d.ticket) : 'not set'}`,
    `Company valuation: ${d.valuation ? inr(d.valuation) : 'not set'}${d.ticket && d.valuation ? ` (ticket is ${r2((d.ticket / d.valuation) * 100)}% of that value)` : ''}`,
    `Risk level (our view): ${d.risk}`,
    `Conviction (our view): ${d.conviction} of 5`,
    '',
    'Investment thesis',
    d.thesis.trim() || 'Not written yet.',
    '',
    d.total ? `Due diligence: ${d.done} of ${d.total} checks done` : 'Due diligence: no checks recorded',
    ...(d.open.length ? ['Still open:', ...d.open.map((x) => `- ${x}`)] : []),
    '',
    'Decision',
    d.decision.trim() || 'No decision recorded yet.',
    '',
    'This memo repeats the numbers entered on the deal card. It has not been verified and is not investment advice.',
  ];
  return lines.join('\n');
}
