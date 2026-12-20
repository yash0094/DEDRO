/** Parses an amount typed by a person. Returns null unless it is a positive number below 100 billion. */
export function parseAmount(s: string): number | null {
  const n = Number(s.replace(/[,\s₹]/g, ''));
  return Number.isFinite(n) && n > 0 && n < 1e11 ? Math.round(n * 100) / 100 : null;
}
/** A date typed as YYYY-MM-DD that really exists, else null. Blank is allowed by callers. */
export function parseDate(s: string): string | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) return null;
  const d = new Date(s + 'T00:00:00Z');
  return Number.isNaN(d.getTime()) || d.toISOString().slice(0, 10) !== s ? null : s;
}

/** Keep only safe characters so a file name can never break the storage path. */
export const safeName = (n: string) => n.replace(/[^A-Za-z0-9._-]+/g, '-').replace(/^[-.]+/, '').slice(-60) || 'file';
