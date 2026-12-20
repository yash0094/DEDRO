// DEDRO read load test. Simulates many people using the app at the same time (reads only: nothing is created or changed).
// Run from the repo root:   cd app && SUPABASE_URL=... SUPABASE_ANON_KEY=... node ../scripts/loadtest.mjs [users] [rounds]
// Uses the PUBLIC anon key only. It signs in ONE guest (anonymous) and shares that session across the virtual users, because
// Supabase limits anonymous sign-ins per hour. So it measures how the database and API cope with N people reading at once.
// It does not create accounts, post, book or move money. Never put a service_role key here.
import { createRequire } from 'node:module';
import { pathToFileURL } from 'node:url';
// Find the package in the folder you run this from (app/), not next to this script.
const { createClient } = await import(pathToFileURL(createRequire(process.cwd() + '/').resolve('@supabase/supabase-js')).href);

const url = process.env.SUPABASE_URL, key = process.env.SUPABASE_ANON_KEY;
if (!url || !key) { console.error('Set SUPABASE_URL and SUPABASE_ANON_KEY (the public anon key).'); process.exit(1); }
const USERS = Number(process.argv[2] || 100), ROUNDS = Number(process.argv[3] || 5);

// Sign-in: the Cloudflare check (CAPTCHA) rightly blocks scripts from creating guests. So use the login of a real person instead:
// open the live site signed in, press F12 > Console, run the line in docs/LOAD_TEST.md, and put the result in ACCESS_TOKEN (it lasts about an hour).
// That token is like a password for that account: use it only in your own terminal, never paste it in chat or git.
let token = process.env.ACCESS_TOKEN, usedGuest = false;
if (!token) {
  const boot = createClient(url, key, { auth: { persistSession: false } });
  const { data, error } = await boot.auth.signInAnonymously();
  if (error) { console.error('Guest sign-in failed:', error.message, '\nIf this says captcha: that is the bot protection working. Set ACCESS_TOKEN instead (see docs/LOAD_TEST.md).'); process.exit(1); }
  token = data.session.access_token; usedGuest = true;
}

// What a person does when they open the app: home feed, events, companies, ideas, opportunities.
const ACTIONS = {
  feed: (c) => c.from('posts').select('*, author:profiles!posts_author_id_fkey(full_name,headline,avatar_path), company:companies(name,logo_path,verified), reactions(user_id,kind), comments(count)').order('created_at', { ascending: false }).limit(20),
  events: (c) => c.from('events').select('id,title,starts_at,price_rupees').gte('starts_at', new Date().toISOString()).order('starts_at').limit(20),
  companies: (c) => c.from('companies').select('id,name,industry,stage').eq('status', 'approved').limit(30),
  ideas: (c) => c.from('ideas').select('id,title,category,status').order('created_at', { ascending: false }).limit(20),
  jobs: (c) => c.from('jobs').select('id,title,work_mode').eq('is_open', true).limit(20),
};
const names = Object.keys(ACTIONS);
const lat = Object.fromEntries(names.map((n) => [n, []])); let errors = 0, total = 0, firstError = '';
const pct = (a, p) => a.length ? a.slice().sort((x, y) => x - y)[Math.min(a.length - 1, Math.floor((p / 100) * a.length))] : 0;

async function person() {
  const c = createClient(url, key, { auth: { persistSession: false }, global: { headers: { Authorization: `Bearer ${token}` } } });
  for (let r = 0; r < ROUNDS; r++) for (const n of names) {
    const t0 = performance.now(); const res = await ACTIONS[n](c); const ms = performance.now() - t0;
    total++; if (res.error) { errors++; firstError ||= res.error.message; } else lat[n].push(ms);
  }
}
const start = performance.now();
await Promise.all(Array.from({ length: USERS }, person));
const secs = (performance.now() - start) / 1000;
console.log(`\n${USERS} virtual people x ${ROUNDS} rounds x ${names.length} screens = ${total} requests in ${secs.toFixed(1)} s (${(total / secs).toFixed(0)} req/s)`);
console.log('screen        p50 ms   p95 ms   p99 ms   ok');
for (const n of names) console.log(n.padEnd(12), String(Math.round(pct(lat[n], 50))).padStart(8), String(Math.round(pct(lat[n], 95))).padStart(8), String(Math.round(pct(lat[n], 99))).padStart(8), String(lat[n].length).padStart(6));
const rate = (errors / total) * 100;
console.log(`\nErrors: ${errors} of ${total} (${rate.toFixed(2)}%)`); if (firstError) console.log('First error:', firstError);
const all = names.flatMap((n) => lat[n]);
const p95 = pct(all, 95);
console.log(`Overall p95: ${Math.round(p95)} ms`);
console.log(rate < 1 && p95 < 1500 ? 'PASS: under 1% errors and p95 under 1.5 s.' : 'ATTENTION: errors above 1% or p95 above 1.5 s. See docs/LOAD_TEST.md.');
if (usedGuest) console.log('\nClean up the guest this created (Supabase SQL editor):\n  delete from auth.users where is_anonymous and created_at > now() - interval \'1 hour\';');
process.exit(rate < 1 && p95 < 1500 ? 0 : 2);
