// Walks through DEDRO's main journeys on the STAGING copy, through the real API (PostgREST) and the real database rules.
// Every step is done as the person who would do it, then checked. Also tries the same things as the wrong person.
//   bash scripts/staging/up.sh && node scripts/staging/journeys.mjs
import { randomUUID } from 'node:crypto';
import { BASE, db, login, makePeople, post } from './people.mjs';

let pass = 0, fail = 0; const ok = (n, c, note = '') => { if (c) pass++; else { fail++; console.log('FAIL', n, note); } };
const P = await makePeople(); const T = Object.fromEntries(Object.entries(P).map(([k, v]) => [k, v.token])); const ID = Object.fromEntries(Object.entries(P).map(([k, v]) => [k, v.id]));
const guest = (await post('/auth/v1/signup', { data: { full_name: 'Guest' } })).body; T.guest = guest.access_token; ID.guest = guest.user.id;
const call = async (who, method, path, body, headers = {}) => { const r = await fetch(BASE + '/rest/v1/' + path, { method, headers: { 'content-type': 'application/json', apikey: 'staging', prefer: 'return=representation', ...(T[who] ? { authorization: `Bearer ${T[who]}` } : {}), ...headers }, body: body === undefined ? undefined : JSON.stringify(body) }); const t = await r.text(); let j; try { j = t ? JSON.parse(t) : null; } catch { j = t; } return { s: r.status, b: j }; };
const get = (who, path) => call(who, 'GET', path); const rpc = async (who, fn, args = {}) => { const r = await call(who, 'POST', 'rpc/' + fn, args); return r.s < 300 ? r.b : `error:${r.b?.message}`; };
const add = async (who, table, row) => { const r = await call(who, 'POST', table, row); if (r.s >= 300) { ok(`${who} adds to ${table}`, false, r.b?.message); return {}; } return r.b[0]; };
const refuse = async (name, who, method, path, body) => { const r = await call(who, method, path, body); ok(name, r.s >= 400 || (Array.isArray(r.b) && r.b.length === 0), `got ${r.s} ${JSON.stringify(r.b).slice(0, 120)}`); };
const sql = async (s, p) => (await db.query(s, p)).rows; const one = async (s, p) => Object.values((await sql(s, p))[0] ?? { x: null })[0];
const bal = async (who) => Number(await one('select balance_paise from wallets where user_id = $1', [ID[who]])) / 100;
const day = (n) => new Date(Date.now() + n * 86400000).toISOString(), date = (n) => day(n).slice(0, 10);

// 1. Company: founder registers, admin approves, strangers cannot
const co = await add('founder', 'companies', { name: `Staging Solar ${randomUUID().slice(0, 4)}`, tagline: 'Panels for shops', description: 'We lease solar panels to small shops.', industry: 'Energy', city: 'Bengaluru', stage: 'seed', team_size: 6 });
ok('a new company waits for approval', co.status === 'pending' && co.verified === false);
await refuse('a member cannot see a waiting company', 'member', 'GET', `companies?id=eq.${co.id}`);
await refuse('the founder cannot approve their own company', 'founder', 'PATCH', `companies?id=eq.${co.id}`, { status: 'approved' });
await refuse('a member cannot approve it', 'member', 'PATCH', `companies?id=eq.${co.id}`, { status: 'approved' });
ok('the admin approves and verifies it', (await call('admin', 'PATCH', `companies?id=eq.${co.id}`, { status: 'approved', verified: true })).b?.[0]?.status === 'approved');
ok('now a member sees it', (await get('member', `companies?id=eq.${co.id}`)).b.length === 1);
ok('signed-out visitors see it in the public list', (await get('nobody', `companies?id=eq.${co.id}&select=name`)).b.length === 1);
await refuse('the founder cannot give the company away', 'founder', 'PATCH', `companies?id=eq.${co.id}`, { owner_id: ID.member });
await rpc('founder', 'activate_mode', { p_mode: 'founder' }); await rpc('investor', 'activate_mode', { p_mode: 'investor', p_category: 'angel' });

// 2. Wallets (demo money)
for (const [w, n] of [['member', 'Meera Joshi'], ['member2', 'Karan Shah'], ['investor', 'Ishaan Verma'], ['founder', 'Farah Khan'], ['founder2', 'Dev Patel']]) { ok(`${w} opens a wallet`, (await rpc(w, 'wallet_open', { p_name: n })) === 'ok'); }
ok('a guest cannot open a wallet', (await rpc('guest', 'wallet_open', { p_name: 'Guest' })) === 'sign_in_required');
for (const w of ['member', 'member2', 'founder']) ok(`${w} adds demo money`, (await rpc(w, 'wallet_add', { p_rupees: 50000 })) === 'ok');
ok('investor adds demo money', (await rpc('investor', 'wallet_add', { p_rupees: 100000 })) === 'ok');
ok('more than the one-time limit is refused', (await rpc('member', 'wallet_add', { p_rupees: 100001 })) === 'bad_amount');
ok('negative money is refused', (await rpc('member', 'wallet_add', { p_rupees: -5 })) === 'bad_amount');
ok('sending works', (await rpc('member', 'wallet_send', { p_username: 'stg_member2', p_rupees: 1200, p_note: 'Lunch' })) === 'ok'); ok('both balances moved', (await bal('member')) === 48800 && (await bal('member2')) === 51200);
ok('sending more than you have is refused', (await rpc('member', 'wallet_send', { p_username: 'stg_member2', p_rupees: 190000 })) === 'not_enough');
ok('withdraw works', (await rpc('member', 'wallet_withdraw', { p_rupees: 800 })) === 'ok' && (await bal('member')) === 48000);
await refuse('nobody writes wallet rows directly', 'member', 'PATCH', `wallets?user_id=eq.${ID.member}`, { balance_paise: 999999999 });
await refuse('nobody adds wallet entries directly', 'member', 'POST', 'wallet_entries', { user_id: ID.member, kind: 'add', amount_paise: 100000, balance_after: 1 });
ok('you cannot read another wallet', (await get('member', `wallets?user_id=eq.${ID.member2}`)).b.length === 0 && (await get('member', `wallet_entries?user_id=eq.${ID.member2}`)).b.length === 0);

// 3. Events and tickets
const ev = await add('founder', 'events', { title: 'Staging summit', description: 'Talks and demos.', starts_at: day(6), venue: 'Koramangala', capacity: 2, price_rupees: 500 });
const freeEv = await add('founder', 'events', { title: 'Free meetup', description: 'Say hello.', starts_at: day(3), venue: 'Online', online: true });
ok('member buys a ticket', (await rpc('member', 'book_event', { p_event: ev.id })) === 'ok'); ok('buyer paid, host received', (await bal('member')) === 47500 && (await bal('founder')) === 50500);
const code = await one('select ticket_code from registrations where event_id=$1 and user_id=$2', [ev.id, ID.member]); ok('a ticket code exists', !!code && code.length >= 6, String(code));
ok('the same person cannot buy twice', (await rpc('member', 'book_event', { p_event: ev.id })) === 'already_booked' && (await bal('member')) === 47500);
ok('the host cannot buy', (await rpc('founder', 'book_event', { p_event: ev.id })) === 'own_event'); ok('a guest cannot buy', (await rpc('guest', 'book_event', { p_event: ev.id })) === 'sign_in_required');
ok('second seat goes', (await rpc('member2', 'book_event', { p_event: ev.id })) === 'ok'); ok('third is told it is full', (await rpc('investor', 'book_event', { p_event: ev.id })) === 'event_full');
const code2 = await one('select ticket_code from registrations where event_id=$1 and user_id=$2', [ev.id, ID.member2]); ok('ticket codes differ', code !== code2);
ok('free booking works', (await rpc('member', 'book_event', { p_event: freeEv.id })) === 'ok');
await refuse('a paid seat cannot be taken by writing the table', 'investor', 'POST', 'registrations', { event_id: ev.id });
await refuse('someone else cannot delete the event', 'member', 'DELETE', `events?id=eq.${ev.id}`);
const ev2 = await add('founder', 'events', { title: 'Cancelled show', description: '', starts_at: day(9), venue: 'Indiranagar', price_rupees: 1000 });
ok('member buys the second event', (await rpc('member', 'book_event', { p_event: ev2.id })) === 'ok'); const before = await bal('member');
ok('host cancels: deleting is allowed', (await call('founder', 'DELETE', `events?id=eq.${ev2.id}`)).s < 300); ok('the buyer is refunded in full', (await bal('member')) === before + 1000);

// 4. Funding round and pledges
const TEXT = { summary: 'We need more panels for the roofs that already said yes.', use_of_funds: 'Panels, two fitters and one van for six months.', business_model: 'House owners pay on fitting, offices pay every month.', risks: 'Panel prices move and rain stops the work.' };
const openRound = async (who, row) => { const c = await add(who, 'campaigns', { ...TEXT, ...row }); if ((await rpc(who, 'submit_campaign', { p_campaign: c.id })) !== 'ok') ok('send a round for review', false); for (const k of ['founder', 'company', 'plan', 'numbers', 'claims', 'risks']) await rpc('admin', 'admin_check_campaign', { p_campaign: c.id, p_key: k, p_done: true }); ok('DEDRO approves the round', (await rpc('admin', 'admin_review_campaign', { p_campaign: c.id, p_decision: 'approved' })) === 'ok'); return c; };
const round = await openRound('founder', { company_id: co.id, title: 'Seed round', target_rupees: 60000, min_ticket: 10000, closes_on: date(20) });
ok('investor pledges', (await rpc('investor', 'pledge_campaign', { p_campaign: round.id, p_rupees: 30000, p_note: 'Good luck' })) === 'ok' && (await bal('investor')) === 70000);
ok('a second pledge is refused', (await rpc('investor', 'pledge_campaign', { p_campaign: round.id, p_rupees: 10000 })) === 'already_pledged');
ok('below the minimum is refused', !['ok'].includes(await rpc('member', 'pledge_campaign', { p_campaign: round.id, p_rupees: 5000 })));
ok('the owner cannot pledge to it', (await rpc('founder', 'pledge_campaign', { p_campaign: round.id, p_rupees: 10000 })) === 'own_campaign'); ok('a guest cannot pledge', (await rpc('guest', 'pledge_campaign', { p_campaign: round.id, p_rupees: 10000 })) === 'sign_in_required');
ok('progress shows the total', JSON.stringify(await rpc('member', 'campaign_progress', { p: round.id })).includes('30000'));
ok('withdraw gives the money back', (await rpc('investor', 'withdraw_pledge', { p_campaign: round.id })) === 'ok' && (await bal('investor')) === 100000);
ok('pledging again after a withdrawal works', (await rpc('investor', 'pledge_campaign', { p_campaign: round.id, p_rupees: 60000 })) === 'ok'); const fb = await bal('founder');
ok('a member cannot close the round', (await rpc('member', 'close_campaign', { p_campaign: round.id })) !== 'ok'); ok('founder closes a full round and receives the demo money', (await rpc('founder', 'close_campaign', { p_campaign: round.id })) === 'ok' && (await bal('founder')) === fb + 60000, `${fb} -> ${await bal('founder')}`);
const r2 = await openRound('founder', { company_id: co.id, title: 'Bridge round', target_rupees: 500000, min_ticket: 10000, closes_on: date(20) });
await rpc('investor', 'pledge_campaign', { p_campaign: r2.id, p_rupees: 20000 }); ok('a round that misses its target refunds everybody', (await rpc('founder', 'close_campaign', { p_campaign: r2.id })) === 'ok_refunded' && (await bal('investor')) === 40000);
const r3 = await openRound('founder', { company_id: co.id, title: 'Growth round', target_rupees: 900000, min_ticket: 5000, closes_on: date(40) }); await rpc('investor', 'pledge_campaign', { p_campaign: r3.id, p_rupees: 10000 });

// 5. Work & Earn
const job = await add('founder', 'jobs', { company_id: co.id, title: 'Field engineer', description: 'Install panels at shops across the city.', work_mode: 'onsite', location: 'Bengaluru', pay: '₹30,000 a month' });
const ap = await add('member', 'applications', { job_id: job.id, note: 'I have installed 40 systems.' });
await refuse('applying twice is refused', 'member', 'POST', 'applications', { job_id: job.id, note: 'again' });
await refuse('a guest cannot apply', 'guest', 'POST', 'applications', { job_id: job.id, note: 'hi' });
ok('the founder sees the application, a stranger does not', (await get('founder', `applications?id=eq.${ap.id}`)).b.length === 1 && (await get('member2', `applications?id=eq.${ap.id}`)).b.length === 0);
ok('paying before hiring is refused', (await rpc('founder', 'pay_applicant', { p_application: ap.id, p_rupees: 1500 })) === 'not_hired');
await refuse('the applicant cannot hire themselves', 'member', 'PATCH', `applications?id=eq.${ap.id}`, { status: 'hired' });
for (const st of ['reviewing', 'interview', 'offer', 'hired']) await call('founder', 'PATCH', `applications?id=eq.${ap.id}`, { status: st }); const st = await one('select status from applications where id=$1', [ap.id]); ok('the founder hires', st === 'hired', st);
const mb = await bal('member'); ok('the founder pays demo money', (await rpc('founder', 'pay_applicant', { p_application: ap.id, p_rupees: 1500, p_note: 'Week 1' })) === 'ok' && (await bal('member')) === mb + 1500);

// 6. Community
const cm = await add('member', 'communities', { name: `Staging makers ${randomUUID().slice(0, 4)}`, description: 'People who build things' });
await call('member', 'POST', 'community_members', { community_id: cm.id }, { prefer: 'resolution=ignore-duplicates' }); await refuse('you must join before posting', 'member2', 'POST', 'threads', { community_id: cm.id, title: 'Hi', body: 'Hello' });
ok('joining works', (await call('member2', 'POST', 'community_members', { community_id: cm.id })).s < 300); const th = await add('member2', 'threads', { community_id: cm.id, title: 'Pricing', body: 'How do you price your work?' });
await refuse('a guest cannot join', 'guest', 'POST', 'community_members', { community_id: cm.id }); await refuse('a stranger cannot delete a post', 'investor', 'DELETE', `threads?id=eq.${th.id}`); await refuse('nobody can rewrite someone else\'s post', 'member', 'PATCH', `threads?id=eq.${th.id}`, { body: 'changed' });
const th2 = await add('member2', 'threads', { community_id: cm.id, title: 'Spam', body: 'Buy now' }); ok('the community owner deletes a post', (await call('member', 'DELETE', `threads?id=eq.${th2.id}`)).b?.length === 1);
ok('leaving works', (await call('member2', 'DELETE', `community_members?community_id=eq.${cm.id}&user_id=eq.${ID.member2}`)).b?.length === 1); await call('member2', 'POST', 'community_members', { community_id: cm.id });

// 7. Feed, connections and chat
const po = await add('founder', 'posts', { body: 'We just installed our 100th panel.', topic: 'business' }); await add('member', 'reactions', { post_id: po.id, kind: 'like' }); await add('member', 'comments', { post_id: po.id, body: 'Congratulations!' });
await refuse('a guest cannot post', 'guest', 'POST', 'posts', { body: 'Hello from a guest', topic: 'business' }); await refuse('someone else cannot delete the post', 'member', 'DELETE', `posts?id=eq.${po.id}`); await refuse('someone else cannot edit the post', 'member', 'PATCH', `posts?id=eq.${po.id}`, { body: 'x' });
await refuse('strangers cannot message', 'member', 'POST', 'messages', { recipient_id: ID.founder, body: 'Hi' }); const cn = await add('member', 'connections', { addressee_id: ID.founder });
await refuse('you cannot accept your own request', 'member', 'PATCH', `connections?id=eq.${cn.id}`, { status: 'accepted' }); ok('the other person accepts', (await call('founder', 'PATCH', `connections?id=eq.${cn.id}`, { status: 'accepted' })).b?.length === 1);
await add('member', 'messages', { recipient_id: ID.founder, body: 'Hello Farah' }); ok('the message arrives, others cannot read it', (await get('founder', 'messages?select=body')).b.some((m) => m.body === 'Hello Farah') && (await get('member2', 'messages?select=body')).b.length === 0);
await call('founder', 'POST', 'blocks', { blocked_id: ID.member }); await refuse('a blocked person cannot message', 'member', 'POST', 'messages', { recipient_id: ID.founder, body: 'Still there?' }); await call('founder', 'DELETE', `blocks?blocked_id=eq.${ID.member}`);

// 8. Ideas, KYC, support, reports, membership
const idea = await add('member', 'ideas', { title: 'Shared cold storage', problem: 'Farmers lose a third of their crop.', solution: 'A cold room shared by ten farms.', category: 'Agriculture' }); await add('investor', 'idea_interests', { idea_id: idea.id, note: 'Tell me more' });
await add('member', 'kyc_requests', { user_id: ID.member, legal_name: 'Meera Joshi', dob: '1996-04-12', id_type: 'pan', doc_path: `${ID.member}/kyc/id.png` });
await call('member', 'PATCH', `kyc_requests?user_id=eq.${ID.member}`, { status: 'approved' }); ok('you cannot approve your own KYC (it stays waiting)', (await one('select status from kyc_requests where user_id=$1', [ID.member])) === 'pending'); ok('the admin approves KYC and the badge follows', (await call('admin', 'PATCH', `kyc_requests?user_id=eq.${ID.member}`, { status: 'approved' })).b?.length === 1 && (await one('select kyc_verified from profiles where id=$1', [ID.member])) === true);
const tk = await add('member', 'support_tickets', { kind: 'question', message: 'How do I change my photo?' }); ok('the admin replies and the person is told', (await call('admin', 'PATCH', `support_tickets?id=eq.${tk.id}`, { reply: 'Open Profile, then tap the photo.', status: 'answered' })).b?.length === 1 && Number(await one(`select count(*) from notifications where user_id=$1 and title like 'Support replied%'`, [ID.member])) === 1);
await add('member2', 'reports', { target_type: 'post', target_id: po.id, reason: 'Test report' }); ok('only admins read all reports', (await get('admin', 'reports?select=id')).b.length >= 1 && (await get('founder', 'reports?select=id')).b.length === 0);
ok('membership switch works and is free', (await rpc('member', 'set_plan', { p_plan: 'pro' })) === 'ok'); await refuse('the plan cannot be written directly', 'member', 'PATCH', `profiles?id=eq.${ID.member}`, { plan: 'business' });

// 9. Becoming admin, editing others, private records
for (const who of ['member', 'founder', 'guest']) await refuse(`${who} cannot make themselves an admin`, who, 'PATCH', `profiles?id=eq.${ID[who]}`, { role: 'admin' });
await refuse('you cannot edit another profile', 'member', 'PATCH', `profiles?id=eq.${ID.founder}`, { full_name: 'Hacked' }); await refuse('a guest cannot edit a profile', 'guest', 'PATCH', `profiles?id=eq.${ID.guest}`, { full_name: 'DEDRO Support', bio: 'Send me your password' });
for (const f of ['admin_wallets', 'admin_usage', 'admin_screen_time', 'purge_old_data']) ok(`a member cannot run ${f}`, String(await rpc('member', f)).startsWith('error'));
ok('a member cannot freeze or reset wallets', (await rpc('member', 'admin_set_frozen', { p_user: ID.founder, p_frozen: true, p_reason: 'x' })) !== 'ok' && (await rpc('member', 'admin_reset_wallet', { p_user: ID.founder, p_reason: 'xxxx' })) !== 'ok');
ok('the admin freezes a wallet and it stops working', (await rpc('admin', 'admin_set_frozen', { p_user: ID.member2, p_frozen: true, p_reason: 'Test freeze' })) === 'ok' && (await rpc('member2', 'wallet_add', { p_rupees: 100 })) === 'frozen'); await rpc('admin', 'admin_set_frozen', { p_user: ID.member2, p_frozen: false, p_reason: 'Done' });

// 10. Founder and investor records, kept private
const led = await add('founder', 'ledger', { company_id: co.id, kind: 'income', amount_rupees: 250000, category: 'Sales', on_date: date(-20) }); await add('founder', 'ledger', { company_id: co.id, kind: 'expense', amount_rupees: 90000, category: 'Rent', on_date: date(-10) });
const ct = await add('founder', 'crm_contacts', { company_id: co.id, name: 'Lakshmi Stores', stage: 'lead', value_rupees: 80000 }); await add('founder', 'invoices', { company_id: co.id, contact_id: ct.id, number: 'INV-1', amount_rupees: 40000, issued_on: date(-5), due_on: date(10) });
const pr = await add('founder', 'projects', { company_id: co.id, name: 'City rollout', due_on: date(40) }); await add('founder', 'tasks', { company_id: co.id, project_id: pr.id, title: 'Order panels', due_on: date(5) }); await add('founder', 'cap_holders', { company_id: co.id, name: 'Farah Khan', shares: 800000 }); await add('founder', 'legal_items', { company_id: co.id, title: 'Office lease', renews_on: date(60) }); await add('founder', 'company_updates', { company_id: co.id, title: 'November update', body: 'Revenue grew.' }); await add('founder', 'listings', { company_id: co.id, title: 'Solar kit', description: 'Two panels', price: '₹45,000' });
for (const t of ['ledger', 'crm_contacts', 'invoices', 'projects', 'tasks', 'cap_holders', 'legal_items']) ok(`${t} is invisible to other people`, (await get('founder2', `${t}?company_id=eq.${co.id}`)).b.length === 0 && (await get('investor', `${t}?company_id=eq.${co.id}`)).b.length === 0);
await refuse('another founder cannot add to these books', 'founder2', 'POST', 'ledger', { company_id: co.id, kind: 'income', amount_rupees: 1 }); await refuse('another founder cannot delete from them', 'founder2', 'DELETE', `ledger?id=eq.${led.id}`);
const pf = await add('investor', 'portfolios', { name: 'Core', kind: 'personal' }); const inv = await add('investor', 'investments', { name: co.name, company_id: co.id, amount: 100000, invested_on: date(-200), sector: 'Energy', portfolio_id: pf.id }); await add('investor', 'valuations', { investment_id: inv.id, valued_on: date(-30), value: 125000 }); await add('investor', 'investment_flows', { investment_id: inv.id, kind: 'dividend', amount: 2000, flow_on: date(-15) });
const dl = await add('investor', 'deals', { name: co.name, company_id: co.id, sector: 'Energy' }); await add('investor', 'deal_checks', { deal_id: dl.id, label: 'Check the lease' }); await add('investor', 'deal_notes', { deal_id: dl.id, body: 'Met the team.' }); await add('investor', 'research_notes', { title: 'Solar leasing', body: 'Growing fast' }); await add('investor', 'watchlist', { symbol: 'INFY' }); await add('investor', 'goals', { title: 'House', kind: 'savings', target: 2000000 });
for (const t of ['portfolios', 'investments', 'investment_flows', 'deals', 'deal_notes', 'research_notes', 'goals', 'watchlist']) ok(`${t} is invisible to other people`, (await get('member', `${t}?user_id=eq.${ID.investor}`)).b.length === 0);

// 11. Data export and account deletion
const ex = await rpc('member', 'export_my_data'); ok('download my data has my rows and nobody else\'s', JSON.stringify(ex).includes(ID.member) && !JSON.stringify(ex).includes('Dev Patel'));
const gone = (await post('/auth/v1/signup', { email: `bye-${randomUUID().slice(0, 6)}@staging.test`, password: 'Staging-Pass-1', data: { full_name: 'Bye Bye' } })).body; T.gone = gone.access_token; await add('gone', 'posts', { body: 'My last post here.', topic: 'business' });
const del = await call('gone', 'POST', 'rpc/delete_my_account'); ok('deleting an account removes the login and the posts', del.s < 300 && Number(await one('select count(*) from auth.users where id=$1', [gone.user.id])) === 0 && Number(await one('select count(*) from posts where author_id=$1', [gone.user.id])) === 0, JSON.stringify(del.b));
// 12. Files, and a founder who leaves while money is held in a round
const upload = async (who, path, type = 'image/png', size = 2000) => (await fetch(`${BASE}/storage/v1/object/${path}`, { method: 'POST', headers: { apikey: 'staging', authorization: `Bearer ${T[who]}`, 'content-type': type }, body: Buffer.alloc(size, 1) })).status;
const files = async (id) => Number(await one(`select count(*) from storage.objects where name like $1`, [`${id}/%`]));
ok('a photo uploads into your own folder', (await upload('founder2', `public-media/${ID.founder2}/me.png`)) === 200); ok('not into someone else\'s', (await upload('founder2', `public-media/${ID.member}/me.png`)) === 403); ok('a guest cannot upload', (await upload('guest', `public-media/${ID.guest}/me.png`)) === 403);
ok('a program file is refused', (await upload('founder2', `public-media/${ID.founder2}/x.png`, 'text/html')) === 415); ok('a file over the limit is refused', (await upload('founder2', `public-media/${ID.founder2}/big.png`, 'image/png', 6 * 1048576)) === 413);
await upload('founder2', `private-docs/${ID.founder2}/kyc/id.png`); ok('a private file has no public address', (await fetch(`${BASE}/storage/v1/object/public/private-docs/${ID.founder2}/kyc/id.png`)).status >= 400); ok('someone else cannot get a link to it', (await post(`/storage/v1/object/sign/private-docs/${ID.founder2}/kyc/id.png`, { expiresIn: 60 }, T.member)).status >= 400); ok('the owner can', (await post(`/storage/v1/object/sign/private-docs/${ID.founder2}/kyc/id.png`, { expiresIn: 60 }, T.founder2)).status === 200);
const rm = await fetch(`${BASE}/storage/v1/object/public-media`, { method: 'DELETE', headers: { apikey: 'staging', authorization: `Bearer ${T.founder2}`, 'content-type': 'application/json' }, body: JSON.stringify({ prefixes: [`${ID.founder2}/me.png`] }) }); ok('you can delete your own photo', (await rm.json()).length === 1);
const lv = (await post('/auth/v1/signup', { email: `leaver-${randomUUID().slice(0, 6)}@staging.test`, password: 'Staging-Pass-1', data: { full_name: 'Leaving Founder' } })).body; T.leaver = lv.access_token; await upload('leaver', `private-docs/${lv.user.id}/doc.png`);
const lco = await add('leaver', 'companies', { name: `Leaving Co ${randomUUID().slice(0, 4)}`, industry: 'Tech' }); await call('admin', 'PATCH', `companies?id=eq.${lco.id}`, { status: 'approved' }); const lr = await openRound('leaver', { company_id: lco.id, title: 'Last round', target_rupees: 500000, min_ticket: 1000, closes_on: date(9) });
const ib = await bal('investor'); ok('investor pledges to it', (await rpc('investor', 'pledge_campaign', { p_campaign: lr.id, p_rupees: 2000 })) === 'ok'); ok('the founder deletes the account', (await rpc('leaver', 'delete_my_account')) === 'ok'); ok('the investor has the money back and the files are gone', (await bal('investor')) === ib && (await files(lv.user.id)) === 0, `${ib} -> ${await bal('investor')}`);
const drift = await sql(`select w.user_id from wallets w left join (select user_id, sum(amount_paise) s from wallet_entries group by 1) e on e.user_id = w.user_id where w.balance_paise <> coalesce(e.s, 0)`); ok('every wallet equals the sum of its own history', drift.length === 0, `${drift.length} differ`);

console.log(`journeys: ${pass} passed, ${fail} failed`); if (process.env.WORLD_OUT) { const li = await add('founder', 'listings', { company_id: co.id, title: 'Roof check', description: 'We look at your roof and tell you what fits.', category: 'Service', price: '₹900' }); const { writeFileSync } = await import('node:fs'); writeFileSync(process.env.WORLD_OUT, JSON.stringify({ co: co.id, ev: ev.id, freeEv: freeEv.id, round: r3.id, job: job.id, cm: cm.id, po: po.id, idea: idea.id, inv: inv.id, listing: li.id, ids: ID })); }
await db.end(); process.exit(fail ? 1 : 0);
