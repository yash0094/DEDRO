// Shared helpers for the Bengaluru business data. No network, no secrets.
export const FROM = '2021-01-01', TO = '2026-12-22';
export const slug = (s) => s.toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 80);
/** "Acme Technologies Pvt. Ltd." and "ACME TECHNOLOGIES PRIVATE LIMITED" are the same name. */
export const plainName = (s) => s.toLowerCase().replace(/\b(private|pvt|public|limited|ltd|llp|opc|\(opc\))\b\.?/g, ' ').replace(/[^a-z0-9]+/g, ' ').trim();
export const CIN = /^[LUF]\d{5}[A-Z]{2}\d{4}[A-Z]{3}\d{6}$/;
export const BENGALURU = /\b(bengaluru|bangalore|bangaluru|bengalooru|banglore)\b/i;
export const csv = (cols, rows) => [cols.join(','), ...rows.map((r) => cols.map((c) => { const v = r[c]; if (v === null || v === undefined) return ''; let t = String(v); if (/^[=+\-@\t]/.test(t) && !/^-?\d+(\.\d+)?$/.test(t)) t = "'" + t; return /[",\n]/.test(t) ? `"${t.replace(/"/g, '""')}"` : t; }).join(','))].join('\n') + '\n';
/** Reads a CSV with quotes, commas and line breaks inside fields. */
export function parseCsv(text) {
  const rows = []; let row = [], f = '', q = false; const t = text.replace(/^\uFEFF/, '');
  for (let i = 0; i < t.length; i++) { const ch = t[i]; if (q) { if (ch === '"') { if (t[i + 1] === '"') { f += '"'; i++; } else q = false; } else f += ch; } else if (ch === '"') q = true; else if (ch === ',') { row.push(f); f = ''; } else if (ch === '\n' || ch === '\r') { if (ch === '\r' && t[i + 1] === '\n') i++; row.push(f); f = ''; if (row.some((x) => x !== '')) rows.push(row); row = []; } else f += ch; }
  if (f !== '' || row.length) { row.push(f); rows.push(row); } const head = rows.shift() ?? []; return rows.map((r) => Object.fromEntries(head.map((h, i) => [h.trim(), (r[i] ?? '').trim()])));
}
/** Dates as the government files write them: 30-12-2022, 30/12/2022 or 2022-12-30. Anything else is no date. */
export function day(s) { let m; if ((m = /^(\d{4})-(\d{2})-(\d{2})/.exec(s ?? ''))) { /* ok */ } else if ((m = /^(\d{1,2})[-/](\d{1,2})[-/](\d{4})$/.exec(s ?? ''))) m = [0, m[3], m[2].padStart(2, '0'), m[1].padStart(2, '0')]; else return null; const iso = `${m[1]}-${m[2]}-${m[3]}`; const d = new Date(iso + 'T00:00:00Z'); return !Number.isNaN(+d) && d.toISOString().slice(0, 10) === iso ? iso : null; }
/** 2023-05 and 2023 are real information too: keep how exact the date is. */
export function when(s) { if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return { date: day(s), precision: day(s) ? 'day' : 'unknown' }; if (/^\d{4}-\d{2}$/.test(s)) return { date: day(s + '-01'), precision: 'month' }; if (/^\d{4}$/.test(s)) return { date: `${s}-01-01`, precision: 'year' }; return { date: null, precision: 'unknown' }; }
export const domain = (u) => { try { return new URL(u).hostname.replace(/^(www|ts|cwv|media|app|startup2|startup)\./, ''); } catch { return ''; } };
export const money = (n, cur) => { if (!n) return ''; if (cur === 'INR') return n >= 1e7 ? `₹${+(n / 1e7).toFixed(2)} crore` : `₹${+(n / 1e5).toFixed(2)} lakh`; return n >= 1e9 ? `$${+(n / 1e9).toFixed(2)} billion` : `$${+(n / 1e6).toFixed(2)} million`; };

/**
 * The official register file (data.gov.in "Company Master Data") -> Bengaluru companies registered in the period.
 * Keeps no e-mail address and no names of people. Every line that is left out is listed with the reason.
 */
export function fromRegister(rows, sourceUrl, asOf) {
  const pick = (r, ...names) => { const keys = Object.keys(r); for (const n of names) { const k = keys.find((x) => x.toLowerCase().replace(/[^a-z]/g, '') === n); if (k && r[k] !== '' && r[k] !== 'NA') return r[k]; } return ''; };
  const ok = [], bad = [], seen = new Set(); const no = (r, why) => bad.push({ record: pick(r, 'corporateidentificationnumber', 'cin') || pick(r, 'companyname'), reason: why });
  for (const r of rows) {
    const cin = pick(r, 'corporateidentificationnumber', 'cin').toUpperCase(), name = pick(r, 'companyname', 'companynames'), addr = pick(r, 'registeredofficeaddress', 'companyregisteredofficeaddress'), inc = day(pick(r, 'dateofregistration', 'companyregistrationdatedate', 'companyregistrationdate', 'dateofincorporation'));
    if (!CIN.test(cin)) { no(r, 'CIN missing or not valid'); continue; } if (seen.has(cin)) { no(r, 'same CIN twice'); continue; }
    if (!name) { no(r, 'no company name'); continue; } if (!inc) { no(r, 'no valid registration date'); continue; } if (inc < FROM || inc > TO) { no(r, 'registered outside 2021 to 2026'); continue; }
    if (Number(cin.slice(8, 12)) !== Number(inc.slice(0, 4))) { no(r, 'year in the CIN and the registration date do not agree'); continue; }
    if (!BENGALURU.test(addr)) { no(r, 'no Bengaluru in the registered address'); continue; }
    seen.add(cin); const num = (x) => { const v = Number(String(x).replace(/,/g, '')); return x !== '' && Number.isFinite(v) ? v : null; };
    ok.push({ ext_id: 'cin-' + cin.toLowerCase(), company_name: name, legal_entity_name: name, cin, incorporation_date: inc, industry: pick(r, 'principalbusinessactivityaspercin', 'principalbusinessactivity', 'industrialclass', 'activitydescription') || 'Other', registered_office: addr.replace(/\s+/g, ' ').slice(0, 300), location_type: 'registered_office', location_evidence: 'Registered address in the official company register',
      company_status: pick(r, 'companystatus') || null, company_status_as_of: asOf, company_class: pick(r, 'companyclass') || null, company_category: pick(r, 'companycategory') || null, authorised_capital: num(pick(r, 'authorizedcap', 'authorizedcapital', 'authorisedcapital')), paid_up_capital: num(pick(r, 'paidupcapital')), source_url: sourceUrl, verification_status: 'officially_verified' });
  }
  return { ok, bad };
}
