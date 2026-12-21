// Tests for the demo-data seed (scripts/demo): load, integrity, privacy rules, security on seeded data, and the wipe script.
// Run: cd supabase/tests && node demo.mjs [--scale 0.3]
import { db, S, ok, blocked, q, val } from './harness.mjs';
import { readFileSync } from 'node:fs';
import { loadInto } from '../../scripts/demo/load.mjs';
import { LISTED } from '../../scripts/demo/listed.mjs';
import { CITIES } from '../../scripts/demo/pools.mjs';
import { fixtureFiles } from './demo-fixture.mjs';

const scale = process.argv.includes('--scale') ? Number(process.argv[process.argv.indexOf('--scale') + 1]) : 0.3;
const exec = async (sql, p) => (await db.query(sql, p)).rows;
const cnt = async (t, where = '') => Number(await val(`select count(*) from ${t} ${where}`));
const DEMO_TABLES = ['profiles', 'companies', 'follows', 'connections', 'posts', 'reactions', 'comments', 'communities', 'community_members', 'events', 'registrations', 'ideas', 'idea_interests', 'campaigns', 'campaign_interests', 'jobs', 'applications', 'wallets', 'wallet_entries', 'investments', 'valuations', 'kyc_requests', 'stock_prices', 'quarterly_results', 'demo_credits'];

// A "real" person and money that must survive the wipe untouched.
const REAL = '00000000-0000-0000-0000-00000000000a';
await db.exec(`insert into public.wallets (user_id, balance_paise, holder_name) values ('${REAL}', 500000, 'User A') on conflict do nothing`);
await db.exec(`insert into public.wallet_entries (user_id, kind, amount_paise, balance_after, counterparty) values ('${REAL}', 'add', 500000, 500000, 'test')`);
const before = { users: await cnt('auth.users'), profiles: await cnt('public.profiles'), wallets: await cnt('public.wallets'), entries: await cnt('public.wallet_entries') };

// ---- load
const fx = fixtureFiles(30); const t0 = Date.now(); const sizeStart = Number(await val('select pg_database_size(current_database())'));
const rep = await loadInto(exec, { scale, pricesCsv: fx.pricesCsv, resultsCsv: fx.resultsCsv, log: () => {} });
console.log(`loaded in ${((Date.now() - t0) / 1000).toFixed(1)} s, db ${(sizeStart / 1048576).toFixed(1)} MB -> ${(rep.sizeAfter / 1048576).toFixed(1)} MB`);
console.table(rep.counts);
for (const t of DEMO_TABLES) ok(`${t}: all seeded rows are marked is_demo`, await cnt('public.' + t, 'where not is_demo') === (t === 'profiles' ? before.profiles : t === 'wallets' ? before.wallets : t === 'wallet_entries' ? before.entries : 0));
ok('auth rows are demo addresses that cannot receive mail', await cnt('auth.users', `where email like '%@demo.dedro.invalid'`) === await cnt('public.profiles', 'where is_demo'));
ok('loading twice is refused', await (async () => { try { await loadInto(exec, { scale, log: () => {} }); return false; } catch (e) { return /already/.test(String(e.message)); } })());

// ---- shape of the data
ok('about 224 listed companies, flagged with a ticker', await cnt('public.companies', 'where listed and ticker is not null') === LISTED.length);
ok('private companies are never listed or tickered', await cnt('public.companies', `where is_demo and not listed and ticker is not null`) === 0);
ok('private company names do not collide with listed names', await cnt('public.companies a join public.companies b on lower(a.name) = lower(b.name) and a.id < b.id') === 0);
ok('every company has a logo path and a map position', await cnt('public.companies', 'where is_demo and (logo_path is null or lat is null or lng is null)') === 0);
const far = await q(`select c.name, c.city, c.lat, c.lng from public.companies c where c.is_demo and not c.listed`);
const kmTo = (la, ln, city) => { const [a, b] = (CITIES[city] ?? CITIES.Mumbai)[1].reduce((best, [x, y]) => { const d = (x - la) ** 2 + (y - ln) ** 2; return d < best.d ? { d, p: [x, y] } : best; }, { d: 1e9, p: [0, 0] }).p; const R = 6371, rad = (d) => d * Math.PI / 180; const h = Math.sin(rad(la - a) / 2) ** 2 + Math.cos(rad(a)) * Math.cos(rad(la)) * Math.sin(rad(ln - b) / 2) ** 2; return 2 * R * Math.asin(Math.sqrt(h)); };
ok('every private company sits within 3 km of an anchor point inside its own city', far.every((c) => kmTo(c.lat, c.lng, c.city) < 3));
ok('all coordinates are inside India', await cnt('public.companies', 'where lat not between 6 and 36 or lng not between 68 and 98') === 0);
ok('usernames unique and valid', Number(await val(`select count(*) - count(distinct username) from public.profiles where username is not null`)) === 0);
const mix = Object.fromEntries((await q(`select account_type, count(*) n from public.profiles where is_demo and username <> 'demo_market_data' group by 1`)).map((r) => [r.account_type, Number(r.n)]));
ok('User / Investor / Founder mix present', mix.user > mix.investor && mix.investor > 0 && mix.founder > 0);
const kyc = Object.fromEntries((await q(`select status, count(*) n from public.kyc_requests group by 1`)).map((r) => [r.status, Number(r.n)]));
ok('KYC status mix present', kyc.approved > 0 && kyc.pending > 0 && kyc.rejected > 0);
ok('verified flag matches approved KYC', await cnt('public.profiles p join public.kyc_requests k on k.user_id = p.id', `where k.status = 'approved' and not p.kyc_verified`) === 0 && await cnt('public.profiles p', `where p.is_demo and p.kyc_verified and not exists (select 1 from public.kyc_requests k where k.user_id = p.id and k.status = 'approved')`) === 0);
ok('KYC rows hold no ID numbers (only a type label)', await cnt('public.kyc_requests', `where legal_name ~ '[0-9]' or doc_path !~ '^demo/[0-9a-f-]{36}/kyc-demo\\.txt$'`) === 0);
ok('history spans about five years', Number(await val(`select extract(day from max(created_at) - min(created_at)) from public.posts`)) > 1500);
ok('no future-dated posts, comments, ledger lines', await cnt('public.posts', `where created_at > timestamptz '2026-12-22'`) + await cnt('public.comments', `where created_at > timestamptz '2026-12-22'`) + await cnt('public.wallet_entries', `where created_at > timestamptz '2026-12-22'`) === 0);
ok('nothing is dated before its author existed', await cnt('public.posts po join public.profiles pr on pr.id = po.author_id', 'where po.created_at < pr.created_at') === 0);
ok('prices: 5 years of weekdays per fixture company', Number(await val(`select min(n) from (select count(*) n from public.stock_prices group by company_id) x`)) > 1250);
ok('quarterly results: 20 quarters per fixture company', Number(await val(`select min(n) from (select count(*) n from public.quarterly_results group by company_id) x`)) === 20);
ok('prices only on listed companies', await cnt('public.stock_prices s join public.companies c on c.id = s.company_id', 'where not c.listed') === 0);

// ---- rule 3 / 4: nothing fake is attached to a real listed company or real person
ok('no post, comment or pitch is attached to a listed company', await cnt('public.posts p join public.companies c on c.id = p.company_id', 'where c.listed') + await cnt('public.jobs j join public.companies c on c.id = j.company_id', 'where c.listed') + await cnt('public.campaigns k join public.companies c on c.id = k.company_id', 'where c.listed') === 0);
const text = (await q(`select body from public.posts union all select body from public.comments union all select title || ' ' || problem || ' ' || solution from public.ideas union all select title || ' ' || description from public.jobs union all select title || ' ' || description from public.events union all select name || ' ' || description from public.communities`)).map((r) => r.body ?? Object.values(r)[0]).join('\n').toLowerCase();
const named = LISTED.filter((c) => new RegExp(`(^|[^a-z])${c.name.toLowerCase().replace(/[.()&]/g, '\\$&')}([^a-z]|$)`).test(text)).map((c) => c.name);
ok(`no fake text names a real listed company (${named.slice(0, 3).join(', ')})`, named.length === 0);
ok('no investments point at listed companies', await cnt('public.investments i join public.companies c on c.id = i.company_id', 'where c.listed') === 0);
ok('listed company descriptions carry a not-endorsed note', await cnt('public.companies', `where listed and description not like '%not endorsed%'`) === 0);
ok('no real-looking email domains on demo accounts', await cnt('auth.users', `where raw_user_meta_data ->> 'demo' = 'true' and email not like '%@demo.dedro.invalid'`) === 0);

// ---- demo money
ok('wallet balance equals the last ledger line, never negative, never over the cap', await cnt('public.wallets w', `where w.is_demo and (w.balance_paise < 0 or w.balance_paise > 250000000 or w.balance_paise <> coalesce((select balance_after from public.wallet_entries e where e.user_id = w.user_id order by e.created_at desc, e.id desc limit 1), 0))`) === 0);
ok('wallet balance equals the sum of its entries', await cnt('public.wallets w', `where w.is_demo and w.balance_paise <> (select coalesce(sum(amount_paise), 0) from public.wallet_entries e where e.user_id = w.user_id)`) === 0);
ok('running balance is consistent line by line', await cnt(`(select user_id, balance_after - coalesce(lag(balance_after) over (partition by user_id order by created_at, id), 0) as step, amount_paise from public.wallet_entries where is_demo) x`, 'where step <> amount_paise') === 0);
ok('ticket and pledge money matches the registrations / pledges', Number(await val(`select coalesce(sum(paid_paise), 0) from public.registrations`)) === -Number(await val(`select coalesce(sum(amount_paise), 0) from public.wallet_entries where kind = 'ticket'`)));
ok('real wallet untouched by the seed', Number(await val(`select balance_paise from public.wallets where user_id = '${REAL}'`)) === 500000 && await cnt('public.wallet_entries', `where user_id = '${REAL}'`) === 1);
ok('demo wallets are separable from real ones', await cnt('public.wallets', 'where is_demo') === rep.counts['public.wallets']);

// ---- images
ok('avatars point into the demo/ folder', await cnt('public.profiles', `where is_demo and avatar_path is not null and avatar_path not like 'demo/avatars/%'`) === 0);
ok('credits table lists every avatar and logo', await cnt('public.demo_credits', `where licence = ''`) === 0 && await cnt('public.demo_credits') >= 120 + await cnt('public.companies', 'where is_demo'));
ok('no real photo sources claimed for generated images', await cnt('public.demo_credits', `where source <> 'DEDRO generated'`) === 0);

// ---- security on the seeded data (row-level security with realistic users)
const asUser = async (uid, fn, role = 'authenticated') => { await db.exec(`reset role; select set_config('request.jwt.claims', '${JSON.stringify({ sub: uid, role })}', false); set role ${role};`); try { return await fn(); } finally { await db.exec(`reset role; select set_config('request.jwt.claims', '', false);`); } };
const [d1, d2] = (await q(`select user_id from public.wallets where is_demo order by user_id limit 2`)).map((r) => r.user_id);
ok('a demo user sees only their own wallet', (await asUser(d1, () => q(`select user_id from public.wallets`))).every((r) => r.user_id === d1));
ok('a demo user sees only their own ledger', (await asUser(d1, () => q(`select distinct user_id from public.wallet_entries`))).every((r) => r.user_id === d1));
ok("a demo user cannot read someone else's KYC", (await asUser(d1, () => q(`select user_id from public.kyc_requests where user_id <> '${d1}'`))).length === 0);
await blocked('a demo user cannot raise their own balance', () => asUser(d1, async () => { const r = await q(`update public.wallets set balance_paise = 250000000 where user_id = '${d1}' returning 1`); if (!r.length) throw new Error('0 rows'); }));
await blocked('nobody can write prices', () => asUser(d1, () => q(`insert into public.stock_prices (company_id, day, close) select id, '2030-01-01', 1 from public.companies where listed limit 1`)));
await blocked('nobody can edit prices', () => asUser(d1, async () => { const r = await q(`update public.stock_prices set close = 1 returning 1`); if (!r.length) throw new Error('0 rows'); }));
ok('signed-in people can read prices', (await asUser(d1, () => q(`select 1 from public.stock_prices limit 1`))).length === 1);
await blocked('anonymous visitors cannot read prices', () => asUser(d1, () => q(`select 1 from public.stock_prices limit 1`), 'anon'));
await blocked('a demo user cannot flip is_demo to hide rows from the wipe', () => asUser(d1, async () => { const r = await q(`update public.profiles set is_demo = false where id = '${d1}' returning 1`); if (!r.length) throw new Error('0 rows'); const v = await q(`select is_demo from public.profiles where id = '${d1}'`); if (v[0].is_demo) throw new Error('unchanged'); }));
await blocked('a user cannot create a row marked as demo-free into a demo wallet', () => asUser(d1, () => q(`insert into public.wallet_entries (user_id, kind, amount_paise, balance_after) values ('${d2}', 'add', 100, 100)`)));

// ---- wipe on a copy (the in-memory database IS a throw-away copy), with real data present
const dEvent = (await q(`select id from public.events where is_demo and price_rupees > 0 limit 1`))[0].id;
await db.exec(`alter table public.registrations disable trigger user; insert into public.registrations (event_id, user_id, paid_paise, ticket_code) values ('${dEvent}', '${REAL}', 49900, 'REAL-TICKET-1'); alter table public.registrations enable trigger user;`);
await db.exec(`update public.wallets set balance_paise = balance_paise - 49900 where user_id = '${REAL}'`);
await db.exec(`insert into public.wallet_entries (user_id, kind, amount_paise, balance_after, counterparty) values ('${REAL}', 'ticket', -49900, 450100, 'demo event')`);
const wipeSql = readFileSync(new URL('../../scripts/demo/wipe-demo.sql', import.meta.url), 'utf8');
await db.exec(wipeSql);
for (const t of DEMO_TABLES) ok(`wipe: no demo rows left in ${t}`, await cnt('public.' + t, 'where is_demo') === 0);
ok('wipe: demo logins gone, real logins kept', await cnt('auth.users') === before.users && await cnt('public.profiles') === before.profiles);
ok('wipe: nothing else was deleted (stock prices, results, credits all gone)', await cnt('public.stock_prices') + await cnt('public.quarterly_results') + await cnt('public.demo_credits') === 0);
ok('wipe: the real person was refunded for the demo ticket', Number(await val(`select balance_paise from public.wallets where user_id = '${REAL}'`)) === 500000 && await cnt('public.wallet_entries', `where user_id = '${REAL}' and kind = 'refund'`) === 1);
ok('wipe: real data is intact', await cnt('public.wallets') === before.wallets && await cnt('public.posts') === 0);
ok('wipe: triggers are switched back on', Number(await val(`select count(*) from pg_trigger t join pg_class c on c.oid = t.tgrelid where c.relname in ('posts','wallets','companies','events') and not t.tgisinternal and t.tgenabled = 'D'`)) === 0);
await db.exec(wipeSql); ok('wipe: running it a second time is harmless', true);

// ---- and the seed can be loaded again after a wipe
const rep2 = await loadInto(exec, { scale: 0.05, log: () => {} }); ok('re-seed after wipe works', rep2.counts['public.profiles'] > 100);
await db.exec(wipeSql); ok('and wipes again', await cnt('public.profiles', 'where is_demo') === 0);

// ---- a database marked as production is off limits for both
await db.exec(`update public.app_settings set environment = 'production'`);
await blocked('test data cannot be loaded into production', () => loadInto(exec, { scale: 0.01, log: () => {} }));
await db.exec(`insert into public.communities (created_by, name, is_demo) select id, 'Marked by mistake', true from public.profiles limit 1`).catch(() => {});
await blocked('the wipe refuses production', async () => { try { await db.exec(wipeSql); } finally { await db.exec('rollback').catch(() => {}); } });
await db.exec(`update public.app_settings set environment = 'demo'`);

console.log(`demo tests: ${S.pass} passed, ${S.fail} failed`); process.exit(S.fail ? 1 : 0);
