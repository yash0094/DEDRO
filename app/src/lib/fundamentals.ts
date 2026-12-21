/** Company results: margin and year-on-year growth from quarterly figures. Pure functions, tested in fundamentals.test.ts. Amounts are in crore rupees. */
export type Quarter = { quarter_end: string; revenue_cr: number | null; net_profit_cr: number | null; eps: number | null };
const DAY = 86400000;
const r2 = (n: number) => Math.round(n * 100) / 100;
export type Enriched = Quarter & { margin: number | null; yoy: number | null };

/** Newest first, with profit margin (profit as a percent of revenue) and revenue growth against the same quarter a year earlier. */
export function enrich(list: Quarter[]): Enriched[] {
  const sorted = [...list].sort((a, b) => b.quarter_end.localeCompare(a.quarter_end));
  return sorted.map((q) => {
    const t = Date.parse(q.quarter_end + 'T00:00:00Z');
    const prev = sorted.find((p) => { const d = (t - Date.parse(p.quarter_end + 'T00:00:00Z')) / DAY; return d >= 340 && d <= 390; });
    const margin = q.revenue_cr && q.revenue_cr > 0 && q.net_profit_cr !== null ? r2((q.net_profit_cr / q.revenue_cr) * 100) : null;
    const yoy = q.revenue_cr !== null && prev?.revenue_cr && prev.revenue_cr > 0 ? r2((q.revenue_cr / prev.revenue_cr - 1) * 100) : null;
    return { ...q, margin, yoy };
  });
}
/** Revenue over the latest four quarters, or null when fewer than four are known. */
export function lastFour(list: Quarter[]): { revenue: number; profit: number } | null {
  const four = [...list].sort((a, b) => b.quarter_end.localeCompare(a.quarter_end)).slice(0, 4);
  if (four.length < 4 || four.some((q) => q.revenue_cr === null || q.net_profit_cr === null)) return null;
  return { revenue: r2(four.reduce((s, q) => s + (q.revenue_cr as number), 0)), profit: r2(four.reduce((s, q) => s + (q.net_profit_cr as number), 0)) };
}
export const quarterLabel = (d: string) => { const m = Number(d.slice(5, 7)); return `Q${Math.ceil(m / 3)} ${d.slice(0, 4)}`; };
