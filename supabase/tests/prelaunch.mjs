// Pre-launch (migration 0016): second sign-in step for admins, complaints and the grievance officer, e-mails, status and monitoring.
import { as, asLevel, blocked, db, ok, q, S, U, val } from './harness.mjs';
const one = async (who, sql) => as(who, async () => Object.values((await q(sql))[0] ?? { x: null })[0]);
const one1 = async (who, sql) => asLevel(who, 'aal1', async () => Object.values((await q(sql))[0] ?? { x: null })[0]);
const refused = async (name, fn) => { let bad = false; try { const r = await fn(); bad = r === 'not allowed' || r === 'sign_in_required'; } catch { bad = true; } ok(name, bad); };
const svc = async (fn) => { await db.exec(`reset role; select set_config('request.jwt.claims', '{"role":"service_role"}', false); set role service_role;`); try { return await fn(); } finally { await db.exec(`reset role; select set_config('request.jwt.claims', '', false);`); } };
await db.exec(`insert into auth.users (id, email, raw_user_meta_data) values ('00000000-0000-0000-0000-0000000000d1', 'meera.k@gmail.com', '{"full_name":"Meera K"}'), ('00000000-0000-0000-0000-0000000000d2', 'mod@x.test', '{"full_name":"Mod"}');
  update public.profiles set role = 'moderator' where id = '00000000-0000-0000-0000-0000000000d2';`);
const real = '00000000-0000-0000-0000-0000000000d1', mod = '00000000-0000-0000-0000-0000000000d2';

// ---- 1. Second sign-in step ----
ok('an admin who passed the second step is an admin', (await one('admin', 'select public.is_admin()')) === true);
ok('an admin with the password only is not', (await one1('admin', 'select public.is_admin()')) === false);
ok('and is not a moderator either', (await one1('admin', 'select public.is_staff()')) === false);
ok('a moderator stays a moderator without it', (await asLevel(mod, 'aal1', async () => (await q('select public.is_staff() s'))[0].s)) === true);
await refused('password only: no admin people list', () => one1('admin', `select count(*) from public.admin_people('', 'all')`));
await refused('password only: no maintenance switch', () => one1('admin', `select public.admin_set_maintenance(true, 'x')`));
await one('a', `select public.wallet_open('User A')`); await one('admin', `select public.admin_set_maintenance(false, 'test')`);
await refused('password only: no wallet list', () => asLevel('admin', 'aal1', () => q('select * from public.admin_wallets()')));
ok('with the second step the wallet list opens', (await as('admin', () => q('select * from public.admin_wallets()'))).length >= 1);
ok('password only: the admin log stays hidden (visible with the second step)', Number(await one1('admin', 'select count(*) from public.admin_log')) === 0 && Number(await one('admin', 'select count(*) from public.admin_log')) >= 1);
await refused('password only: cannot make someone an admin', () => one1('admin', `select public.admin_set_role('${U.a}', true, 'test')`));
ok('a member with a forged "admin" claim is still not an admin', (await one('a', 'select public.is_admin()')) === false);
{ const m = await asLevel('admin', 'aal1', async () => (await q('select public.my_second_step() s'))[0].s); ok('the app is told: required, password only, no app yet', m.required === true && m.level === 'aal1' && Number(m.factors) === 0 && m.role === 'admin'); }
await db.exec(`insert into auth.mfa_factors (user_id, friendly_name, status) values ('${U.admin}', 'Phone', 'verified')`);
ok('after adding an authenticator app it counts it', Number((await asLevel('admin', 'aal1', async () => (await q('select public.my_second_step() s'))[0].s)).factors) === 1);
ok('a member is not asked for it', (await one1('a', 'select public.my_second_step()')).required === false);
ok('steps are written in the admin log', (await one1('admin', `select public.log_second_step('verified')`)) === 'ok' && Number(await val(`select count(*) from public.admin_log where action = 'second_step_verified'`)) === 1);
for (let i = 0; i < 5; i++) await one1('admin', `select public.log_second_step('failed')`);
ok('five wrong codes: wait', (await one1('admin', `select public.log_second_step('failed')`)) === 'too_many_codes' && Number(await one1('admin', 'select public.second_step_wait()')) >= 1);
ok('a member\'s own steps are not written in the admin log', (await one('a', `select public.log_second_step('verified')`)) === 'ok' && Number(await val(`select count(*) from public.admin_log where admin_id = '${U.a}'`)) === 0);
ok('a guest cannot write these', (await one('g', `select public.log_second_step('verified')`)) === 'not allowed');
ok('turning it on tells the person (and sends a security e-mail)', (await one1('admin', `select public.log_second_step('enrolled')`)) === 'ok' && Number(await val(`select count(*) from public.notifications where user_id = '${U.admin}' and title = 'Second sign-in step turned on'`)) === 1);
{ const r = await as('admin', () => q('select * from public.admin_second_step_report()')); ok('admins see who has an authenticator app', r.some((x) => x.id === U.admin && Number(x.apps) === 1) && r.some((x) => x.id === mod && Number(x.apps) === 0)); }
await refused('password only: not that list', () => asLevel('admin', 'aal1', () => q('select * from public.admin_second_step_report()')));
await blocked('nobody switches it off from the app', () => as('admin', () => q(`update public.app_settings set admin_second_step = false`)));
await db.exec(`update public.app_settings set admin_second_step = false`);
ok('switched off in the SQL editor, the password is enough again', (await one1('admin', 'select public.is_admin()')) === true);
await db.exec(`update public.app_settings set admin_second_step = true`);

// ---- 2. Complaints ----
ok('the officer is not invented: empty until an admin fills it in', (await as('anon', async () => (await q('select public.grievance_contact() g'))[0].g)).name === '');
ok('signed-out visitors can read the officer and the times', (await as('anon', async () => (await q('select public.grievance_contact() g'))[0].g)).resolve_days === 15);
ok('an admin sets the officer', (await one('admin', `select public.admin_set_grievance('Officer Name', 'Grievance Officer', 'grievance@dedro.in', '', 'Bengaluru', 24, 15)`)) === 'ok');
ok('a wrong e-mail is refused', (await one('admin', `select public.admin_set_grievance('X', '', 'not-an-email', '', '', 24, 15)`)) === 'bad_email');
ok('members cannot change it', (await one('a', `select public.admin_set_grievance('Me', '', '', '', '', 24, 15)`)) === 'not allowed');
await blocked('guests cannot complain', () => as('g', () => q(`select public.file_complaint('content', 'A bad post here', 'Somebody posted something that is not true about me.')`)));
await blocked('too short is refused', () => as('a', () => q(`select public.file_complaint('content', 'Bad', 'short')`)));
const ref = await one('a', `select public.file_complaint('content', 'False post about my shop', 'A post says my shop sells fakes. It is not true and people are calling me.', '/post/123')`);
ok('a complaint gets a reference number', /^DED-\d{4}-\d{6}$/.test(ref));
ok('with dates: answer within 24 hours, resolve within 15 days', Number(await val(`select round(extract(epoch from resolve_due - created_at) / 86400) from public.complaints where ref = '${ref}'`)) === 15 && Number(await val(`select round(extract(epoch from ack_due - created_at) / 3600) from public.complaints where ref = '${ref}'`)) === 24);
ok('the person is told the number', Number(await val(`select count(*) from public.notifications where user_id = '${U.a}' and title = 'Complaint ${ref} received'`)) === 1);
ok('admins are told', Number(await val(`select count(*) from public.notifications where user_id = '${U.admin}' and title like 'New complaint ${ref}%'`)) === 1);
ok('others cannot read it', (await as('b', () => q(`select id from public.complaints where ref = '${ref}'`))).length === 0);
ok('moderators cannot read it (it may hold private details)', (await asLevel(mod, 'aal2', () => q(`select id from public.complaints where ref = '${ref}'`))).length === 0);
ok('nor an admin with the password only', (await asLevel('admin', 'aal1', () => q(`select id from public.complaints where ref = '${ref}'`))).length === 0);
await blocked('nobody writes complaints directly', () => as('a', () => q(`insert into public.complaints (ref, category, subject, details, ack_due, resolve_due) values ('X', 'other', 'Hello there', 'aaaaaaaaaaaaaaaaaaaaaaaaa', now(), now())`)));
await blocked('nobody changes the status directly', () => as('a', () => q(`update public.complaints set status = 'resolved' where ref = '${ref}'`)));
ok('escalating before the answer and before the time is up is refused', (await one('a', `select public.escalate_complaint('${ref}', 'Nobody answered me yet at all')`)) === 'escalate_later');
ok('the person adds information', (await one('a', `select public.add_complaint_info('${ref}', 'Here is a screenshot link: /post/123')`)) === 'ok');
const cid = await val(`select id from public.complaints where ref = '${ref}'`);
ok('an admin with the second step answers', (await one('admin', `select public.admin_update_complaint('${cid}', 'in_review', 'We are reading the post now.', true)`)) === 'ok');
ok('it is acknowledged with the time', (await val(`select acknowledged_at is not null from public.complaints where id = '${cid}'`)) === true);
ok('a hidden note is for the team only', (await one('admin', `select public.admin_update_complaint('${cid}', null, 'Checked the author: new account.', false)`)) === 'ok'
  && (await as('a', () => q(`select body from public.complaint_updates where complaint_id = '${cid}'`))).every((x) => !/new account/.test(x.body)));
ok('resolving needs an answer of 10 letters', (await one('admin', `select public.admin_update_complaint('${cid}', 'resolved', 'ok', true)`)) === 'reason_required');
ok('resolved with the answer', (await one('admin', `select public.admin_update_complaint('${cid}', 'resolved', 'We removed the post and warned the author.', true)`)) === 'ok' && (await val(`select resolution from public.complaints where id = '${cid}'`)).startsWith('We removed'));
ok('the person sees each visible step', (await as('a', () => q(`select status from public.complaint_updates where complaint_id = '${cid}' order by id`))).map((x) => x.status).join(',') === 'received,,in_review,resolved');
ok('not happy: escalate to the grievance officer', (await one('a', `select public.escalate_complaint('${ref}', 'The same post is back under another name.')`)) === 'ok' && (await val(`select status from public.complaints where id = '${cid}'`)) === 'escalated');
ok('admins are told about the escalation', Number(await val(`select count(*) from public.notifications where user_id = '${U.admin}' and title = 'Escalated complaint ${ref}'`)) === 1);
ok('admins list complaints with what is late', (await as('admin', () => q('select ref, overdue from public.admin_complaints()'))).some((x) => x.ref === ref));
await refused('members cannot list complaints', () => as('a', () => q('select * from public.admin_complaints()')));
for (let i = 0; i < 4; i++) await one('a', `select public.file_complaint('other', 'Complaint number ${i}', 'This is complaint number ${i} with enough words in it.')`);
await blocked('more than five a day is refused', () => as('a', () => q(`select public.file_complaint('other', 'One too many', 'This is one complaint too many for one day.')`)));
await db.exec(`delete from auth.users where id = '${U.c}'`).catch(() => {});

// ---- 3. E-mails ----
const outbox = (who) => q(`select template, status, last_error from public.email_outbox where user_id = '${who}' order by created_at`);
ok('test accounts get no e-mail (kept as "skipped")', (await outbox(U.a)).length > 0 && (await outbox(U.a)).every((x) => x.status === 'skipped'));
ok('the complaint answers were put on the list', (await outbox(U.a)).filter((x) => x.template === 'complaint').length >= 3);
await db.exec(`select public.notify('${real}', 'account', 'Your account is paused', '', '/security'); select public.notify('${real}', 'account', 'Your account is paused', '', '/security');`);
ok('a real address gets a security e-mail', (await outbox(real)).filter((x) => x.template === 'security' && x.status === 'queued').length === 2);
await db.exec(`select public.notify('${real}', 'network', 'New message from Asha', '', '/messages/x'); select public.notify('${real}', 'network', 'New message from Asha', '', '/messages/x');`);
ok('message e-mails: at most one per person per day', (await outbox(real)).filter((x) => x.template === 'message').length === 1);
await db.exec(`select public.notify('${real}', 'network', 'Asha liked your post', '', '/post/1')`);
ok('small things stay in the app only', (await outbox(real)).length === 3);
await asLevel(real, 'aal1', () => q(`insert into public.email_settings (applications) values (false)`));
await db.exec(`select public.notify('${real}', 'careers', 'Your application for Analyst moved to interview', '', '/applications')`);
ok('a kind turned off is not sent', !(await outbox(real)).some((x) => x.template === 'application'));
await asLevel(real, 'aal1', () => q(`update public.email_settings set applications = true where user_id = '${real}'`));
await db.exec(`select public.notify('${real}', 'careers', 'Your application for Analyst moved to offer', '', '/applications')`);
ok('turned on again, it is sent', (await outbox(real)).some((x) => x.template === 'application'));
ok('people cannot read the e-mail list', (await asLevel(real, 'aal1', () => q('select id from public.email_outbox'))).length === 0);
ok('admins can (the delivery log)', (await as('admin', () => q('select id from public.email_outbox'))).length >= 4);
await blocked('people cannot take e-mails to send', () => asLevel(real, 'aal1', () => q('select * from public.email_take(5)')));
await blocked('admins cannot either (only the server key)', () => as('admin', () => q('select * from public.email_take(5)')));
const taken = await svc(() => q('select * from public.email_take(10)'));
ok('the server takes what is due, with the address', taken.length >= 4 && taken.every((x) => x.email === 'meera.k@gmail.com'));
ok('taken twice: nothing new', (await svc(() => q('select * from public.email_take(10)'))).length === 0);
const [e1, e2] = taken;
await svc(() => q(`select public.email_done('${e1.id}', true, 'prov-1', '')`));
ok('sent is written down with the provider number', (await val(`select status || ':' || provider_id from public.email_outbox where id = '${e1.id}'`)) === 'sent:prov-1');
await svc(() => q(`select public.email_done('${e2.id}', false, '', 'timeout')`));
ok('a failure is tried again in 5 minutes', (await val(`select status from public.email_outbox where id = '${e2.id}'`)) === 'queued' && Number(await val(`select round(extract(epoch from next_try_at - now()) / 60) from public.email_outbox where id = '${e2.id}'`)) === 5);
for (let i = 0; i < 4; i++) { await db.exec(`update public.email_outbox set next_try_at = now() where id = '${e2.id}'`); await svc(() => q('select * from public.email_take(10)')); await svc(() => q(`select public.email_done('${e2.id}', false, '', 'timeout')`)); }
ok('after five tries it is marked failed', (await val(`select status || ':' || attempts from public.email_outbox where id = '${e2.id}'`)) === 'failed:5');
ok('a sent e-mail cannot be sent again', (await svc(() => q(`select public.email_done('${e1.id}', true)`)))[0].email_done === 'no_change');
await db.exec(`insert into public.subscriptions (user_id, plan, status, period_end, auto_renew) values ('${real}', 'pro', 'active', now() + interval '6 days 12 hours', false) on conflict (user_id) do update set period_end = excluded.period_end, auto_renew = false, status = 'active'`);
await svc(() => q('select public.queue_due_emails()')); await svc(() => q('select public.queue_due_emails()'));
ok('a plan that ends in 7 days: one reminder, not two', (await outbox(real)).filter((x) => x.template === 'membership_ending').length === 1);
await blocked('people cannot run the reminders', () => asLevel(real, 'aal1', () => q('select public.queue_due_emails()')));

// ---- 4. Status and monitoring ----
ok('anybody can ask if the database answers', (await as('anon', async () => (await q('select public.status_ping() p'))[0].p)).ok === true);
ok('the public status has no incidents yet', (await as('anon', async () => (await q('select public.public_status() p'))[0].p)).incidents.length === 0);
ok('a visitor records a check', (await one1('a', `select public.record_status_check('api', true, 240)`)) === 'ok');
await one1('a', `select public.record_status_check('api', false, 9000)`);
ok('only one per 10 minutes per person', Number(await val(`select count(*) from public.status_checks where user_id = '${U.a}'`)) === 1);
ok('guests do not record', (await one('g', `select public.record_status_check('api', true, 10)`)) === 'sign_in_required');
ok('people cannot read the checks', (await as('a', () => q('select id from public.status_checks'))).length === 0);
await blocked('people cannot write checks directly', () => as('a', () => q(`insert into public.status_checks (component, ok, source) values ('api', false, 'scheduler')`)));
ok('the outside checker is refused until a secret is set', (await one('anon', `select public.record_external_check('guess', 'website', false, 1)`)) === 'not allowed');
ok('the inside checks run', Number((await one('admin', 'select public.run_status_checks()')).db_bytes) > 0 && Number(await val(`select count(*) from public.status_checks where source = 'scheduler'`)) === 3);
await refused('members cannot run them', () => as('a', () => q('select public.run_status_checks()')));
const inc = await one('admin', `select public.admin_save_incident(null, 'Sign-in is slow', 'minor', 'investigating', 'We are looking at it.', true)`);
ok('an admin opens an incident; everybody sees it', (await as('anon', async () => (await q('select public.public_status() p'))[0].p)).incidents[0]?.title === 'Sign-in is slow');
await one('admin', `select public.admin_save_incident('${inc}', 'Sign-in is slow', 'minor', 'resolved', 'Fixed.', true)`);
ok('resolved incidents carry the time', (await val(`select resolved_at is not null from public.incidents where id = '${inc}'`)) === true);
await refused('members cannot open incidents', () => as('a', () => q(`select public.admin_save_incident(null, 'Fake outage', 'critical', 'investigating', '', true)`)));
ok('uptime is counted from the scheduler, not from visitors', Object.keys((await as('anon', async () => (await q('select public.public_status() p'))[0].p)).uptime).sort().join(',') === 'database,errors,storage');
{ const s = await one('admin', 'select public.admin_status()'); ok('the admin status page has every part', s.last.api && s.last.database && s.errors && s.email && s.complaints && Array.isArray(s.incidents) && s.latency.api?.p50 === 240); }
await refused('password only: no admin status', () => asLevel('admin', 'aal1', () => q('select public.admin_status()')));

console.log(`prelaunch: ${S.pass} passed, ${S.fail} failed`);
process.exit(S.fail ? 1 : 0);
