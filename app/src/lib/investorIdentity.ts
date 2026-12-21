/** Small helpers for the investor identity card (CREDO). Pure, unit-tested in investorIdentity.test.ts. */
export const INVESTOR_CATEGORIES: [string, string][] = [['individual', 'Individual'], ['angel', 'Angel'], ['vc', 'Venture capital'], ['pe', 'Private equity'], ['institutional', 'Institutional'], ['family_office', 'Family office'], ['corporate', 'Corporate'], ['other', 'Other']];
export const categoryLabel = (k: string | null | undefined): string => INVESTOR_CATEGORIES.find(([x]) => x === k)?.[1] ?? '';

/** "Climate, Fintech ,, " -> ['Climate', 'Fintech'] */
export const splitList = (s: string | null | undefined): string[] => (s ?? '').split(/[,;\n]+/).map((x) => x.trim()).filter(Boolean).slice(0, 12);

/** The ticket range in words, or '' when none is set. `fmt` formats rupees. */
export function ticketRange(min: number | null | undefined, max: number | null | undefined, fmt: (n: number) => string): string {
  const lo = Number(min) || 0, hi = Number(max) || 0;
  if (!hi && !lo) return '';
  if (!hi) return `From ${fmt(lo)}`;
  if (lo === hi) return fmt(hi);
  return `${fmt(lo)} to ${fmt(hi)}`;
}

/** How complete the profile is: the share of the six fields that matter to founders. */
export function completeness(p: { category?: string | null; thesis?: string | null; sectors?: string | null; stages?: string | null; ticket_max?: number | null; bio?: string | null }): { pct: number; missing: string[] } {
  const checks: [string, boolean][] = [['Investor type', !!p.category], ['Thesis', !!p.thesis?.trim()], ['Sectors', !!p.sectors?.trim()], ['Stages', !!p.stages?.trim()], ['Ticket size', Number(p.ticket_max) > 0], ['About you', !!p.bio?.trim()]];
  return { pct: Math.round((checks.filter(([, ok]) => ok).length / checks.length) * 100), missing: checks.filter(([, ok]) => !ok).map(([n]) => n) };
}
