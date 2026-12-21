import type { Mode } from './mode.ts';

/** CORE feed categories, in this exact order. */
export const CATEGORIES = [['foryou', 'FOR YOU'], ['connected', 'CONNECTED'], ['business', 'BUSINESS'], ['tasks', 'TASKS'], ['finance', 'FINANCE']] as const;
export type Category = (typeof CATEGORIES)[number][0];

/** Topics each view finds more relevant. A display preference only: it re-orders, never hides or unlocks anything. */
export const MODE_TOPICS: Record<Mode, string[]> = {
  investor: ['finance', 'business', 'opportunity'],
  founder: ['business', 'network', 'opportunity'],
  user: ['opportunity', 'network', 'general'],
};

/** Moves posts on the view's topics a few places earlier, keeping the original order otherwise. Nothing is added or removed. */
export function modeBoost<T extends { topic: string }>(list: T[], mode: Mode, lift = 4): T[] {
  const want = MODE_TOPICS[mode];
  const keyed = list.map((p, i) => ({ p, k: i - (want.includes(p.topic) ? lift : 0), i }));
  return keyed.sort((a, b) => a.k - b.k || a.i - b.i).map((x) => x.p);
}

type Postish = { author_id: string; company_id: string | null; topic: string; format: string };
/** True when a post belongs in a category. "foryou" takes everything (ranking happens elsewhere). */
export function inCategory(p: Postish, cat: Category, ctx: { connected: Set<string>; followedCompanies: Set<string>; followedPeople: Set<string> }): boolean {
  switch (cat) {
    case 'foryou': return true;
    case 'connected': return ctx.connected.has(p.author_id) || ctx.followedPeople.has(p.author_id) || (!!p.company_id && ctx.followedCompanies.has(p.company_id));
    case 'business': return p.topic === 'business' || !!p.company_id || p.format === 'showcase' || p.format === 'update' && p.topic === 'business';
    case 'tasks': return p.topic === 'opportunity' || p.format === 'opportunity' || p.format === 'poll';
    case 'finance': return p.topic === 'finance' || p.format === 'intel';
  }
}
