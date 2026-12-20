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

/** True if the date is a real day and the person is 18 or older today. */
export function adult(iso: string, today = new Date()) {
  const d = new Date(iso + 'T00:00:00Z');
  if (Number.isNaN(d.getTime()) || d.getUTCFullYear() < 1900) return false;
  const t = new Date(Date.UTC(today.getUTCFullYear() - 18, today.getUTCMonth(), today.getUTCDate()));
  return d.getTime() <= t.getTime();
}

/** Short 'In 5 days' style label for a start time. */
export function countdown(iso: string, now = Date.now()) {
  const ms = new Date(iso).getTime() - now;
  if (ms <= 0) return 'Happening now';
  const days = Math.floor(ms / 864e5), hours = Math.floor((ms % 864e5) / 36e5);
  return days > 1 ? `In ${days} days` : days === 1 ? `Tomorrow · in ${24 + hours} hours` : hours >= 1 ? `In ${hours} hour${hours === 1 ? '' : 's'}` : 'Starting soon';
}
