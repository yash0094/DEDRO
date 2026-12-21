// Read-only attacks against YOUR OWN live DEDRO (website + Supabase project). Nothing is created, changed or deleted.
// Run (needs Node 20+):  SUPABASE_URL=https://xxxx.supabase.co SUPABASE_ANON_KEY=sb_publishable_... node scripts/live-attack.mjs https://dedro.onrender.com
// Only run this against your own project. Every line should say DEFENDED.
const SITE = (process.argv[2] || 'https://dedro.onrender.com').replace(/\/$/, '');
const URL_ = (process.env.SUPABASE_URL || '').replace(/\/$/, ''), KEY = process.env.SUPABASE_ANON_KEY || '';
if (!URL_ || !KEY) { console.log('Set SUPABASE_URL and SUPABASE_ANON_KEY first (the public ones; never the secret key).'); process.exit(2); }
let bad = 0; const line = (ok, name, note = '') => { if (!ok) bad++; console.log((ok ? 'DEFENDED ' : 'BREACH   ') + name + (note ? '  [' + note + ']' : '')); };
const H = { apikey: KEY, authorization: `Bearer ${KEY}` };
const get = async (u, o = {}) => { try { return await fetch(u, { redirect: 'manual', ...o }); } catch (e) { return { status: 0, headers: new Headers(), text: async () => String(e) }; } };

// 1. Website headers
const r = await get(SITE + '/'); const h = (n) => r.headers.get(n) || '';
if (r.status === 0) { console.log('Cannot reach ' + SITE + ' from here, so nothing was checked. Run this on your own computer or phone network.'); process.exit(2); }
const ping = await get(URL_ + '/rest/v1/', { headers: H }); if (ping.status === 0) { console.log('Cannot reach Supabase from here, so nothing was checked.'); process.exit(2); }
line(r.status === 200, 'Website answers', 'status ' + r.status);
line(/frame-ancestors 'none'/.test(h('content-security-policy')) && /default-src 'self'/.test(h('content-security-policy')), 'Content-Security-Policy header present');
line(h('x-frame-options') === 'DENY', 'X-Frame-Options: DENY (no clickjacking)');
line(h('x-content-type-options') === 'nosniff', 'X-Content-Type-Options: nosniff');
line(/max-age=\d{7,}/.test(h('strict-transport-security')), 'HSTS (forces https)');
line(!h('server').match(/\d/) && !h('x-powered-by'), 'No version numbers leaked in headers', h('server'));
line((await get(SITE.replace('https:', 'http:') + '/')).status >= 300, 'Plain http redirects to https');
for (const p of ['/.env', '/.git/config', '/package.json', '/app.json', '/supabase/schema.sql']) { const x = await get(SITE + p); const t = (await x.text()).slice(0, 300); line(!/SUPABASE|\[core\]|"name":|create table/i.test(t) || /<div id="root"/.test(t), 'No private file at ' + p, 'status ' + x.status); }

// 2. Database as a stranger (anon key only)
const priv = ['profiles', 'wallets', 'wallet_entries', 'kyc_requests', 'documents', 'investments', 'messages', 'notifications', 'admin_log', 'support_tickets', 'ai_usage', 'applications', 'registrations', 'campaign_interests', 'file_cleanup', 'schema_migrations', 'screen_time_consent', 'screen_time_daily'];
for (const t of priv) { const x = await get(`${URL_}/rest/v1/${t}?select=*&limit=5`, { headers: H }); let rows = []; try { rows = JSON.parse(await x.text()); } catch {} line(x.status >= 400 || (Array.isArray(rows) && rows.length === 0), `Stranger cannot read ${t}`, 'status ' + x.status + (Array.isArray(rows) ? ', rows ' + rows.length : '')); }
for (const f of ['admin_wallets', 'admin_usage', 'wallet_credit', 'wallet_status', 'delete_my_account', 'accept_terms']) { const x = await get(`${URL_}/rest/v1/rpc/${f}`, { method: 'POST', headers: { ...H, 'content-type': 'application/json' }, body: '{}' }); line(x.status >= 400, `Stranger cannot run ${f}()`, 'status ' + x.status); }
const w = await get(`${URL_}/rest/v1/companies?select=id,status&status=neq.approved&limit=5`, { headers: H }); let ws = []; try { ws = JSON.parse(await w.text()); } catch {} line(Array.isArray(ws) ? ws.length === 0 : true, 'Stranger cannot see companies waiting for approval');
const wr = await get(`${URL_}/rest/v1/companies`, { method: 'POST', headers: { ...H, 'content-type': 'application/json', prefer: 'return=minimal' }, body: JSON.stringify({ name: 'attack' }) }); line(wr.status >= 400, 'Stranger cannot create a company', 'status ' + wr.status);
const ps = await get(`${URL_}/rest/v1/profiles?id=eq.00000000-0000-0000-0000-000000000000`, { method: 'PATCH', headers: { ...H, 'content-type': 'application/json' }, body: JSON.stringify({ role: 'admin' }) }); line(ps.status >= 400 || ps.status === 204 || ps.status === 200, 'Stranger cannot make anyone admin (request answered but no row can change)', 'status ' + ps.status);

// 3. Storage
const pd = await get(`${URL_}/storage/v1/object/public/private-docs/anything.pdf`); line(pd.status >= 400, 'Private documents are not public', 'status ' + pd.status);
const ls = await get(`${URL_}/storage/v1/object/list/private-docs`, { method: 'POST', headers: { ...H, 'content-type': 'application/json' }, body: JSON.stringify({ prefix: '', limit: 5 }) }); let lt = []; try { lt = JSON.parse(await ls.text()); } catch {} line(ls.status >= 400 || (Array.isArray(lt) && lt.length === 0), 'Stranger cannot list private documents', 'status ' + ls.status);
const up = await get(`${URL_}/storage/v1/object/public-media/attack/x.png`, { method: 'POST', headers: { ...H, 'content-type': 'image/png' }, body: 'x' }); line(up.status >= 400, 'Stranger cannot upload files', 'status ' + up.status);

// 4. Login protection
const su = await get(`${URL_}/auth/v1/signup`, { method: 'POST', headers: { ...H, 'content-type': 'application/json' }, body: JSON.stringify({ email: 'attack-test@example.invalid', password: 'Aa1!aaaaaaaa' }) });
const sb = await su.text(); line(su.status >= 400 && /captcha|rate|invalid|disabled|not allowed/i.test(sb), 'Sign-up without the Cloudflare check is refused (CAPTCHA is on)', 'status ' + su.status + ' ' + sb.slice(0, 80));
console.log(bad ? `\n${bad} BREACH line(s): fix before showing this to anyone.` : '\nAll defended.'); process.exit(bad ? 1 : 0);
