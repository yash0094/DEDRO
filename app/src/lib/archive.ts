export type ArchivePost = { id: string; headline: string; summary: string; category: string; event_date: string; date_precision: 'day' | 'month' | 'year'; source_url: string; verification_status: string; publication_status?: string; company: { company_name: string; industry: string; location_evidence?: string } | null };
export type Stat = { id: string; year: number; geography: string; metric_name: string; metric_value: number; metric_unit: string; reporting_period: string; source_url: string; methodology: string };
export const PROOF: Record<string, string> = { officially_verified: 'Official source', company_confirmed: 'Company confirmed', multiple_sources: 'Two or more sources', single_source: 'One source', unverified: 'Not checked', disputed: 'Sources disagree', outdated: 'Needs a new check' };
/** Shows a date only as exactly as it is known: "10 May 2023", "May 2023" or "2023". */
export function archiveDate(iso: string, precision: string): string {
  const [y, m, d] = iso.split('-').map(Number), name = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'][m - 1];
  return precision === 'year' ? String(y) : precision === 'month' ? `${name} ${y}` : `${d} ${name} ${y}`;
}
