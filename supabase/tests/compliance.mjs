// DEDRO compliance tests (migration 0004): 18+ confirmation, download my data, data cleanup.
// Run: cd supabase/tests && node compliance.mjs
import { db, U, as, q, val, S, ok, blocked } from './harness.mjs';

// ---- 18+ confirmation ----
ok('new profiles start unconfirmed', (await val(`select adult_confirmed_at from public.profiles where id='${U.b}'`)) === null);
ok('person confirms 18+', (await as('b', () => val(`select public.confirm_adult()`))) === 'ok' && (await val(`select adult_confirmed_at from public.profiles where id='${U.b}'`)) !== null);
const t1 = await val(`select adult_confirmed_at::text from public.profiles where id='${U.b}'`);
await as('b', () => val(`select public.confirm_adult()`));
ok('confirming again keeps the first time', (await val(`select adult_confirmed_at::text from public.profiles where id='${U.b}'`)) === t1);
await blocked('cannot set it by editing the profile', () => as('c', () => q(`update public.profiles set adult_confirmed_at = now() where id='${U.c}'`)));
await blocked('cannot clear it by editing the profile', () => as('b', () => q(`update public.profiles set adult_confirmed_at = null where id='${U.b}'`)));
ok('guest cannot confirm', (await as('g', () => val(`select public.confirm_adult()`))) === 'sign_in_required');
await blocked('signed-out visitor cannot confirm', () => as('anon', () => q(`select public.confirm_adult()`)));
ok('editing other profile fields still works', (await as('b', () => q(`update public.profiles set headline = 'Hello' where id='${U.b}' returning id`))).length === 1);

// ---- download my data ----
await as('b', () => q(`insert into public.experiences (title, org) values ('Analyst', 'BCo')`));
await as('c', () => q(`insert into public.experiences (title, org) values ('Secret role', 'CCo')`));
await as('b', () => val(`select public.set_screen_time_sharing(true)`));
await as('b', () => val(`select public.log_screen_time(90)`));
const mine = await as('b', () => val(`select public.export_my_data()`));
const has = (o, k) => o && Object.prototype.hasOwnProperty.call(o, k);
ok('export has my profile and a time', mine.profile?.id === U.b && !!mine.exported_at);
ok('export has my own rows', JSON.stringify(mine['experiences.user_id'] ?? []).includes('Analyst') && has(mine, 'screen_time_daily.user_id') && has(mine, 'screen_time_consent.user_id'));
ok('export never has someone else\'s rows', !JSON.stringify(mine).includes('Secret role') && !JSON.stringify(mine).includes(U.c));
const theirs = await as('c', () => val(`select public.export_my_data()`));
ok('another person gets only their own', theirs.profile?.id === U.c && JSON.stringify(theirs).includes('Secret role') && !JSON.stringify(theirs).includes('Analyst'));
await blocked('signed-out visitor cannot export', () => as('anon', () => q(`select public.export_my_data()`)));
ok('guest export holds only the guest profile', (await as('g', () => val(`select public.export_my_data()`))).profile?.id === U.g);

// ---- data cleanup ----
await blocked('a normal person cannot run the cleanup', () => as('a', () => q(`select public.purge_old_data()`)));
await blocked('signed-out visitor cannot run the cleanup', () => as('anon', () => q(`select public.purge_old_data()`)));
const OLD = '33333333-0000-0000-0000-000000000001', NEWG = '33333333-0000-0000-0000-000000000002', REAL = '33333333-0000-0000-0000-000000000003';
await db.exec(`insert into auth.users (id, is_anonymous, last_sign_in_at) values ('${OLD}', true, now() - interval '40 days'), ('${NEWG}', true, now() - interval '5 days'), ('${REAL}', false, now() - interval '400 days')`);
await db.exec(`insert into public.notifications (user_id, kind, title, body, link, read_at, created_at) values
  ('${U.b}', 'careers', 'old read', '', '', now() - interval '200 days', now() - interval '200 days'),
  ('${U.b}', 'careers', 'old unread', '', '', null, now() - interval '200 days'),
  ('${U.b}', 'careers', 'new read', '', '', now(), now() - interval '10 days')`);
await db.exec(`insert into public.support_tickets (user_id, kind, message, status, created_at) values
  ('${U.b}', 'question', 'old closed', 'closed', now() - interval '400 days'),
  ('${U.b}', 'question', 'old open', 'open', now() - interval '400 days'),
  ('${U.b}', 'question', 'new closed', 'closed', now() - interval '30 days')`);
await db.exec(`insert into public.screen_time_daily (user_id, day, seconds) values
  ('${U.b}', (now() at time zone 'Asia/Kolkata')::date - 61, 100), ('${U.b}', (now() at time zone 'Asia/Kolkata')::date - 59, 100)`);
const res = await as('admin', () => val(`select public.purge_old_data()`));
ok('cleanup reports what it removed', res.old_guest_accounts === 1 && res.old_read_notifications === 1 && res.old_closed_tickets === 1 && res.old_screen_time_days === 1);
ok('old unused guest gone, recent guest and real account kept', (await q(`select id from auth.users where id in ('${OLD}','${NEWG}','${REAL}') order by id`)).map((r) => r.id).join() === `${NEWG},${REAL}`);
ok('only the old read notification went', (await q(`select title from public.notifications where user_id='${U.b}' and title like '%read' or title='old unread' order by title`)).map((r) => r.title).join() === 'new read,old unread');
ok('only the old closed ticket went', (await q(`select message from public.support_tickets where user_id='${U.b}' order by message`)).map((r) => r.message).join() === 'new closed,old open');
ok('screen time older than 60 days went', (await q(`select seconds from public.screen_time_daily where user_id='${U.b}' and day = (now() at time zone 'Asia/Kolkata')::date - 59`)).length === 1 && (await q(`select 1 from public.screen_time_daily where user_id='${U.b}' and day = (now() at time zone 'Asia/Kolkata')::date - 61`)).length === 0);
ok('running it twice removes nothing more', Object.values(await as('admin', () => val(`select public.purge_old_data()`))).every((n) => n === 0));

console.log(`${S.pass} checks passed, ${S.fail} failed.`);
process.exit(S.fail ? 1 : 0);
