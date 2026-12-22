// Migration 0018: the second sign-in step for everyone who turns it on (enforced by the database), and notification choices.
import { as, asLevel, blocked, db, ok, q, S, U, val } from './harness.mjs';

const rowsAt = async (who, aal, sql) => asLevel(who, aal, async () => (await q(sql)).length);
/** The check the server runs before every request. True when the request is let through. */
const through = async (who, aal, path) => {
  await db.exec(`select set_config('request.path', '${path}', false)`);
  try { await asLevel(who, aal, () => q('select public.check_request()')); return true; } catch (e) { if (!/second_step_needed/.test(String(e.message))) throw e; return false; }
  finally { await db.exec(`select set_config('request.path', '', false)`); }
};

ok('every table with rules has the second-step rule', Number(await val(`select count(*) from pg_class c where c.relnamespace = 'public'::regnamespace and c.relkind in ('r','p') and c.relrowsecurity
  and not exists (select 1 from pg_policy p where p.polrelid = c.oid and p.polname = 'second step' and not p.polpermissive)`)) === 0);
ok('stored files have it too', Number(await val(`select count(*) from pg_policy where polrelid = 'storage.objects'::regclass and polname = 'dedro: second step for files' and not polpermissive`)) === 1);

// Without an authenticator app nothing changes.
ok('no app: password sign-in reads as before', await rowsAt('a', 'aal1', 'select id from public.profiles') > 0);
ok('no app: requests go through', await through('a', 'aal1', '/rpc/wallet_send'));
await db.exec(`insert into auth.mfa_factors (user_id, friendly_name, status) values ('${U.a}', 'Phone', 'unverified')`);
ok('a half set-up app locks nobody out', await rowsAt('a', 'aal1', 'select id from public.profiles') > 0);
await db.exec(`update auth.mfa_factors set status = 'verified' where user_id = '${U.a}'`);

// With an app: the password alone opens nothing.
await q(`select public.notify('${U.a}', 'account', 'Hello', '', '/')`);
ok('password only: no profiles', await rowsAt('a', 'aal1', 'select id from public.profiles') === 0);
ok('password only: no notifications', await rowsAt('a', 'aal1', 'select id from public.notifications') === 0);
ok('password only: cannot change the profile', await rowsAt('a', 'aal1', `update public.profiles set bio = 'changed' where id = auth.uid() returning id`) === 0);
await blocked('password only: cannot post', () => asLevel('a', 'aal1', () => q(`insert into public.posts (body) values ('x')`)));
ok('password only: functions are stopped', !(await through('a', 'aal1', '/rpc/wallet_send')) && !(await through('a', 'aal1', '/rpc/export_my_data')) && !(await through('a', 'aal1', '/profiles')));
ok('the code screen still works', await through('a', 'aal1', '/rpc/my_second_step') && await through('a', 'aal1', '/rpc/log_second_step') && await through('a', 'aal1', '/rpc/second_step_wait'));
ok('a look-alike address is not let through', !(await through('a', 'aal1', '/rpc/my_second_step_x')));
ok('with the code everything opens', await rowsAt('a', 'aal2', 'select id from public.profiles') > 0 && await rowsAt('a', 'aal2', 'select id from public.notifications') > 0 && await through('a', 'aal2', '/rpc/wallet_send'));
ok('other people are not affected', await rowsAt('b', 'aal1', 'select id from public.profiles') > 0 && await through('b', 'aal1', '/rpc/wallet_send'));
ok('visitors are not affected', await through('anon', 'aal1', '/rpc/public_status'));

// A member's own record of codes.
const step = (who, e) => asLevel(who, 'aal1', () => val(`select public.log_second_step('${e}')`));
ok('turning it on is noted and the person is told', (await step('a', 'enrolled')) === 'ok' && Number(await val(`select count(*) from public.notifications where user_id = '${U.a}' and title = 'Second sign-in step turned on'`)) === 1);
for (let i = 0; i < 5; i++) await step('a', 'failed');
ok('five wrong codes: wait, for members too', (await step('a', 'failed')) === 'too_many_codes' && Number(await asLevel('a', 'aal1', () => val('select public.second_step_wait()'))) >= 1);
ok('nobody reads the record from the app', (await as('a', () => q('select * from public.second_step_events'))).length === 0);
await blocked('nobody writes it directly', () => as('a', () => q(`insert into public.second_step_events (user_id, event) values ('${U.a}', 'verified')`)));

// Notification choices.
// the same statement the app's save turns into
await as('b', () => q(`insert into public.notification_settings (network, careers, business, finance, community, updated_at) values (false, true, true, true, true, now())
  on conflict (user_id) do update set network = excluded.network, careers = excluded.careers, business = excluded.business, finance = excluded.finance, community = excluded.community, updated_at = excluded.updated_at`));
const count = async (kind) => Number(await val(`select count(*) from public.notifications where user_id = '${U.b}' and kind = '${kind}'`));
await q(`select public.notify('${U.b}', 'network', 'New message from User A', 'hi', '/messages/${U.a}')`);
ok('a kind that is off stays out of the list', (await count('network')) === 0);
ok('its e-mail choice is separate: the e-mail is still lined up', Number(await val(`select count(*) from public.email_outbox where user_id = '${U.b}' and template = 'message'`)) === 1);
for (const k of ['careers', 'business', 'finance', 'community', 'account']) await q(`select public.notify('${U.b}', '${k}', 'T ${k}', '', '/')`);
ok('the other kinds arrive', (await count('careers')) >= 1 && (await count('business')) >= 1 && (await count('finance')) >= 1 && (await count('community')) >= 1);
ok('account and safety notices always arrive', (await count('account')) >= 1);
await as('b', () => q(`update public.notification_settings set network = true where user_id = auth.uid()`));
await q(`select public.notify('${U.b}', 'network', 'Back on', '', '/')`);
ok('switched on again, they arrive', (await count('network')) === 1);
ok('choices are private', (await as('a', () => q('select * from public.notification_settings'))).length === 0);
await blocked('nobody sets choices for someone else', () => as('a', () => q(`insert into public.notification_settings (user_id, network) values ('${U.b}', false)`)));
await blocked('a guest has no choices to set', () => as('g', () => q(`insert into public.notification_settings (network) values (false)`)));

console.log(`find and trust: ${S.pass} passed, ${S.fail} failed`);
process.exit(S.fail ? 1 : 0);
