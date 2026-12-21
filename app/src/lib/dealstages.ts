/**
 * Deal pipeline vocabulary and small calculations. Pure functions, tested in dealstages.test.ts.
 * The database accepts the original six stage keys and three newer ones (screening, decision, archived).
 * Until the investor update (step 10) is run, only the original six are offered, so the app never writes a value the database would refuse.
 */
export type Stage = 'sourced' | 'screening' | 'reviewing' | 'diligence' | 'offer' | 'decision' | 'invested' | 'passed' | 'archived';
export const STAGES: [Stage, string][] = [
  ['sourced', 'Discovered'], ['screening', 'Screening'], ['reviewing', 'Under review'], ['diligence', 'Due diligence'],
  ['offer', 'Negotiation'], ['decision', 'Decision'], ['invested', 'Closed'], ['passed', 'Rejected'], ['archived', 'Archived'],
];
export const LEGACY_STAGES: Stage[] = ['sourced', 'reviewing', 'diligence', 'offer', 'invested', 'passed'];
export const stagesFor = (ready: boolean) => (ready ? STAGES : STAGES.filter(([k]) => LEGACY_STAGES.includes(k)));
export const stageLabel = (s: string) => STAGES.find(([k]) => k === s)?.[1] ?? s;
/** Still being worked on (not closed, rejected or archived). */
export const isLive = (s: string) => !['invested', 'passed', 'archived'].includes(s);

export type Category = 'general' | 'financial' | 'legal' | 'commercial' | 'operational' | 'market' | 'management' | 'risk';
export const CATEGORIES: [Category, string][] = [['general', 'General'], ['financial', 'Financial'], ['legal', 'Legal'], ['commercial', 'Commercial'], ['operational', 'Operational'], ['market', 'Market'], ['management', 'Management'], ['risk', 'Risk']];
export const STARTER: { label: string; category: Category }[] = [
  { label: 'Review pitch deck', category: 'general' }, { label: 'Check founder background', category: 'management' }, { label: 'Review financials', category: 'financial' },
  { label: 'Review cap table', category: 'financial' }, { label: 'Market and competitors', category: 'market' }, { label: 'Legal and compliance', category: 'legal' },
];

export type Check = { id: string; deal_id: string; label: string; done: boolean; category?: string };
export function progress(checks: Check[], dealId: string) {
  const k = checks.filter((x) => x.deal_id === dealId);
  const done = k.filter((x) => x.done).length;
  return { n: k.length, done, pct: k.length ? Math.round((done / k.length) * 100) : 0 };
}
/** Checks grouped by category in the usual order; empty categories are left out. */
export function byCategory<T extends { category?: string }>(checks: T[]): { category: string; label: string; items: T[] }[] {
  return CATEGORIES.map(([k, label]) => ({ category: k, label, items: checks.filter((x) => (x.category ?? 'general') === k) })).filter((g) => g.items.length);
}

type D = { stage: string; ticket_rupees: number };
export function pipelineSummary(deals: D[]) {
  const live = deals.filter((d) => isLive(d.stage));
  const perStage = Object.fromEntries(STAGES.map(([k]) => [k, deals.filter((d) => d.stage === k).length])) as Record<Stage, number>;
  const closed = deals.filter((d) => d.stage === 'invested'), rejected = deals.filter((d) => d.stage === 'passed').length;
  return {
    live: live.length, inPlay: live.reduce((s, d) => s + d.ticket_rupees, 0), closed: closed.length, closedTicket: closed.reduce((s, d) => s + d.ticket_rupees, 0), rejected, perStage,
    // Of the deals that reached a decision, how many were closed. Needs at least one decision to mean anything.
    closeRate: closed.length + rejected ? Math.round((closed.length / (closed.length + rejected)) * 100) : null,
  };
}
/** The next stage along the main path, or null at the end (closed, rejected and archived are chosen by hand). */
export function nextStage(s: string, ready: boolean): Stage | null {
  const path = stagesFor(ready).map(([k]) => k).filter((k) => !['invested', 'passed', 'archived'].includes(k));
  const i = path.indexOf(s as Stage);
  return i >= 0 && i < path.length - 1 ? path[i + 1] : null;
}
