// DEDRO admin and safety tests (migration 0011): roles, paused accounts, money pause, activity log, moderators, membership dates, error log, files.
// Run: cd supabase/tests && node admin.mjs
import { db, U, as, q, val, S, ok, blocked, refused, openRound } from './harness.mjs';
const one = (who, sql) => as(who, async () => { const r = await q(sql); return r.length ? Object.values(r[0])[0] : null; });
const n = async (who, sql) => Number(await one(who, sql));
const logs = async (action) => Number(await val(`select count(*) from public.admin_log where action='${action}'`));

// ---- 1. Making and removing admins ----
ok('a member cannot make anyone an admin', (await one('a', `select public.admin_set_role('${U.b}', true, 'please')`)) === 'not allowed');
ok('a member cannot make themselves an admin', (await one('a', `select public.admin_set_role('${U.a}', true, 'please')`)) === 'not allowed');
ok('a guest cannot', (await one('g', `select public.admin_set_role('${U.g}', true, 'please')`)) === 'not allowed');
ok('a reason is needed', (await one('admin', `select public.admin_set_role('${U.b}', true, ' ')`)) === 'reason_required');
ok('an admin cannot change their own role', (await one('admin', `select public.admin_set_role('${U.admin}', false, 'leaving')`)) === 'own_role');
ok('unknown person', (await one('admin', `select public.admin_set_role(gen_random_uuid(), true, 'test')`)) === 'not_found');
await db.exec(`update auth.users set is_anonymous = true where id = '${U.g}'`);
ok('a guest cannot be made an admin', (await one('admin', `select public.admin_set_role('${U.g}', true, 'test')`)) === 'cannot_be_admin');
ok('the admin makes b an admin', (await one('admin', `select public.admin_set_role('${U.b}', true, 'Helps with support')`)) === 'ok' && (await one('b', 'select public.is_admin()')) === true);
ok('twice changes nothing', (await one('admin', `select public.admin_set_role('${U.b}', true, 'again')`)) === 'no_change');
ok('it is logged and the person is told', (await logs('make_admin')) === 1 && (await n('b', `select count(*) from public.notifications where title = 'You are now a DEDRO admin'`)) === 1);
ok('an admin cannot be paused', (await one('admin', `select public.admin_set_suspended('${U.b}', true, 'test')`)) === 'is_admin');
ok('and is removed again', (await one('admin', `select public.admin_set_role('${U.b}', false, 'Done')`)) === 'ok' && (await one('b', 'select public.is_admin()')) === false && (await logs('remove_admin')) === 1);
await blocked('the role column stays locked for members', () => as('a', async () => { const r = await q(`update public.profiles set role='admin' where id='${U.a}' returning id`); if (!r.length) throw new Error('no row'); }));

// ---- 2. The people list ----
await blocked('a member cannot list people', () => as('a', () => q(`select * from public.admin_people()`)));
const list = await as('admin', () => q(`select * from public.admin_people('user', 'all')`));
ok('the admin finds people by name', list.length >= 4 && list.every((x) => /user/i.test(x.full_name + x.username)));
ok('search text is not a pattern', (await as('admin', () => q(`select * from public.admin_people('%', 'all')`))).length === 0);
ok('hostile search text is just text', (await as('admin', () => q(`select * from public.admin_people($$'; drop table profiles; --$$, 'all')`))).length === 0);
ok('filter: admins', (await as('admin', () => q(`select * from public.admin_people('', 'admins')`))).every((x) => x.role === 'admin'));

// ---- 3. Paused accounts ----
const post = await one('a', `insert into public.posts (body, topic) values ('Before the pause', 'business') returning id`);
await as('a', () => q(`select public.wallet_open('User A')`)); await as('a', () => q('select public.wallet_add(1000)'));
ok('a member cannot pause anyone', (await one('b', `select public.admin_set_suspended('${U.a}', true, 'revenge')`)) === 'not allowed');
ok('the admin pauses a', (await one('admin', `select public.admin_set_suspended('${U.a}', true, 'Spam reports')`)) === 'ok');
ok('a sees why, others cannot see it', (await one('a', 'select reason from public.account_status')) === 'Spam reports' && (await n('b', 'select count(*) from public.account_status')) === 0);
await blocked('a paused person cannot post', () => as('a', () => q(`insert into public.posts (body, topic) values ('Still here', 'business')`)));
ok('a paused person cannot delete or edit posts', await refused(() => as('a', () => q(`delete from public.posts where id='${post}' returning id`))) && await refused(() => as('a', () => q(`update public.posts set body='x' where id='${post}' returning id`))));
ok('a paused person cannot move demo money', (await one('a', 'select public.wallet_add(100)')) === 'sign_in_required' && (await one('a', `select public.wallet_send('user_b', 10)`)) === 'sign_in_required');
ok('a paused person cannot edit their profile', await refused(() => as('a', () => q(`update public.profiles set bio='x' where id='${U.a}' returning id`))));
await blocked('a paused person cannot unpause themselves', () => as('a', async () => { const r = await q(`update public.account_status set suspended_at=null returning user_id`); if (!r.length) throw new Error('no row'); }));
ok('a paused person can still read', (await n('a', 'select count(*) from public.posts')) >= 1);
ok('a paused person can write to support', !!(await one('a', `insert into public.support_tickets (kind, message) values ('question', 'Why am I paused?') returning id`)));
ok('a paused person can download their data', JSON.stringify(await one('a', 'select public.export_my_data()')).includes(U.a));
ok('paused filter', (await as('admin', () => q(`select * from public.admin_people('', 'paused')`))).length === 1);
ok('the admin ends the pause and posting works again', (await one('admin', `select public.admin_set_suspended('${U.a}', false, 'Sorted out')`)) === 'ok' && !!(await one('a', `insert into public.posts (body, topic) values ('Back again', 'business') returning id`)));
ok('both are logged', (await logs('pause_account')) === 1 && (await logs('resume_account')) === 1);

// ---- 4. Guests and profiles ----
ok('a guest cannot edit a profile (no posing as support)', await refused(() => as('g', () => q(`update public.profiles set full_name='DEDRO Support' where id='${U.g}' returning id`))));

// ---- 5. Emergency pause for demo money ----
await as('b', () => q(`select public.wallet_open('User B')`)); for (let i = 0; i < 2; i++) await as('b', () => q('select public.wallet_add(100000)'));
const co = await one('c', `insert into public.companies (name, industry) values ('Pause Test', 'Tech') returning id`); await db.exec(`update public.companies set status='approved' where id='${co}'`);
await as('c', () => q(`select public.wallet_open('User C')`));
const ev = await one('c', `insert into public.events (title, starts_at, venue, price_rupees) values ('Paid talk', now() + interval '5 days', 'Hall', 100) returning id`);
ok('b buys a ticket before the pause', (await one('b', `select public.book_event('${ev}')`)) === 'ok');
const round = await one('c', `insert into public.campaigns (company_id, title, target_rupees, min_ticket, closes_on) values ('${co}', 'Round', 100000, 1000, current_date + 10) returning id`); await openRound(round);
ok('b pledges before the pause', (await one('b', `select public.pledge_campaign('${round}', 100000)`)) === 'ok');
ok('a member cannot pause money', (await one('a', `select public.admin_set_demo_money(false, 'test')`)) === 'not allowed');
ok('a reason is needed', (await one('admin', `select public.admin_set_demo_money(false, '')`)) === 'reason_required');
ok('the admin pauses demo money', (await one('admin', `select public.admin_set_demo_money(false, 'Checking a problem')`)) === 'ok');
const before = await val(`select json_agg(balance_paise order by user_id)::text from public.wallets`);
for (const [what, sql] of [['add', 'select public.wallet_add(100)'], ['send', `select public.wallet_send('user_a', 10)`], ['withdraw', 'select public.wallet_withdraw(10)'], ['close a full round', null]]) {
  if (sql) await blocked(`paused: ${what}`, () => as('b', () => q(sql))); else await blocked('paused: closing a round', () => as('c', () => q(`select public.close_campaign('${round}')`)));
}
ok('nothing moved', before === await val(`select json_agg(balance_paise order by user_id)::text from public.wallets`));
ok('people can still get their pledge back', (await one('b', `select public.withdraw_pledge('${round}')`)) === 'ok');
await as('c', () => q(`delete from public.events where id='${ev}'`)); ok('a cancelled event still refunds', Number(await val(`select balance_paise from public.wallets where user_id='${U.b}'`)) === 20000000);
ok('everyone signed in can see that money is paused', (await one('b', 'select demo_money_on from public.app_settings')) === false);
ok('nobody edits settings directly', await refused(() => as('admin', () => q(`update public.app_settings set demo_money_on=true returning id`))));
ok('switching it on again works', (await one('admin', `select public.admin_set_demo_money(true, 'Fixed')`)) === 'ok' && (await one('b', 'select public.wallet_add(100)')) === 'ok');
ok('only one settings row can exist', await refused(async () => { await db.exec('insert into public.app_settings (id) values (false)'); return [1]; }));

// ---- 6. Activity log ----
await as('admin', () => q(`update public.companies set status='rejected' where id='${co}'`)); await as('admin', () => q(`update public.companies set status='approved', verified=true where id='${co}'`));
ok('company decisions are logged with old and new value', (await val(`select detail from public.admin_log where action='update_companies' order by id limit 1`)) === 'status: approved > rejected');
const bad = await one('b', `insert into public.posts (body, topic) values ('Buy cheap pills', 'business') returning id`); await as('admin', () => q(`delete from public.posts where id='${bad}'`));
ok('a removed post is logged', (await logs('delete_posts')) === 1); const own = await one('admin', `insert into public.posts (body, topic) values ('My own post', 'business') returning id`); await as('admin', () => q(`delete from public.posts where id='${own}'`));
ok('an admin removing their own post is not an admin action', (await logs('delete_posts')) === 1);
ok('members cannot read the log', (await n('a', 'select count(*) from public.admin_log')) === 0); await blocked('nobody writes the log by hand', () => as('admin', () => q(`insert into public.admin_log (action) values ('fake')`)));
ok('nobody edits or deletes the log', await refused(() => as('admin', () => q(`delete from public.admin_log returning id`))) && await refused(() => as('admin', () => q(`update public.admin_log set detail='x' returning id`))));

// ---- 7. Moderators ----
const cm = await one('a', `insert into public.communities (name, description) values ('Makers', 'Build') returning id`);
for (const w of ['b', 'c']) await as(w, () => q(`insert into public.community_members (community_id, role) values ('${cm}', 'moderator')`)); await as('a', () => q(`insert into public.community_members (community_id) values ('${cm}') on conflict do nothing`));
ok('joining as "moderator" makes you an ordinary member', (await val(`select count(*) from public.community_members where community_id='${cm}' and role='moderator'`)) === 0);
ok('a member cannot appoint moderators', (await one('b', `select public.set_community_moderator('${cm}', '${U.b}', true)`)) === 'not allowed');
ok('members cannot change the role column', await refused(() => as('b', () => q(`update public.community_members set role='moderator' where user_id='${U.b}' returning user_id`))));
const tc = await one('c', `insert into public.threads (community_id, title, body) values ('${cm}', 'Spam', 'Buy now') returning id`), ta = await one('a', `insert into public.threads (community_id, title, body) values ('${cm}', 'Rules', 'Be kind') returning id`);
ok('an ordinary member cannot remove others', await refused(() => as('b', () => q(`delete from public.threads where id='${tc}' returning id`))));
ok('the owner appoints b', (await one('a', `select public.set_community_moderator('${cm}', '${U.b}', true)`)) === 'ok');
ok('someone who has not joined cannot be appointed', (await one('a', `select public.set_community_moderator('${cm}', '${U.admin}', true)`)) === 'not_a_member');
ok('a moderator cannot remove the owner\'s discussion', await refused(() => as('b', () => q(`delete from public.threads where id='${ta}' returning id`))));
ok('a moderator removes a member\'s discussion, and the author is told', (await as('b', () => q(`delete from public.threads where id='${tc}' returning id`))).length === 1 && (await n('c', `select count(*) from public.notifications where title='A moderator removed your discussion'`)) === 1);
const other = await one('c', `insert into public.communities (name, description) values ('Other', 'x') returning id`); await as('c', () => q(`insert into public.community_members (community_id) values ('${other}') on conflict do nothing`)); const to = await one('c', `insert into public.threads (community_id, body) values ('${other}', 'Hello') returning id`);
ok('a moderator has no power in another community', await refused(() => as('b', () => q(`delete from public.threads where id='${to}' returning id`))));
ok('the owner removes the role again', (await one('a', `select public.set_community_moderator('${cm}', '${U.b}', false)`)) === 'ok' && (await one('b', `select public.can_moderate('${cm}')`)) === false);

// ---- 8. Membership dates ----
ok('choosing Pro runs 30 days and costs nothing', (await one('a', `select public.set_plan('pro')`)) === 'ok' && (await val(`select (expires_at between now() + interval '29 days' and now() + interval '31 days' and amount_rupees = 0)::text from public.membership_history where user_id='${U.a}' order by id desc limit 1`)) === 'true');
ok('renewing too early is refused', (await one('a', `select public.set_plan('pro')`)) === 'renew_later');
await db.exec(`update public.subscriptions set period_end = now() + interval '3 days' where user_id='${U.a}'`);
ok('renewing in the last week adds 30 days to the end', (await one('a', `select public.set_plan('pro')`)) === 'ok' && (await val(`select (expires_at > now() + interval '32 days')::text from public.membership_history where user_id='${U.a}' order by id desc limit 1`)) === 'true');
await db.exec(`update public.subscriptions set period_end = now() - interval '1 hour' where user_id='${U.a}'`);
ok('after the last day the plan goes back to Member', (await one('a', `select public.my_membership()`)).plan === 'free' && (await val(`select plan from public.profiles where id='${U.a}'`)) === 'free' && (await val(`select source from public.membership_history where user_id='${U.a}' order by id desc limit 1`)) === 'ended');
ok('looking again changes nothing more', (await one('a', `select public.my_membership()`)).plan === 'free' && (await n('a', `select count(*) from public.membership_history where source='ended'`)) === 1);
await db.exec(`select set_config('dedro.plan_change','on',false); update public.profiles set plan='business' where id='${U.c}'; select set_config('dedro.plan_change','',false)`);
ok('a plan from before this update has no end date', (await one('c', `select public.my_membership()`)).plan === 'business' && (await one('c', `select public.set_plan('business')`)) === 'same_plan');
await blocked('dates cannot be written by hand', () => as('a', async () => { const r = await q(`insert into public.membership_history (user_id, plan, expires_at) values ('${U.a}', 'pro', now() + interval '10 years') returning id`); if (!r.length) throw new Error('x'); }));
await blocked('the internal function is closed', () => as('a', () => q(`select public.membership_set('${U.a}', 'business', null, 'self', '')`)));
ok('members cannot give free plans', (await one('a', `select public.admin_set_plan('${U.a}', 'pro', 90, 'me please')`)) === 'not allowed');
ok('an admin gives a complimentary plan, logged', (await one('admin', `select public.admin_set_plan('${U.b}', 'pro', 90, 'Beta tester')`)) === 'ok' && (await one('b', `select public.my_membership()`)).source === 'admin' && (await logs('set_plan')) === 1);
await db.exec(`update public.subscriptions set period_end = now() - interval '1 day' where user_id='${U.b}'`); const pr = await one('admin', 'select public.purge_old_data()');
ok('the clean-up button ends old plans too and still reports watch rows', pr.ended_plans === 1 && 'old_watch_rows' in pr && (await val(`select plan from public.profiles where id='${U.b}'`)) === 'free');

// ---- 9. Error log ----
await as('a', () => q(`select public.log_client_error('crash', '/wallet', 'Failed for meera@example.com id ${U.a} card 4111111111111111 key abcdefghijklmnopqrstuvwxyzABCDEFGH123456', 'web')`));
const line = await val(`select message from public.client_errors order by id desc limit 1`); ok('private bits are blanked out', !/meera|4111|0000-|abcdefghij/.test(line) && /\[email\].*\[id\].*\[number\].*\[token\]/.test(line), line);
ok('members cannot read the error log, admins can', (await n('a', 'select count(*) from public.client_errors')) === 0 && (await n('admin', 'select count(*) from public.client_errors')) === 1);
for (let i = 0; i < 40; i++) await as('a', () => q(`select public.log_client_error('api', '/x', 'again', '')`)); ok('one person cannot flood it (30 an hour)', Number(await val(`select count(*) from public.client_errors where user_id='${U.a}'`)) === 30);
await as('a', () => q(`select public.log_client_error('nonsense', '/x', 'again', '')`)); await blocked('it cannot be written directly', () => as('a', () => q(`insert into public.client_errors (kind) values ('api')`)));
await blocked('signed-out visitors cannot write to it', () => as('anon', () => q(`select public.log_client_error('api', '/x', 'y', '')`)));

// ---- 10. Files and deleting an account ----
const put = (who, bucket, name, size = 1000) => as(who, () => q(`insert into storage.objects (bucket_id, name, metadata) values ('${bucket}', '${name}', '{"size": ${size}}') returning id`));
await put('c', 'public-media', `${U.c}/a.png`); await put('c', 'motion-media', `${U.c}/v.mp4`); await put('c', 'private-docs', `${U.c}/kyc/id.png`);
ok('a person can list and delete their own photo and video', (await as('c', () => q(`select name from storage.objects where bucket_id in ('public-media','motion-media')`))).length === 2 && (await as('c', () => q(`delete from storage.objects where name='${U.c}/a.png' returning id`))).length === 1);
ok('nobody else can list or delete them', (await as('b', () => q(`select name from storage.objects`))).length === 0 && (await as('b', () => q(`delete from storage.objects where name='${U.c}/v.mp4' returning id`))).length === 0);
await blocked('a very large total is refused', async () => { await put('c', 'motion-media', `${U.c}/big.mp4`, 157286400); await put('c', 'motion-media', `${U.c}/one-more.mp4`); });
const vp = await one('c', `insert into public.posts (body, topic, format, video_path, duration_s) values ('Clip', 'business', 'video', '${U.c}/v.mp4', 10) returning id`); await as('admin', () => q(`delete from public.posts where id='${vp}'`));
ok('the admin who removes a post can remove its file as well', (await as('admin', () => q(`delete from storage.objects where name='${U.c}/v.mp4' returning id`))).length === 1);
ok('but not other files', (await as('admin', () => q(`delete from storage.objects where name='${U.c}/kyc/id.png' returning id`))).length === 0);
const r2 = await one('c', `insert into public.campaigns (company_id, title, target_rupees, min_ticket, closes_on) values ('${co}', 'Second', 900000, 1000, current_date + 10) returning id`); await openRound(r2); await as('b', () => q(`select public.pledge_campaign('${r2}', 5000)`)); const bb = Number(await val(`select balance_paise from public.wallets where user_id='${U.b}'`));
ok('deleting an account works with today\'s Supabase file rule', (await one('c', 'select public.delete_my_account()')) === 'ok' && Number(await val(`select count(*) from auth.users where id='${U.c}'`)) === 0 && Number(await val(`select count(*) from storage.objects where name like '${U.c}/%'`)) === 0);
ok('and money held in that person\'s funding round goes back to the investor', Number(await val(`select balance_paise from public.wallets where user_id='${U.b}'`)) === bb + 500000);
await blocked('a plain SQL delete on files is still refused for everyone', async () => { await db.exec(`insert into storage.objects (bucket_id, name) values ('public-media', 'x/y.png')`); await db.exec(`delete from storage.objects`); });

// ---- 11. Speed limits, and no table is left without written permissions ----
await blocked('flooding support', async () => { for (let i = 0; i < 12; i++) await as('b', () => q(`insert into public.support_tickets (kind, message) values ('question', 'hello there')`)); });
await blocked('flooding companies', async () => { for (let i = 0; i < 12; i++) await as('b', () => q(`insert into public.companies (name, industry) values ('Flood ${i}', 'Tech')`)); });
const closed = await db.query(`select c.relname from pg_class c where c.relnamespace = 'public'::regnamespace and c.relkind = 'r' and c.relname <> 'schema_migrations' and not has_table_privilege('authenticated', c.oid, 'select')`);
ok('every table with rules can be reached without Supabase\'s old automatic permissions', closed.rows.length === 0, JSON.stringify(closed.rows));
const anon = await db.query(`select table_name from information_schema.column_privileges where grantee='anon' and table_schema='public' group by 1`); ok('signed-out visitors reach only the company list', JSON.stringify(anon.rows) === '[{"table_name":"companies"}]', JSON.stringify(anon.rows));

console.log(`admin: ${S.pass} passed, ${S.fail} failed`); process.exit(S.fail ? 1 : 0);
