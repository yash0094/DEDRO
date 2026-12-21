// TEST-ONLY stand-in for the real price/result files, so the loader can be tested without internet.
// These numbers are made up on purpose and are never loaded into the real database (the real files come from scripts/demo/fetch-real.py).
import { LISTED } from '../../scripts/demo/listed.mjs';
export function fixtureFiles(nCompanies = 30) {
  let s = 12345; const r = () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
  const p = ['symbol,date,close,volume'], q = ['symbol,quarter_end,revenue_cr,net_profit_cr,eps,source'];
  for (const c of LISTED.slice(0, nCompanies)) {
    let px = 100 + r() * 900; const end = Date.UTC(2026, 11, 21);
    for (let d = end - 5 * 365 * 86400000; d <= end; d += 86400000) { const dt = new Date(d), wd = dt.getUTCDay(); if (wd === 0 || wd === 6) continue; px *= 1 + (r() - 0.48) * 0.03; p.push(`${c.symbol},${dt.toISOString().slice(0, 10)},${px.toFixed(2)},${Math.floor(r() * 5e6)}`); }
    for (let i = 0; i < 20; i++) { const d = new Date(Date.UTC(2026, 8 - 3 * i, 30)); q.push(`${c.symbol},${d.toISOString().slice(0, 10)},${(1000 + r() * 9000).toFixed(2)},${(50 + r() * 900).toFixed(2)},${(1 + r() * 30).toFixed(2)},test-fixture`); }
  }
  return { pricesCsv: p.join('\n'), resultsCsv: q.join('\n') };
}
