// DEDRO screen time sharing tests (migration 0003). Strictly opt-in, admin-only totals, off = deleted.
// Run: cd supabase/tests && node screentime.mjs
import { db, U, as, q, val, S, ok, blocked } from './harness.mjs';

const today = `(now() at time zone 'Asia/Kolkata')::date`;
const log = (who, s) => as(who, () => val(`select public.log_screen_time(${s})`));
const rowsOf = (id) => q(`select day, seconds from public.screen_time_daily where user_id='${id}' order by day`);
const report = async () => as('admin', () => q(`select * from public.admin_screen_time()`));

// ---- default is off: nothing is recorded ----
await log('b', 60);
ok('sharing is off by default: nothing recorded', (await rowsOf(U.b)).length === 0);

// ---- switching on ----
ok('person switches sharing on', (await as('b', () => val(`select public.set_screen_time_sharing(true)`))) === 'ok');
await log('b', 60); await log('b', 60);
ok('seconds add up for today', Number(await val(`select seconds from public.screen_time_daily where user_id='${U.b}' and day=${today}`)) === 120);
await log('b', 5000);
ok('one call can add at most 5 minutes', Number(await val(`select seconds from public.screen_time_daily where user_id='${U.b}' and day=${today}`)) === 420);
await log('b', -50); await log('b', 0);
ok('negative or zero does nothing', Number(await val(`select seconds from public.screen_time_daily where user_id='${U.b}' and day=${today}`)) === 420);
await db.exec(`update public.screen_time_daily set seconds = 86350 where user_id='${U.b}' and day=${today}`);
await log('b', 300);
ok('a day never goes above 24 hours', Number(await val(`select seconds from public.screen_time_daily where user_id='${U.b}' and day=${today}`)) === 86400);
await db.exec(`update public.screen_time_daily set seconds = 3600 where user_id='${U.b}' and day=${today}`);

// ---- someone who did not switch it on is never counted ----
await log('c', 120);
ok('a person who did not opt in has no rows', (await rowsOf(U.c)).length === 0);

// ---- guests and signed-out visitors ----
ok('guest cannot switch it on', (await as('g', () => val(`select public.set_screen_time_sharing(true)`))) === 'guests_read_only');
await log('g', 100);
ok('guest is never counted', (await rowsOf(U.g)).length === 0);
await blocked('signed-out visitor cannot log', () => as('anon', () => q(`select public.log_screen_time(60)`)));
await blocked('signed-out visitor cannot switch on', () => as('anon', () => q(`select public.set_screen_time_sharing(true)`)));
await blocked('signed-out visitor cannot read the report', () => as('anon', () => q(`select * from public.admin_screen_time()`)));
await blocked('signed-out visitor cannot read the tables', () => as('anon', () => q(`select * from public.screen_time_daily`)));

// ---- nobody can write the tables directly ----
await blocked('cannot insert time directly', () => as('b', () => q(`insert into public.screen_time_daily (user_id, day, seconds) values ('${U.b}', ${today} - 1, 99999)`)));
await blocked('cannot edit time directly', () => as('b', () => q(`update public.screen_time_daily set seconds = 1 where user_id='${U.b}'`)));
await blocked('cannot delete time directly', () => as('b', () => q(`delete from public.screen_time_daily where user_id='${U.b}'`)));
await blocked('cannot switch consent directly for someone else', () => as('b', () => q(`insert into public.screen_time_consent (user_id, enabled) values ('${U.c}', true)`)));
await blocked('cannot edit consent directly', () => as('b', () => q(`update public.screen_time_consent set enabled = false where user_id='${U.b}'`)));

// ---- who can read ----
ok('person sees own time', (await as('b', () => q(`select * from public.screen_time_daily`))).length === 1);
ok('others cannot see it in the table', (await as('c', () => q(`select * from public.screen_time_daily`))).length === 0 && (await as('a', () => q(`select * from public.screen_time_consent`))).length === 0);
ok('even an admin cannot read the table directly (only the opted-in report)', (await as('admin', () => q(`select * from public.screen_time_daily`))).length === 0);
await blocked('a normal person cannot open the admin report', () => as('a', () => q(`select * from public.admin_screen_time()`)));
await blocked('a person cannot open the admin report for themselves', () => as('b', () => q(`select * from public.admin_screen_time()`)));

// ---- admin report: today / 7 days / 30 days ----
await db.exec(`insert into public.screen_time_daily (user_id, day, seconds) values
  ('${U.b}', ${today} - 3, 1000), ('${U.b}', ${today} - 6, 500), ('${U.b}', ${today} - 7, 200), ('${U.b}', ${today} - 29, 40), ('${U.b}', ${today} - 30, 9999), ('${U.b}', ${today} - 45, 7777)`);
const rep = await report();
const mine = rep.find((x) => x.person_id === U.b);
ok('admin sees the person who opted in', !!mine && rep.every((x) => x.person_id !== U.c && x.person_id !== U.g));
ok('today = 3600', Number(mine.today_s) === 3600);
ok('7 days = today + days 1 to 6 back (3600+1000+500)', Number(mine.week_s) === 5100);
ok('30 days = days 0 to 29 back (3600+1000+500+200+40)', Number(mine.month_s) === 5340);
await as('c', () => val(`select public.set_screen_time_sharing(true)`));
ok('a second person who opts in appears with zero time', (await report()).find((x) => x.person_id === U.c && Number(x.month_s) === 0) !== undefined);

// ---- switching off deletes the saved time and hides the person ----
ok('switch off works', (await as('b', () => val(`select public.set_screen_time_sharing(false)`))) === 'ok');
ok('all saved time is deleted', (await rowsOf(U.b)).length === 0);
ok('admin no longer lists them', (await report()).every((x) => x.person_id !== U.b));
await log('b', 100);
ok('nothing is recorded after switching off', (await rowsOf(U.b)).length === 0);

// ---- account deletion removes everything ----
await as('c', () => val(`select public.log_screen_time(30)`));
await db.exec(`delete from public.profiles where id='${U.c}'`);
ok('deleting an account removes its time and consent', (await q(`select 1 from public.screen_time_daily where user_id='${U.c}'`)).length === 0 && (await q(`select 1 from public.screen_time_consent where user_id='${U.c}'`)).length === 0);

ok('every table still has the guest rule', (await val(`select count(*) from pg_tables t where schemaname='public' and tablename not in ('profiles','notifications','support_tickets','schema_migrations') and (select count(*) from pg_policies p where p.schemaname='public' and p.tablename=t.tablename and p.policyname like 'guests are read-only%') < 3`)) == 0);

console.log(`${S.pass} checks passed, ${S.fail} failed.`);
process.exit(S.fail ? 1 : 0);
