#!/usr/bin/env node
// DEDRO load test: simulates many people using the app at once and reports speed and errors.
// Run on your laptop (Node 18+). It only READS public data and does not change anything.
//
//   export SUPABASE_URL="https://<project>.supabase.co"
//   export SUPABASE_ANON_KEY="<anon public key>"          (the public one, never the service_role key)
//   export TEST_ACCOUNTS="a@example.com:Pass1234,b@example.com:Pass1234,c@example.com:Pass1234"   (3 to 5 test accounts you made in the app)
//   node scripts/load-test.mjs            (defaults: 100 virtual users for 60 seconds)
//   USERS=100 SECONDS=60 node scripts/load-test.mjs
//
// PASS means: fewer than 1% errors and 95% of requests faster than 1.5 seconds.
const URL_ = process.env.SUPABASE_URL, KEY = process.env.SUPABASE_ANON_KEY;
const USERS = Number(process.env.USERS ?? 100), SECONDS = Number(process.env.SECONDS ?? 60);
if (!URL_ || !KEY || !process.env.TEST_ACCOUNTS) { console.error('Set SUPABASE_URL, SUPABASE_ANON_KEY and TEST_ACCOUNTS first (see the top of this file).'); process.exit(2); }

async function login(email, password) {
  const r = await fetch(`${URL_}/auth/v1/token?grant_type=password`, { method: 'POST', headers: { apikey: KEY, 'content-type': 'application/json' }, body: JSON.stringify({ email, password }) });
  if (!r.ok) throw new Error(`login failed for ${email}: ${r.status}`);
  return (await r.json()).access_token;
}
const tokens = [];
for (const pair of process.env.TEST_ACCOUNTS.split(',')) { const [e, ...p] = pair.split(':'); tokens.push(await login(e.trim(), p.join(':'))); }
console.log(`Signed in ${tokens.length} test accounts. Starting ${USERS} virtual users for ${SECONDS}s...`);

const PATHS = [
  'companies?select=id,name,tagline,logo_path&status=eq.approved&order=created_at.desc&limit=20',
  'posts?select=id,body,image_path,created_at&order=created_at.desc&limit=20',
  'ideas?select=id,body,like_count,created_at&order=created_at.desc&limit=20',
  'jobs?select=id,title,work_mode&is_open=eq.true&limit=20',
  'events?select=id,title,starts_at&order=starts_at.asc&limit=20',
  'communities?select=id,name,member_count&order=created_at.desc&limit=20',
];
const times = []; let errors = 0, total = 0;
const stop = Date.now() + SECONDS * 1000;
async function user(i) {
  const token = tokens[i % tokens.length];
  while (Date.now() < stop) {
    const path = PATHS[Math.floor(Math.random() * PATHS.length)];
    const t0 = performance.now();
    try {
      const r = await fetch(`${URL_}/rest/v1/${path}`, { headers: { apikey: KEY, authorization: `Bearer ${token}` } });
      await r.arrayBuffer();
      if (!r.ok) errors++;
    } catch { errors++; }
    times.push(performance.now() - t0); total++;
    await new Promise((res) => setTimeout(res, 300 + Math.random() * 1200));   // a person pauses between taps
  }
}
await Promise.all(Array.from({ length: USERS }, (_, i) => user(i)));
times.sort((a, b) => a - b);
const pct = (p) => Math.round(times[Math.min(times.length - 1, Math.floor(times.length * p))]);
const errRate = (errors / total) * 100;
console.log(`\nRequests: ${total}   Errors: ${errors} (${errRate.toFixed(2)}%)`);
console.log(`Speed (ms)  median ${pct(0.5)}   p95 ${pct(0.95)}   slowest ${Math.round(times.at(-1))}`);
const ok = errRate < 1 && pct(0.95) < 1500;
console.log(ok ? '\nPASS: handles this load.' : '\nFAIL: too slow or too many errors. Check Supabase dashboard (CPU, connections) and tell Claude the numbers.');
process.exit(ok ? 0 : 1);
