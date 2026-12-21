/** Finding rounds to look at: filters, sorting and small helpers. Pure functions, tested in discovery.test.ts. */
export type Round = {
  id: string; title: string; target_rupees: number; min_ticket: number; closes_on: string; raised: number; investors: number; company_id: string;
  company: { name: string; industry: string; stage: string; city?: string; verified?: boolean; team_size?: number | null } | null;
};
export type Filter = { text: string; industry: string; stage: string; city: string; budget: number | null; minTarget: number | null; maxTarget: number | null; verifiedOnly: boolean };
export const NO_FILTER: Filter = { text: '', industry: '', stage: '', city: '', budget: null, minTarget: null, maxTarget: null, verifiedOnly: false };

export const share = (r: Pick<Round, 'raised' | 'target_rupees'>) => (r.target_rupees > 0 ? Math.min(100, Math.round((r.raised / r.target_rupees) * 100)) : 0);
export const daysLeft = (closes: string, today = new Date().toISOString().slice(0, 10)) => Math.ceil((Date.parse(closes + 'T00:00:00Z') - Date.parse(today + 'T00:00:00Z')) / 86400000);

export function filterRounds(list: Round[], f: Filter): Round[] {
  const q = f.text.trim().toLowerCase();
  return list.filter((r) => {
    const co = r.company;
    if (q && !`${r.title} ${co?.name ?? ''} ${co?.industry ?? ''}`.toLowerCase().includes(q)) return false;
    if (f.industry && co?.industry !== f.industry) return false;
    if (f.stage && co?.stage !== f.stage) return false;
    if (f.city && co?.city !== f.city) return false;
    if (f.budget !== null && r.min_ticket > f.budget) return false;
    if (f.minTarget !== null && r.target_rupees < f.minTarget) return false;
    if (f.maxTarget !== null && r.target_rupees > f.maxTarget) return false;
    if (f.verifiedOnly && !co?.verified) return false;
    return true;
  });
}
export type SortKey = 'closing' | 'progress' | 'target';
export const sortRounds = (list: Round[], by: SortKey): Round[] => [...list].sort((a, b) =>
  by === 'closing' ? a.closes_on.localeCompare(b.closes_on) : by === 'progress' ? share(b) - share(a) : b.target_rupees - a.target_rupees);

export function facets(list: Round[]) {
  const uniq = (xs: (string | undefined)[]) => [...new Set(xs.filter((x): x is string => !!x))].sort((a, b) => a.localeCompare(b));
  return { industries: uniq(list.map((r) => r.company?.industry)), stages: uniq(list.map((r) => r.company?.stage)), cities: uniq(list.map((r) => r.company?.city)) };
}
/** How many filters are switched on, for a small badge. */
export const active = (f: Filter) => [f.text.trim(), f.industry, f.stage, f.city, f.budget, f.minTarget, f.maxTarget, f.verifiedOnly].filter((x) => x !== '' && x !== null && x !== false).length;
/** Parse a rupee amount typed by a person. Blank is null; anything that is not a number from 0 to 1e12 is NaN. */
export function rupees(s: string): number | null {
  if (!s.trim()) return null;
  const n = Number(s.replace(/[,\s₹]/g, ''));
  return Number.isFinite(n) && n >= 0 && n < 1e12 ? n : NaN;
}
