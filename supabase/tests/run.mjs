// DEDRO database tests. Runs the real schema.sql in PGlite (Postgres compiled to WebAssembly)
// with a small stand-in for Supabase's auth and storage, then tries to break every rule.
// Run: cd supabase/tests && npm i @electric-sql/pglite && node run.mjs
import { PGlite } from '@electric-sql/pglite';
import { readFileSync } from 'node:fs';

const db = new PGlite();
const SUPABASE_STUB = `
create role anon nologin; create role authenticated nologin; create role service_role nologin bypassrls;
create schema auth; create schema storage;
create table auth.users (id uuid primary key, email text, raw_user_meta_data jsonb default '{}');
create function auth.jwt() returns jsonb language sql stable as $$ select coalesce(nullif(current_setting('request.jwt.claims', true), ''), '{}')::jsonb $$;
create function auth.uid() returns uuid language sql stable as $$ select nullif(auth.jwt() ->> 'sub', '')::uuid $$;
create table storage.buckets (id text primary key, name text, public boolean, file_size_limit bigint, allowed_mime_types text[]);
create table storage.objects (id uuid primary key default gen_random_uuid(), bucket_id text, name text, metadata jsonb);
alter table storage.objects enable row level security;
create function storage.foldername(name text) returns text[] language sql immutable as $$ select (string_to_array(name, '/'))[1:array_length(string_to_array(name, '/'), 1) - 1] $$;
grant usage on schema auth, storage, public to anon, authenticated;
grant execute on all functions in schema auth to anon, authenticated;
grant all on storage.objects to authenticated;
alter default privileges in schema public grant all on tables to anon, authenticated;
alter default privileges in schema public grant all on sequences to anon, authenticated;
alter default privileges in schema public grant execute on functions to anon, authenticated;
-- an old table and function, to prove the reset removes them
create table public.old_stuff (id int); create function public.old_fn() returns int language sql as $$ select 1 $$;
`;
await db.exec(SUPABASE_STUB);
await db.exec(readFileSync(new URL('../schema.sql', import.meta.url), 'utf8'));

const U = { a: '00000000-0000-0000-0000-00000000000a', b: '00000000-0000-0000-0000-00000000000b', c: '00000000-0000-0000-0000-00000000000c', g: '00000000-0000-0000-0000-0000000000ee', admin: '00000000-0000-0000-0000-0000000000ad' };
for (const [k, id] of Object.entries(U)) await db.query(`insert into auth.users (id, email, raw_user_meta_data) values ($1, $2, $3)`, [id, `${k}@x.test`, { full_name: `User ${k.toUpperCase()}` }]);
await db.exec(`update public.profiles set username = 'user_a' where id = '${U.a}'; update public.profiles set username = 'user_b' where id = '${U.b}';
               update public.profiles set role = 'admin' where id = '${U.admin}';`);

let pass = 0, fail = 0;
const as = async (who, fn) => {
  const claims = who === 'anon' ? { role: 'anon' } : { sub: U[who], role: 'authenticated', is_anonymous: who === 'g' };
  await db.exec(`reset role; select set_config('request.jwt.claims', '${JSON.stringify(claims)}', false); set role ${who === 'anon' ? 'anon' : 'authenticated'};`);
  try { return await fn(); } finally { await db.exec(`reset role; select set_config('request.jwt.claims', '', false);`); }
};
const q = async (sql, params) => (await db.query(sql, params)).rows;
const ok = (name, cond) => { if (cond) { pass++; } else { fail++; console.log('FAIL', name); } };
const blocked = async (name, fn) => { try { await fn(); fail++; console.log('FAIL (allowed)', name); } catch { pass++; } };
const val = async (sql) => Object.values((await db.query(sql)).rows[0])[0];

// Reset
ok('reset removed old table', (await q(`select 1 from pg_tables where schemaname='public' and tablename='old_stuff'`)).length === 0);
ok('reset removed old function', (await q(`select 1 from pg_proc where proname='old_fn'`)).length === 0);
ok('profiles created for existing logins', (await val(`select count(*) from public.profiles`)) == 5);
ok('RLS on every table', (await val(`select count(*) from pg_tables where schemaname='public' and not rowsecurity`)) == 0);

// Profiles
await blocked('user makes themself admin', () => as('a', () => q(`update public.profiles set role='admin' where id=auth.uid()`)));
await blocked('user sets own plan directly', () => as('a', () => q(`update public.profiles set plan='pro' where id=auth.uid()`)));
ok('user cannot edit someone else', (await as('a', () => q(`update public.profiles set bio='hacked' where id='${U.b}' returning id`))).length === 0);
ok('anon cannot read profiles', await as('anon', async () => { try { return (await q(`select * from public.profiles`)).length === 0; } catch { return true; } }));
ok('set_plan works and is logged', (await as('a', () => val(`select public.set_plan('pro')`))) === 'ok' && (await val(`select plan from public.profiles where id='${U.a}'`)) === 'pro');
ok('guest cannot set plan', (await as('g', () => val(`select public.set_plan('pro')`))) === 'sign_in_required');

// Companies
const coA = await as('a', () => val(`insert into public.companies (name, status, verified) values ('Alpha Ltd', 'approved', true) returning id`));
ok('new company forced to pending and unverified', (await val(`select status || '/' || verified from public.companies where id='${coA}'`)) === 'pending/false');
await blocked('owner approves own company', () => as('a', () => q(`update public.companies set status='approved' where id='${coA}'`)));
ok('other users cannot see a pending company', (await as('b', () => q(`select id from public.companies where id='${coA}'`))).length === 0);
await as('admin', () => q(`update public.companies set status='approved', verified=true where id='${coA}'`));
ok('admin approval notifies the owner', (await val(`select count(*) from public.notifications where user_id='${U.a}' and kind='business'`)) == 1);
ok('anon can read approved companies', (await as('anon', () => q(`select id from public.companies`))).length === 1);
await blocked('guest registers a company', () => as('g', () => q(`insert into public.companies (name) values ('Guest Co')`)));
const coB = await as('b', () => val(`insert into public.companies (name) values ('Beta Ltd') returning id`));
await as('admin', () => q(`update public.companies set status='approved' where id='${coB}'`));

// Posts
await blocked('post as someone else', () => as('b', () => q(`insert into public.posts (author_id, body) values ('${U.a}', 'fake')`)));
await blocked('post as a company you do not own', () => as('b', () => q(`insert into public.posts (body, company_id) values ('fake', '${coA}')`)));
const postA = await as('a', () => val(`insert into public.posts (body, company_id) values ('Hello from Alpha', '${coA}') returning id`));
ok('others cannot delete your post', (await as('b', () => q(`delete from public.posts where id='${postA}' returning id`))).length === 0);
await as('b', () => q(`insert into public.reactions (post_id, kind) values ('${postA}', 'insightful')`));
await blocked('react for someone else', () => as('b', () => q(`insert into public.reactions (post_id, user_id, kind) values ('${postA}', '${U.c}', 'like')`)));
ok('bookmarks are private', await (async () => { await as('b', () => q(`insert into public.bookmarks (post_id) values ('${postA}')`)); return (await as('a', () => q(`select * from public.bookmarks`))).length === 0; })());

// Careers: six stages
const job = await as('a', () => val(`insert into public.jobs (company_id, title, description, work_mode) values ('${coA}', 'Analyst', 'Analyse things for us', 'hybrid') returning id`));
await blocked('post a job for a company you do not own', () => as('b', () => q(`insert into public.jobs (company_id, title, description, work_mode) values ('${coA}', 'Fake', 'Fake job here', 'remote')`)));
const app = await as('b', () => val(`insert into public.applications (job_id, note, status) values ('${job}', 'Hire me', 'hired') returning id`));
ok('new application forced to applied', (await val(`select status from public.applications where id='${app}'`)) === 'applied');
ok('company owner notified of application', (await val(`select count(*) from public.notifications where user_id='${U.a}' and kind='careers'`)) == 1);
ok('applicant cannot move own stage', await (async () => { try { await as('b', () => q(`update public.applications set status='offer' where id='${app}'`)); } catch {} return (await val(`select status from public.applications where id='${app}'`)) === 'applied'; })());
ok('third person cannot see the application', (await as('c', () => q(`select id from public.applications`))).length === 0);
await as('a', () => q(`update public.applications set status='interview' where id='${app}'`));
ok('owner moves stage and applicant is told', (await val(`select status from public.applications where id='${app}'`)) === 'interview' && (await val(`select count(*) from public.notifications where user_id='${U.b}' and kind='careers'`)) == 1);
await blocked('guest applies', () => as('g', () => q(`insert into public.applications (job_id) values ('${job}')`)));

// Network and messages
await blocked('message a stranger', () => as('a', () => q(`insert into public.messages (recipient_id, body) values ('${U.b}', 'hi')`)));
const conn = await as('a', () => val(`insert into public.connections (addressee_id, status) values ('${U.b}', 'accepted') returning id`));
ok('connection starts pending', (await val(`select status from public.connections where id='${conn}'`)) === 'pending');
ok('requester cannot accept own request', await (async () => { try { await as('a', () => q(`update public.connections set status='accepted' where id='${conn}'`)); } catch {} return (await val(`select status from public.connections where id='${conn}'`)) === 'pending'; })());
await as('b', () => q(`update public.connections set status='accepted' where id='${conn}'`));
await as('a', () => q(`insert into public.messages (recipient_id, body) values ('${U.b}', 'hi b')`));
ok('third person cannot read messages', (await as('c', () => q(`select * from public.messages`))).length === 0);
await blocked('duplicate connection pair', () => as('b', () => q(`insert into public.connections (addressee_id) values ('${U.a}')`)));
await blocked('user calls notify directly', () => as('a', () => q(`select public.notify('${U.b}', 'account', 'spam', '', '')`)));
ok('notifications are private', (await as('c', () => q(`select * from public.notifications`))).length === 0);

// Wallet (simulated money)
await blocked('write wallet table directly', () => as('a', () => q(`insert into public.wallets (user_id, holder_name, balance_paise) values (auth.uid(), 'A', 99999999)`)));
ok('guest cannot open a wallet', (await as('g', () => val(`select public.wallet_open('Guest')`))) === 'sign_in_required');
await as('a', () => q(`select public.wallet_open('User A')`)); await as('b', () => q(`select public.wallet_open('User B')`));
await blocked('change balance directly', async () => { const r = await as('a', () => q(`update public.wallets set balance_paise = 99999999 where user_id = auth.uid() returning 1`)); if (!r.length) throw new Error('blocked'); });
ok('add over single limit refused', (await as('a', () => val(`select public.wallet_add(100001)`))) === 'bad_amount');
ok('negative add refused', (await as('a', () => val(`select public.wallet_add(-5)`))) === 'bad_amount');
ok('add 50,000 ok', (await as('a', () => val(`select public.wallet_add(50000)`))) === 'ok');
ok('send to yourself refused', (await as('a', () => val(`select public.wallet_send('user_a', 10, '')`))) === 'not_yourself');
ok('send more than balance refused', (await as('a', () => val(`select public.wallet_send('user_b', 60000, '')`))) === 'not_enough');
ok('send 12,500 ok', (await as('a', () => val(`select public.wallet_send('user_b', 12500, 'rent')`))) === 'ok');
ok('balances exact after send', (await val(`select string_agg(balance_paise::text, ',' order by holder_name) from public.wallets`)) === '3750000,1250000');
ok('ledger matches balances', (await val(`select bool_and(w.balance_paise = (select coalesce(sum(amount_paise),0) from public.wallet_entries e where e.user_id = w.user_id)) from public.wallets w`)) === true);
ok('other people cannot read your wallet', (await as('c', () => q(`select * from public.wallets`))).length === 0 && (await as('b', () => q(`select * from public.wallet_entries where user_id='${U.a}'`))).length === 0);
ok('withdraw more than balance refused', (await as('b', () => val(`select public.wallet_withdraw(20000)`))) === 'not_enough');
ok('monthly add limit enforced', await as('a', async () => { for (let i = 0; i < 9; i++) await q(`select public.wallet_add(50000)`); return (await val(`select public.wallet_add(100000)`)) === 'month_limit'; }));
ok('receiver told about money', (await val(`select count(*) from public.notifications where user_id='${U.b}' and kind='finance'`)) == 1);

// Personal finance records
await as('a', () => q(`insert into public.investments (name, amount, invested_on) values ('Alpha seed', 100000, '2026-01-01')`));
ok('investments are private', (await as('b', () => q(`select * from public.investments`))).length === 0);
await blocked('add valuation to someone else', () => as('b', async () => { const id = await val(`select gen_random_uuid()`); await q(`insert into public.valuations (investment_id, valued_on, value) values ((select id from public.investments limit 1), '2026-06-01', 1)`); }));
await blocked('bad watchlist symbol', () => as('a', () => q(`insert into public.watchlist (symbol) values ('drop table')`)));

// Capital, marketplace, partnerships
const camp = await as('a', () => val(`insert into public.campaigns (company_id, title, target_rupees, closes_on) values ('${coA}', 'Seed round', 5000000, '2027-03-01') returning id`));
await as('b', () => q(`select public.wallet_add(100000)`));
ok('pledge holds demo money', (await as('b', () => val(`select public.pledge_campaign('${camp}', 25000, 'in')`))) === 'ok');
ok('other investors cannot see who pledged', (await as('c', () => q(`select * from public.campaign_interests`))).length === 0);
ok('company sees interest; progress adds up', (await as('a', () => q(`select * from public.campaign_interests`))).length === 1 && (await as('c', () => val(`select interested from public.campaign_progress('${camp}')`))) == 25000);
const listing = await as('a', () => val(`insert into public.listings (company_id, title) values ('${coA}', 'Bookkeeping') returning id`));
const enq = await as('b', () => val(`insert into public.enquiries (listing_id, message, reply) values ('${listing}', 'Price?', 'self reply') returning id`));
ok('enquiry reply cannot be faked by asker', (await val(`select reply from public.enquiries where id='${enq}'`)) === '');
ok('asker cannot write the reply', (await as('b', () => q(`update public.enquiries set reply='x' where id='${enq}' returning id`))).length === 0);
const part = await as('a', () => val(`insert into public.partnerships (from_company, to_company, title) values ('${coA}', '${coB}', 'Co-marketing') returning id`));
await blocked('sender accepts own partnership', () => as('a', () => q(`update public.partnerships set status='accepted' where id='${part}'`)));
await as('b', () => q(`update public.partnerships set status='accepted' where id='${part}'`));
ok('receiver accepts partnership', (await val(`select status from public.partnerships where id='${part}'`)) === 'accepted');

// Events and communities
const ev = await as('a', () => val(`insert into public.events (title, starts_at, capacity) values ('Meetup', now() + interval '2 days', 1) returning id`));
ok('book a free place', (await as('b', () => val(`select public.book_event('${ev}')`))) === 'ok');
ok('register for a full event', (await as('c', () => val(`select public.book_event('${ev}')`))) === 'event_full');
const com = await as('a', () => val(`insert into public.communities (name) values ('Founders Circle') returning id`));
await blocked('post in a community without joining', () => as('b', () => q(`insert into public.threads (community_id, body) values ('${com}', 'hi')`)));

// Learning, support, AI
await as('a', () => q(`insert into public.course_progress (course_id, done_lessons) values ('pitching', 99)`));
ok('course progress capped and completed', (await val(`select done_lessons || '/' || (completed_at is not null) from public.course_progress`)) === '5/true');
ok('ai quota stops at 20', await as('c', async () => { let n = 0; for (let i = 0; i < 25; i++) if (await val(`select public.use_ai_quota()`)) n++; return n === 20; }));
ok('guest gets no posters', (await as('g', () => val(`select public.use_poster_quota()`))) === 'sign_in_required');
const t = await as('b', () => val(`insert into public.support_tickets (kind, message, status) values ('problem', 'Something broke', 'closed') returning id`));
ok('ticket forced open', (await val(`select status from public.support_tickets where id='${t}'`)) === 'open');
ok('other people cannot read tickets', (await as('c', () => q(`select * from public.support_tickets`))).length === 0);


// Safety: guests, rate limits, blocking
await blocked('guest posts', () => as('g', () => q(`insert into public.posts (body) values ('hello')`)));
await blocked('guest comments', () => as('g', () => q(`insert into public.comments (post_id, body) values ((select id from public.posts limit 1), 'hi')`)));
await blocked('guest sends a connection request', () => as('g', () => q(`insert into public.connections (addressee_id) values ('${U.a}')`)));
ok('guest can still read posts', await as('g', async () => { try { await q(`select * from public.posts`); return true; } catch { return false; } }));
ok('21st post in an hour is stopped', await as('c', async () => { let n = 0; for (let i = 0; i < 25; i++) { try { await q(`insert into public.posts (body) values ('spam ${i}')`); n++; } catch (e) { if (!/rate_limited/.test(String(e.message))) return false; } } return n === 20; }));
ok('admin is not rate limited', await as('admin', async () => { for (let i = 0; i < 25; i++) await q(`insert into public.posts (body) values ('admin ${i}')`); return true; }));
const bp = await as('b', () => val(`insert into public.posts (body) values ('from B') returning id`));
ok('A sees B post before blocking', (await as('a', () => q(`select id from public.posts where id='${bp}'`))).length === 1);
await as('a', () => q(`insert into public.blocks (blocked_id) values ('${U.b}')`));
ok('A no longer sees B post after blocking', (await as('a', () => q(`select id from public.posts where id='${bp}'`))).length === 0);
ok('C still sees B post', (await as('c', () => q(`select id from public.posts where id='${bp}'`))).length === 1);
await blocked('B sends A a connection request across a block', () => as('b', () => q(`insert into public.connections (addressee_id) values ('${U.a}')`)));
await blocked('B messages A across a block', () => as('b', () => q(`insert into public.messages (recipient_id, body) values ('${U.a}', 'hey')`)));
ok('others cannot see A blocks', (await as('c', () => q(`select * from public.blocks`))).length === 0);
await blocked('block yourself', () => as('a', () => q(`insert into public.blocks (blocked_id) values ('${U.a}')`)));
ok('A can unblock', (await as('a', () => q(`delete from public.blocks where blocked_id='${U.b}' returning blocked_id`))).length === 1);


// Founder operations: CRM, ledger, invoices
const ct = await as('a', () => val(`insert into public.crm_contacts (company_id, name, value_rupees) values ('${coA}', 'Acme Buyer', 50000) returning id`));
ok('owner adds a CRM contact', !!ct);
ok('other users cannot read contacts', (await as('b', () => q(`select id from public.crm_contacts`))).length === 0);
ok('anon cannot read contacts', await as('anon', async () => { try { return (await q(`select * from public.crm_contacts`)).length === 0; } catch { return true; } }));
await blocked('add a contact to a company you do not own', () => as('b', () => q(`insert into public.crm_contacts (company_id, name) values ('${coA}', 'x')`)));
await blocked('bad stage', () => as('a', () => q(`update public.crm_contacts set stage='ceo' where id='${ct}'`)));
await blocked('negative deal value', () => as('a', () => q(`update public.crm_contacts set value_rupees=-1 where id='${ct}'`)));
ok('other user cannot edit a contact', (await as('b', () => q(`update public.crm_contacts set name='pwn' where id='${ct}' returning id`))).length === 0);
ok('other user cannot delete a contact', (await as('b', () => q(`delete from public.crm_contacts where id='${ct}' returning id`))).length === 0);
await blocked('move a contact to another company', () => as('a', () => q(`update public.crm_contacts set company_id='${coB}' where id='${ct}'`)));
await as('a', () => q(`insert into public.ledger (company_id, kind, amount_rupees, category) values ('${coA}', 'expense', 1200, 'Rent')`));
await blocked('zero amount entry', () => as('a', () => q(`insert into public.ledger (company_id, kind, amount_rupees) values ('${coA}', 'income', 0)`)));
await blocked('ledger entry in a company you do not own', () => as('b', () => q(`insert into public.ledger (company_id, kind, amount_rupees) values ('${coA}', 'income', 5)`)));
await blocked('ledger entry authored as someone else', () => as('a', () => q(`insert into public.ledger (company_id, kind, amount_rupees, created_by) values ('${coA}', 'income', 5, '${U.b}')`)));
await blocked('guest writes to ledger', () => as('g', () => q(`insert into public.ledger (company_id, kind, amount_rupees) values ('${coA}', 'income', 5)`)));
ok('other users cannot read the ledger', (await as('b', () => q(`select id from public.ledger`))).length === 0);
await blocked('forge an invoice-linked ledger row', () => as('a', () => q(`insert into public.ledger (company_id, kind, amount_rupees, invoice_id) values ('${coA}', 'income', 9, gen_random_uuid())`)));
const inv = await as('a', () => val(`insert into public.invoices (company_id, contact_id, number, amount_rupees, status) values ('${coA}', '${ct}', 'INV-1', 8000, 'sent') returning id`));
await blocked('duplicate invoice number', () => as('a', () => q(`insert into public.invoices (company_id, number, amount_rupees) values ('${coA}', 'INV-1', 5)`)));
await blocked('due before issued', () => as('a', () => q(`insert into public.invoices (company_id, number, amount_rupees, due_on, issued_on) values ('${coA}', 'INV-2', 5, '2020-01-01', '2020-02-01')`)));
await as('b', () => q(`insert into public.crm_contacts (company_id, name) values ('${coB}', 'Bs buyer')`));
const bContact = await val(`select id from public.crm_contacts where company_id='${coB}'`);
await blocked('invoice pointing at another company contact', () => as('a', () => q(`insert into public.invoices (company_id, contact_id, number, amount_rupees) values ('${coA}', '${bContact}', 'INV-3', 5)`)));
ok('other users cannot read invoices', (await as('b', () => q(`select id from public.invoices`))).length === 0);
ok('sent invoice counts as receivable', (await as('a', () => val(`select (public.company_books('${coA}') ->> 'receivable')::numeric`))) == 8000);
await as('a', () => q(`update public.invoices set status='paid' where id='${inv}'`));
ok('paying an invoice records income once', (await val(`select count(*) from public.ledger where invoice_id='${inv}'`)) == 1);
await blocked('reopen a paid invoice', () => as('a', () => q(`update public.invoices set status='sent' where id='${inv}'`)));
await blocked('change a paid invoice amount', () => as('a', () => q(`update public.invoices set amount_rupees=1 where id='${inv}'`)));
ok('invoice-linked ledger row cannot be deleted', (await as('a', () => q(`delete from public.ledger where invoice_id='${inv}' returning id`))).length === 0);
ok('books add up (income 8000, expense 1200)', await as('a', async () => { const b = JSON.parse(JSON.stringify(await val(`select public.company_books('${coA}')`))); return Number(b.income) === 8000 && Number(b.expense) === 1200; }));
ok('books of another company are empty for a stranger', await as('b', async () => { const b = await val(`select public.company_books('${coA}')`); return Number(b.income) === 0 && Number(b.expense) === 0; }));
ok('only draft invoices can be deleted', await as('a', async () => { await q(`insert into public.invoices (company_id, number, amount_rupees, status) values ('${coA}', 'INV-S', 5, 'sent')`); return (await q(`delete from public.invoices where number='INV-S' returning id`)).length === 0; }));


// Projects, tasks, deals
const pj = await as('a', () => val(`insert into public.projects (company_id, name) values ('${coA}', 'Launch v1') returning id`));
const tk = await as('a', () => val(`insert into public.tasks (company_id, project_id, title) values ('${coA}', '${pj}', 'Write spec') returning id`));
ok('owner creates project and task', !!pj && !!tk);
ok('strangers cannot read projects', (await as('b', () => q(`select id from public.projects`))).length === 0);
ok('strangers cannot read tasks', (await as('b', () => q(`select id from public.tasks`))).length === 0);
await blocked('task in a company you do not own', () => as('b', () => q(`insert into public.tasks (company_id, title) values ('${coA}', 'x')`)));
await blocked('project in a company you do not own', () => as('b', () => q(`insert into public.projects (company_id, name) values ('${coA}', 'x')`)));
await blocked('task pointing at another company project', () => as('b', () => q(`insert into public.tasks (company_id, project_id, title) values ('${coB}', '${pj}', 'x')`)));
await blocked('bad task status', () => as('a', () => q(`update public.tasks set status='finished' where id='${tk}'`)));
await blocked('move task to another company', () => as('a', () => q(`update public.tasks set company_id='${coB}' where id='${tk}'`)));
ok('stranger cannot edit a task', (await as('b', () => q(`update public.tasks set title='pwn' where id='${tk}' returning id`))).length === 0);
ok('stranger cannot delete a project', (await as('b', () => q(`delete from public.projects where id='${pj}' returning id`))).length === 0);
await blocked('guest creates a task', () => as('g', () => q(`insert into public.tasks (company_id, title) values ('${coA}', 'x')`)));
await as('a', () => q(`update public.tasks set status='done' where id='${tk}'`));
ok('owner moves task to done', (await val(`select status from public.tasks where id='${tk}'`)) === 'done');
await as('a', () => q(`delete from public.projects where id='${pj}'`));
ok('deleting a project removes its tasks', (await val(`select count(*) from public.tasks where id='${tk}'`)) == 0);

const dl = await as('a', () => val(`insert into public.deals (name, sector, ticket_rupees, conviction) values ('Zeta Robotics', 'Robotics', 500000, 4) returning id`));
ok('investor creates a deal', !!dl);
ok('deals are private', (await as('b', () => q(`select id from public.deals`))).length === 0);
await blocked('create a deal as someone else', () => as('b', () => q(`insert into public.deals (user_id, name) values ('${U.a}', 'x')`)));
await blocked('guest creates a deal', () => as('g', () => q(`insert into public.deals (name) values ('x')`)));
await blocked('conviction out of range', () => as('a', () => q(`update public.deals set conviction=9 where id='${dl}'`)));
await blocked('bad deal stage', () => as('a', () => q(`update public.deals set stage='won' where id='${dl}'`)));
await blocked('negative ticket', () => as('a', () => q(`update public.deals set ticket_rupees=-5 where id='${dl}'`)));
await blocked('hand a deal to another user', () => as('a', () => q(`update public.deals set user_id='${U.b}' where id='${dl}'`)));
ok('stranger cannot edit or delete a deal', (await as('b', () => q(`update public.deals set name='pwn' where id='${dl}' returning id`))).length === 0 && (await as('b', () => q(`delete from public.deals where id='${dl}' returning id`))).length === 0);
const ck = await as('a', () => val(`insert into public.deal_checks (deal_id, label) values ('${dl}', 'Review cap table') returning id`));
ok('owner adds a diligence check', !!ck);
await blocked('check on someone else deal', () => as('b', () => q(`insert into public.deal_checks (deal_id, label) values ('${dl}', 'x')`)));
ok('checks are private', (await as('b', () => q(`select id from public.deal_checks`))).length === 0);
await as('a', () => q(`update public.deal_checks set done=true where id='${ck}'`));
ok('owner ticks a check', (await val(`select done from public.deal_checks where id='${ck}'`)) === true);
await as('a', () => q(`delete from public.deals where id='${dl}'`));
ok('deleting a deal removes its checks', (await val(`select count(*) from public.deal_checks`)) == 0);


// Cap table, legal register, investor profiles
const ch = await as('a', () => val(`insert into public.cap_holders (company_id, name, kind, shares) values ('${coA}', 'Founder A', 'founder', 600000) returning id`));
await as('a', () => q(`insert into public.cap_holders (company_id, name, kind, shares) values ('${coA}', 'Angel', 'investor', 400000)`));
ok('owner builds a cap table', (await as('a', () => q(`select id from public.cap_holders`))).length === 2);
ok('strangers cannot read the cap table', (await as('b', () => q(`select id from public.cap_holders`))).length === 0);
ok('anon cannot read the cap table', await as('anon', async () => { try { return (await q(`select * from public.cap_holders`)).length === 0; } catch { return true; } }));
await blocked('holder in a company you do not own', () => as('b', () => q(`insert into public.cap_holders (company_id, name, shares) values ('${coA}', 'x', 1)`)));
await blocked('zero shares', () => as('a', () => q(`insert into public.cap_holders (company_id, name, shares) values ('${coA}', 'x', 0)`)));
await blocked('bad holder kind', () => as('a', () => q(`update public.cap_holders set kind='king' where id='${ch}'`)));
await blocked('move a holder to another company', () => as('a', () => q(`update public.cap_holders set company_id='${coB}' where id='${ch}'`)));
ok('stranger cannot edit or delete a holder', (await as('b', () => q(`update public.cap_holders set shares=1 where id='${ch}' returning id`))).length === 0 && (await as('b', () => q(`delete from public.cap_holders where id='${ch}' returning id`))).length === 0);
await blocked('guest adds a holder', () => as('g', () => q(`insert into public.cap_holders (company_id, name, shares) values ('${coA}', 'x', 5)`)));
const lg = await as('a', () => val(`insert into public.legal_items (company_id, title, kind, renews_on) values ('${coA}', 'Office lease', 'contract', '2027-03-01') returning id`));
ok('owner adds a legal item', !!lg);
ok('strangers cannot read legal items', (await as('b', () => q(`select id from public.legal_items`))).length === 0);
await blocked('legal item in a company you do not own', () => as('b', () => q(`insert into public.legal_items (company_id, title) values ('${coA}', 'x')`)));
await blocked('bad legal kind', () => as('a', () => q(`update public.legal_items set kind='magic' where id='${lg}'`)));
await blocked('move a legal item', () => as('a', () => q(`update public.legal_items set company_id='${coB}' where id='${lg}'`)));
ok('stranger cannot edit a legal item', (await as('b', () => q(`update public.legal_items set title='pwn' where id='${lg}' returning id`))).length === 0);

await as('a', () => q(`insert into public.investor_profiles (thesis, sectors, ticket_min, ticket_max) values ('Climate and robotics', 'Climate, Robotics', 100000, 500000)`));
ok('investor profile is hidden by default', (await as('b', () => q(`select user_id from public.investor_profiles`))).length === 0);
ok('owner sees own profile', (await as('a', () => q(`select user_id from public.investor_profiles`))).length === 1);
ok('anon cannot read investor profiles', await as('anon', async () => { try { return (await q(`select * from public.investor_profiles`)).length === 0; } catch { return true; } }));
await as('a', () => q(`update public.investor_profiles set visible=true where user_id=auth.uid()`));
ok('visible profile can be read by others', (await as('b', () => q(`select user_id from public.investor_profiles`))).length === 1);
await blocked('create a profile for someone else', () => as('b', () => q(`insert into public.investor_profiles (user_id) values ('${U.c}')`)));
await blocked('ticket max below min', () => as('a', () => q(`update public.investor_profiles set ticket_max=1 where user_id=auth.uid()`)));
ok('others cannot edit a profile', (await as('b', () => q(`update public.investor_profiles set thesis='pwn' where user_id='${U.a}' returning user_id`))).length === 0);
ok('others cannot delete a profile', (await as('b', () => q(`delete from public.investor_profiles where user_id='${U.a}' returning user_id`))).length === 0);
await blocked('guest creates a profile', () => as('g', () => q(`insert into public.investor_profiles (user_id) values ('${U.g}')`)));
await as('b', () => q(`insert into public.blocks (blocked_id) values ('${U.a}')`));
ok('a blocked investor is hidden from the blocker', (await as('b', () => q(`select user_id from public.investor_profiles`))).length === 0);
await as('b', () => q(`delete from public.blocks where blocked_id='${U.a}'`));


// Investor updates and the document centre
const up = await as('a', () => val(`insert into public.company_updates (company_id, title, body, income_rupees, expense_rupees) values ('${coA}', 'Q4 update', 'We shipped.', 8000, 1200) returning id`));
ok('owner posts an update', !!up);
ok('interested investor reads the update', (await as('b', () => q(`select id from public.company_updates`))).length === 1);
ok('a stranger without interest cannot read updates', (await as('c', () => q(`select id from public.company_updates`))).length === 0);
ok('anon cannot read updates', await as('anon', async () => { try { return (await q(`select * from public.company_updates`)).length === 0; } catch { return true; } }));
await blocked('post an update for a company you do not own', () => as('b', () => q(`insert into public.company_updates (company_id, title) values ('${coA}', 'fake news')`)));
await blocked('guest posts an update', () => as('g', () => q(`insert into public.company_updates (company_id, title) values ('${coA}', 'fake news')`)));
await blocked('negative financial snapshot', () => as('a', () => q(`update public.company_updates set income_rupees=-1 where id='${up}'`)));
ok('an investor cannot edit or delete an update', (await as('b', () => q(`update public.company_updates set title='pwn' where id='${up}' returning id`))).length === 0 && (await as('b', () => q(`delete from public.company_updates where id='${up}' returning id`))).length === 0);
await blocked('move an update to another company', () => as('a', () => q(`update public.company_updates set company_id='${coB}' where id='${up}'`)));

const fpath = `${U.a}/${'1'.repeat(8)}-plan.pdf`, spath = `${U.a}/${'2'.repeat(8)}-deck.pdf`;
await as('a', () => q(`insert into storage.objects (bucket_id, name) values ('private-docs', '${fpath}'), ('private-docs', '${spath}')`));
const d1 = await as('a', () => val(`insert into public.documents (company_id, title, kind, path, size_bytes) values ('${coA}', 'Business plan', 'financial', '${fpath}', 1000) returning id`));
const d2 = await as('a', () => val(`insert into public.documents (company_id, title, kind, path, size_bytes, shared) values ('${coA}', 'Pitch deck', 'pitch', '${spath}', 2000, true) returning id`));
ok('owner sees both documents', (await as('a', () => q(`select id from public.documents`))).length === 2);
ok('interested investor sees only the shared document', await as('b', async () => { const r = await q(`select id from public.documents`); return r.length === 1 && r[0].id === d2; }));
ok('stranger sees no documents', (await as('c', () => q(`select id from public.documents`))).length === 0);
ok('interested investor can read the shared file', await as('b', async () => (await q(`select name from storage.objects where bucket_id='private-docs'`)).map((x) => x.name).join() === spath));
ok('stranger cannot read any private file', (await as('c', () => q(`select name from storage.objects where bucket_id='private-docs'`))).length === 0);
ok('owner reads both files', (await as('a', () => q(`select name from storage.objects where bucket_id='private-docs'`))).length === 2);
await as('a', () => q(`update public.documents set shared=false where id='${d2}'`));
ok('unsharing hides the file again', (await as('b', () => q(`select name from storage.objects where bucket_id='private-docs'`))).length === 0);
await blocked('document in a company you do not own', () => as('b', () => q(`insert into public.documents (company_id, title, path, size_bytes) values ('${coA}', 'x', '${U.b}/xxxxxxxx-x.pdf', 5)`)));
await blocked('document pointing into someone else folder', () => as('a', () => q(`insert into public.documents (company_id, title, path, size_bytes) values ('${coA}', 'x', '${U.b}/xxxxxxxx-x.pdf', 5)`)));
await blocked('file bigger than 10 MB', () => as('a', () => q(`insert into public.documents (company_id, title, path, size_bytes) values ('${coA}', 'x', '${U.a}/xxxxxxxx-big.pdf', 10485761)`)));
await blocked('repoint a document at another path', () => as('a', () => q(`update public.documents set path='${U.b}/zzzzzzzz-y.pdf' where id='${d1}'`)));
ok('investor cannot edit or delete a document', (await as('b', () => q(`update public.documents set shared=true where id='${d1}' returning id`))).length === 0 && (await as('b', () => q(`delete from public.documents where id='${d1}' returning id`))).length === 0);
await blocked('upload a private file into another folder', () => as('b', () => q(`insert into storage.objects (bucket_id, name) values ('private-docs', '${U.a}/hack.pdf')`)));
await blocked('guest uploads a private file', () => as('g', () => q(`insert into storage.objects (bucket_id, name) values ('private-docs', '${U.g}/x.pdf')`)));
ok('private bucket is not public', (await val(`select public from storage.buckets where id='private-docs'`)) === false);
ok('other users cannot delete a private file', (await as('b', () => q(`delete from storage.objects where bucket_id='private-docs' and name='${fpath}' returning id`))).length === 0);


// Account type and KYC
await as('a', () => q(`update public.profiles set account_type='founder' where id=auth.uid()`));
ok('user picks their account type', (await val(`select account_type from public.profiles where id='${U.a}'`)) === 'founder');
await blocked('unknown account type', () => as('a', () => q(`update public.profiles set account_type='admin' where id=auth.uid()`)));
await blocked('user sets own KYC badge', () => as('a', () => q(`update public.profiles set kyc_verified=true where id=auth.uid()`)));
const kpath = `${U.a}/kyc-1234-id.jpg`, kpath2 = `${U.a}/kyc-5678-id.pdf`, apath = `${U.admin}/kyc-9999-id.jpg`;
await as('a', () => q(`insert into storage.objects (bucket_id, name) values ('private-docs', '${kpath}'), ('private-docs', '${kpath2}')`));
await blocked('KYC under 18', () => as('a', () => q(`insert into public.kyc_requests (legal_name, dob, id_type, doc_path) values ('Aarav Menon', current_date - interval '17 years', 'pan', '${kpath}')`)));
await blocked('KYC file in someone else folder', () => as('a', () => q(`insert into public.kyc_requests (legal_name, dob, id_type, doc_path) values ('Aarav Menon', '1995-05-01', 'pan', '${U.b}/kyc-x.jpg')`)));
await blocked('KYC with an unknown ID type', () => as('a', () => q(`insert into public.kyc_requests (legal_name, dob, id_type, doc_path) values ('Aarav Menon', '1995-05-01', 'aadhaar', '${kpath}')`)));
await blocked('guest submits KYC', () => as('g', () => q(`insert into public.kyc_requests (legal_name, dob, id_type, doc_path) values ('Guest', '1990-01-01', 'pan', '${U.g}/kyc-x.jpg')`)));
await as('a', () => q(`insert into public.kyc_requests (legal_name, dob, id_type, doc_path, status) values ('  Aarav Menon ', '1995-05-01', 'pan', '${kpath}', 'approved')`));
ok('KYC always starts pending', (await val(`select status from public.kyc_requests where user_id='${U.a}'`)) === 'pending' && (await val(`select kyc_verified from public.profiles where id='${U.a}'`)) === false);
ok('owner cannot approve own KYC', (await as('a', async () => { await q(`update public.kyc_requests set status='approved' where user_id=auth.uid()`); return val(`select status from public.kyc_requests where user_id=auth.uid()`); })) === 'pending');
ok('others cannot see KYC', (await as('b', () => q(`select * from public.kyc_requests`))).length === 0);
ok('others cannot open the KYC file', (await as('b', () => q(`select name from storage.objects where name='${kpath}'`))).length === 0);
ok('anon cannot see KYC', await as('anon', async () => { try { return (await q(`select * from public.kyc_requests`)).length === 0; } catch { return true; } }));
ok('another user cannot review KYC', (await as('b', () => q(`update public.kyc_requests set status='approved' where user_id='${U.a}' returning user_id`))).length === 0);
ok('admin sees the KYC and opens its file', (await as('admin', () => q(`select * from public.kyc_requests`))).length === 1 && (await as('admin', () => q(`select name from storage.objects where name='${kpath}'`))).length === 1);
ok('admin cannot open other private files', (await as('admin', () => q(`select name from storage.objects where name='${kpath2}'`))).length === 0);
await blocked('reviewer edits the submitted details', () => as('admin', () => q(`update public.kyc_requests set legal_name='Someone Else' where user_id='${U.a}'`)));
await as('admin', () => q(`update public.kyc_requests set status='approved' where user_id='${U.a}'`));
ok('approval sets the badge and records the reviewer', (await val(`select kyc_verified from public.profiles where id='${U.a}'`)) === true && (await val(`select reviewed_by from public.kyc_requests where user_id='${U.a}'`)) === U.admin);
ok('approval notifies the person', (await val(`select count(*) from public.notifications where user_id='${U.a}' and title like 'Your KYC%'`)) == 1);
ok('approved KYC cannot be edited or withdrawn by the owner', (await as('a', () => q(`update public.kyc_requests set legal_name='X Y' where user_id=auth.uid() returning user_id`))).length === 0 && (await as('a', () => q(`delete from public.kyc_requests where user_id=auth.uid() returning user_id`))).length === 0);
await as('admin', () => q(`update public.kyc_requests set status='rejected', review_note='Photo is blurry' where user_id='${U.a}'`));
ok('rejection removes the badge', (await val(`select kyc_verified from public.profiles where id='${U.a}'`)) === false);
await as('a', () => q(`update public.kyc_requests set doc_path='${kpath2}', review_note='ignore me' where user_id=auth.uid()`));
ok('resubmitting goes back to pending and clears the note', await as('a', async () => { const r = (await q(`select status, review_note, reviewed_by from public.kyc_requests where user_id=auth.uid()`))[0]; return r.status === 'pending' && r.review_note === '' && r.reviewed_by === null; }));
await as('admin', () => q(`insert into storage.objects (bucket_id, name) values ('private-docs', '${apath}')`));
await as('admin', () => q(`insert into public.kyc_requests (legal_name, dob, id_type, doc_path) values ('Admin Person', '1990-01-01', 'passport', '${apath}')`));
await as('admin', () => q(`update public.kyc_requests set status='approved' where user_id=auth.uid()`));
ok('an admin cannot approve their own KYC', (await val(`select status from public.kyc_requests where user_id='${U.admin}'`)) === 'pending' && (await val(`select kyc_verified from public.profiles where id='${U.admin}'`)) === false);


// DEDRO Special meetups, event recaps, ideas, enquiries
await blocked('member creates a DEDRO meetup', () => as('a', () => q(`insert into public.events (title, starts_at, kind) values ('Fake DEDRO meetup', now() + interval '3 days', 'meetup')`)));
const ev2 = await as('a', () => val(`insert into public.events (title, starts_at) values ('My pitch night', now() + interval '3 days') returning id`));
await blocked('member turns their event into a DEDRO meetup', () => as('a', () => q(`update public.events set kind='meetup' where id='${ev2}'`)));
await blocked('event photo from someone else folder', () => as('a', () => q(`update public.events set cover_path='${U.b}/photo.jpg' where id='${ev2}'`)));
await blocked('recording link that is not https', () => as('a', () => q(`update public.events set recording_url='http://x.test/v' where id='${ev2}'`)));
await as('a', () => q(`update public.events set recap='Great night', recording_url='https://video.test/r1', cover_path='${U.a}/meet.jpg' where id='${ev2}'`));
ok('host adds recap, recording and photo', (await val(`select recap from public.events where id='${ev2}'`)) === 'Great night');
const mt = await as('admin', () => val(`insert into public.events (title, starts_at, kind, venue) values ('DEDRO Founder Meetup #1', now() + interval '10 days', 'meetup', 'Bengaluru') returning id`));
ok('admin creates a DEDRO meetup', !!mt);
ok('another user cannot edit the meetup', (await as('b', () => q(`update public.events set title='Hacked' where id='${mt}' returning id`))).length === 0);
ok('book the meetup', (await as('b', () => val(`select public.book_event('${mt}')`))) === 'ok');
ok('member registers for the meetup', (await as('b', () => q(`select * from public.registrations where event_id='${mt}'`))).length === 1);
ok('guest registers for an event', (await as('g', () => val(`select public.book_event('${mt}')`))) === 'sign_in_required');
await blocked('direct insert into registrations', () => as('c', () => q(`insert into public.registrations (event_id) values ('${mt}')`)));

const idea1 = await as('a', () => val(`insert into public.ideas (title, problem, solution, category, needs, status) values ('Cafe club app', 'Members cannot find quiet work cafes', 'An app that lists cafes by quiet hours', 'Consumer', '{Mentorship,Funding}', 'shortlisted') returning id`));
ok('new ideas always start open', (await val(`select status from public.ideas where id='${idea1}'`)) === 'open');
await blocked('idea with a too-short problem', () => as('a', () => q(`insert into public.ideas (title, problem, solution) values ('Short one', 'tiny', 'Something long enough here')`)));
await blocked('guest pitches an idea', () => as('g', () => q(`insert into public.ideas (title, problem, solution) values ('Guest idea x', 'A real problem statement', 'A real solution statement')`)));
await blocked('creator shortlists their own idea', () => as('a', () => q(`update public.ideas set status='shortlisted' where id='${idea1}'`)));
ok('others can read ideas', (await as('c', () => q(`select id from public.ideas`))).length === 1);
ok('others cannot edit an idea', (await as('b', () => q(`update public.ideas set title='Hacked idea' where id='${idea1}' returning id`))).length === 0);
await blocked('creator shows interest in own idea', () => as('a', () => q(`insert into public.idea_interests (idea_id) values ('${idea1}')`)));
await as('b', () => q(`insert into public.idea_interests (idea_id, note) values ('${idea1}', 'I can mentor')`));
ok('creator is notified of interest', (await val(`select count(*) from public.notifications where user_id='${U.a}' and title like 'Someone is interested%'`)) == 1);
ok('creator sees who is interested', (await as('a', () => q(`select user_id from public.idea_interests`))).length === 1);
ok('a third person cannot see who is interested', (await as('c', () => q(`select * from public.idea_interests`))).length === 0);
ok('anyone sees the interest count', Number((await as('c', () => q(`select n from public.idea_interest_counts() where idea_id='${idea1}'`)))[0].n) === 1);
await blocked('show interest on behalf of someone else', () => as('c', () => q(`insert into public.idea_interests (idea_id, user_id) values ('${idea1}', '${U.b}')`)));
await blocked('admin rewrites someone else idea', () => as('admin', () => q(`update public.ideas set title='Admin rewrote it' where id='${idea1}'`)));
await as('admin', () => q(`update public.ideas set status='shortlisted' where id='${idea1}'`));
ok('admin shortlists an idea', (await val(`select status from public.ideas where id='${idea1}'`)) === 'shortlisted');
await as('a', () => q(`update public.ideas set status='closed' where id='${idea1}'`));
await blocked('interest in a closed idea', () => as('c', () => q(`insert into public.idea_interests (idea_id) values ('${idea1}')`)));
await as('b', () => q(`insert into public.support_tickets (kind, message) values ('partnership', 'We would like to partner on meetups')`));
ok('partnership enquiry accepted', (await as('b', () => q(`select kind from public.support_tickets where kind='partnership'`))).length === 1);

// ===== Demo-money payments (tickets, pledges, Work & Earn) =====
const bal = async (u) => Number(await val(`select coalesce((select balance_paise from public.wallets where user_id='${U[u]}'), -1)`));
const inSystem = async () => Number(await val(`select (select coalesce(sum(balance_paise),0) from public.wallets) + (select coalesce(sum(paid_paise),0) from public.campaign_interests where settled='held')`));
const added = async () => Number(await val(`select coalesce(sum(amount_paise),0) from public.wallet_entries where kind in ('add','withdraw')`));
const future = (d = 10) => new Date(Date.now() + d * 86400000).toISOString();
ok('start: money in the system equals money added', (await inSystem()) === (await added()));

// Tickets
await as('c', () => q(`select public.wallet_add(1)`)).catch(() => {});   // c has no wallet yet: nothing happens
await blocked('paid event needs the host to have a wallet', () => as('c', () => q(`insert into public.events (title, starts_at, price_rupees) values ('No wallet event', '${future()}', 100)`)));
await blocked('price above the limit', () => as('a', () => q(`insert into public.events (title, starts_at, price_rupees) values ('Too dear', '${future()}', 500000)`)));
await blocked('negative price', () => as('a', () => q(`insert into public.events (title, starts_at, price_rupees) values ('Negative', '${future()}', -5)`)));
const paidEv = await as('a', () => val(`insert into public.events (title, starts_at, price_rupees, capacity) values ('Paid summit', '${future()}', 500, 2) returning id`));
await as('b', () => q(`select public.wallet_add(100000)`));
const b0 = await bal('b'), a0 = await bal('a');
ok('buy a ticket', (await as('b', () => val(`select public.book_event('${paidEv}')`))) === 'ok');
ok('buyer paid, host received', (await bal('b')) === b0 - 50000 && (await bal('a')) === a0 + 50000);
ok('ticket issued once with a code and the price', (await val(`select count(*) from public.registrations where event_id='${paidEv}' and user_id='${U.b}' and paid_paise=50000 and char_length(ticket_code)=8`)) == 1);
ok('cannot buy a second ticket', (await as('b', () => val(`select public.book_event('${paidEv}')`))) === 'already_booked' && (await bal('b')) === b0 - 50000);
ok('wallet shows ticket and ticket sale entries', (await val(`select count(*) from public.wallet_entries where kind='ticket' and user_id='${U.b}'`)) == 1 && (await val(`select count(*) from public.wallet_entries where kind='ticket_sale' and user_id='${U.a}'`)) == 1);
ok('host is told about the sale', (await val(`select count(*) from public.notifications where user_id='${U.a}' and title like 'Ticket sold%'`)) == 1);
ok('no wallet cannot buy', (await as('c', () => val(`select public.book_event('${paidEv}')`))) === 'no_wallet');
ok('guest cannot buy', (await as('g', () => val(`select public.book_event('${paidEv}')`))) === 'sign_in_required');
ok('host cannot buy own ticket', (await as('a', () => val(`select public.book_event('${paidEv}')`))) === 'own_event');
await blocked('book by direct insert (free ride)', () => as('c', () => q(`insert into public.registrations (event_id, paid_paise, ticket_code) values ('${paidEv}', 0, 'FREE1234')`)));
await as('b', () => q(`update public.registrations set paid_paise = 0, ticket_code = 'HACKED12', remind = false where event_id='${paidEv}'`));
ok('buyer cannot rewrite the ticket (reminder still changes)', (await val(`select count(*) from public.registrations where event_id='${paidEv}' and paid_paise=50000 and ticket_code <> 'HACKED12' and remind = false`)) == 1);
ok('buyer cannot cancel a paid ticket directly', (await as('b', () => q(`delete from public.registrations where event_id='${paidEv}' returning user_id`))).length === 0);
const gala = await as('a', () => val(`insert into public.events (title, starts_at, price_rupees) values ('Gala', '${future()}', 100000) returning id`));
await db.exec(`update public.wallets set balance_paise = 100 where user_id='${U.b}'`); const bSave = b0 - 50000;
ok('not enough balance', (await as('b', () => val(`select public.book_event('${gala}')`))) === 'not_enough');
await db.exec(`update public.wallets set balance_paise = ${bSave} where user_id='${U.b}'`);
const pastEv = await as('a', () => val(`insert into public.events (title, starts_at, price_rupees) values ('Old', now() - interval '1 day', 100) returning id`));
ok('past event cannot be booked', (await as('b', () => val(`select public.book_event('${pastEv}')`))) === 'event_over');
// Admin freezes b
ok('non-admin cannot freeze', (await as('a', () => val(`select public.admin_set_frozen('${U.b}', true, 'x')`))) === 'not allowed');
await blocked('non-admin lists wallets', () => as('a', () => q(`select * from public.admin_wallets()`)));
await blocked('non-admin reads another wallet history', () => as('a', () => q(`select * from public.admin_wallet_entries('${U.b}')`)));
ok('admin freezes a wallet and it is logged', (await as('admin', () => val(`select public.admin_set_frozen('${U.b}', true, 'Demo review')`))) === 'ok' && (await val(`select count(*) from public.admin_log where action='freeze_wallet'`)) == 1);
ok('user is told', (await val(`select count(*) from public.notifications where user_id='${U.b}' and title='Your wallet was frozen'`)) == 1);
const gala2 = await as('a', () => val(`insert into public.events (title, starts_at, price_rupees) values ('Workshop', '${future()}', 100) returning id`));
ok('frozen wallet cannot buy', (await as('b', () => val(`select public.book_event('${gala2}')`))) === 'frozen');
ok('frozen wallet cannot send', (await as('b', () => val(`select public.wallet_send('user_a', 1, '')`))) === 'frozen');
ok('admin sees wallets and history', (await as('admin', () => q(`select * from public.admin_wallets()`))).length >= 2 && (await as('admin', () => q(`select * from public.admin_wallet_entries('${U.b}')`))).length >= 2);
ok('only admins read the admin log', (await as('b', () => q(`select * from public.admin_log`))).length === 0 && (await as('admin', () => q(`select * from public.admin_log`))).length >= 1);
ok('admin unfreezes', (await as('admin', () => val(`select public.admin_set_frozen('${U.b}', false, '')`))) === 'ok');
ok('unfrozen wallet buys again', (await as('b', () => val(`select public.book_event('${gala2}')`))) === 'ok');
// Capacity (2 seats on the paid summit; b has one)
await as('c', () => q(`select public.wallet_open('User C')`)); await as('c', () => q(`select public.wallet_add(10000)`));
ok('second seat sold', (await as('c', () => val(`select public.book_event('${paidEv}')`))) === 'ok');
await as('admin', () => q(`select public.wallet_open('Admin')`)); await as('admin', () => q(`select public.wallet_add(10000)`));
ok('full event refuses a paid ticket and keeps the money', await (async () => { const before = await bal('admin'); const r = await as('admin', () => val(`select public.book_event('${paidEv}')`)); return r === 'event_full' && (await bal('admin')) === before; })());
// Host cancels a future paid event: everyone is refunded
const bBefore = await bal('b'), cBefore = await bal('c');
await as('a', () => q(`delete from public.events where id='${paidEv}'`));
ok('cancelled event refunds every ticket', (await bal('b')) === bBefore + 50000 && (await bal('c')) === cBefore + 50000 && (await val(`select count(*) from public.wallet_entries where kind='refund'`)) == 2);
// Host who cannot refund cannot delete
await as('c', () => q(`select public.wallet_add(1)`));
const poor = await as('a', () => val(`insert into public.events (title, starts_at, price_rupees) values ('Poor host', '${future()}', 100) returning id`));
await as('c', () => val(`select public.book_event('${poor}')`));
const aSave = await bal('a'); await db.exec(`update public.wallets set balance_paise = 0 where user_id='${U.a}'`);
await blocked('host cannot delete when they cannot refund', () => as('a', () => q(`delete from public.events where id='${poor}'`)));
ok('tickets stay valid after the refused delete', (await val(`select count(*) from public.registrations where event_id='${poor}'`)) == 1);
await db.exec(`update public.wallets set balance_paise = ${aSave} where user_id='${U.a}'`);
await as('a', () => q(`delete from public.events where id='${poor}'`));

// Funding pledges (the earlier pledge by b of 25,000 is still held)
ok('own company cannot pledge to itself', (await as('a', () => val(`select public.pledge_campaign('${camp}', 20000, '')`))) === 'own_campaign');
ok('guest cannot pledge', (await as('g', () => val(`select public.pledge_campaign('${camp}', 20000, '')`))) === 'sign_in_required');
ok('below the minimum', (await as('c', () => val(`select public.pledge_campaign('${camp}', 5, '')`))) === 'bad_amount');
ok('cannot pledge twice', (await as('b', () => val(`select public.pledge_campaign('${camp}', 20000, '')`))) === 'already_pledged');
ok('pledging more than you have', (await as('c', () => val(`select public.pledge_campaign('${camp}', 100000000, '')`))) === 'not_enough');
ok('pledge cannot be deleted directly', (await as('b', () => q(`delete from public.campaign_interests returning user_id`))).length === 0 && (await val(`select count(*) from public.campaign_interests where user_id='${U.b}'`)) == 1);
await blocked('pledge cannot be inserted directly', () => as('c', () => q(`insert into public.campaign_interests (campaign_id, amount_rupees, paid_paise) values ('${camp}', 10000, 0)`)));
await blocked('owner closes a round by editing the status', () => as('a', () => q(`update public.campaigns set status='closed' where id='${camp}'`)));
await blocked('owner changes the target under held money', () => as('a', () => q(`update public.campaigns set target_rupees=10000 where id='${camp}'`)));
ok('only the owner closes a round', (await as('c', () => val(`select public.close_campaign('${camp}')`))) === 'not allowed');
const bP = await bal('b');
ok('withdraw refunds the held money', (await as('b', () => val(`select public.withdraw_pledge('${camp}')`))) === 'ok' && (await bal('b')) === bP + 2500000);
ok('pledge again then close below target refunds', (await as('b', () => val(`select public.pledge_campaign('${camp}', 25000, 'again')`))) === 'ok' && (await as('a', () => val(`select public.close_campaign('${camp}')`))) === 'ok_refunded' && (await bal('b')) === bP + 2500000 && (await val(`select settled from public.campaign_interests where user_id='${U.b}' and campaign_id='${camp}'`)) === 'refunded');
ok('closed round takes no pledge', (await as('c', () => val(`select public.pledge_campaign('${camp}', 20000, '')`))) === 'round_closed');
ok('refunded pledge is not counted', (await as('c', () => val(`select interested from public.campaign_progress('${camp}')`))) == 0);
const camp2 = await as('a', () => val(`insert into public.campaigns (company_id, title, target_rupees, closes_on) values ('${coA}', 'Bridge', 10000, '${new Date(Date.now() + 40 * 86400000).toISOString().slice(0, 10)}') returning id`));
const aBefore = await bal('a');
ok('pledge to a small round', (await as('b', () => val(`select public.pledge_campaign('${camp2}', 10000, '')`))) === 'ok');
ok('round that reached its target is full', (await as('c', () => val(`select public.pledge_campaign('${camp2}', 10000, '')`))) === 'round_full');
ok('closing at target pays the company', (await as('a', () => val(`select public.close_campaign('${camp2}')`))) === 'ok' && (await bal('a')) === aBefore + 1000000 && (await val(`select settled from public.campaign_interests where campaign_id='${camp2}'`)) === 'released');
ok('released money cannot be withdrawn', (await as('b', () => val(`select public.withdraw_pledge('${camp2}')`))) === 'round_closed');
const camp3 = await as('a', () => val(`insert into public.campaigns (company_id, title, target_rupees, closes_on) values ('${coA}', 'Removed', 5000000, '${new Date(Date.now() + 40 * 86400000).toISOString().slice(0, 10)}') returning id`));
const bQ = await bal('b'); await as('b', () => val(`select public.pledge_campaign('${camp3}', 10000, '')`));
await as('a', () => q(`delete from public.campaigns where id='${camp3}'`));
ok('removing a round refunds what is held', (await bal('b')) === bQ);
const campOld = await as('a', () => val(`insert into public.campaigns (company_id, title, target_rupees, closes_on) values ('${coA}', 'Late', 50000, current_date) returning id`));
await db.exec(`update public.campaigns set closes_on = current_date - 1 where id='${campOld}'`);
ok('a round past its date takes no pledge', (await as('b', () => val(`select public.pledge_campaign('${campOld}', 10000, '')`))) === 'round_closed');

// Work & Earn
ok('cannot pay someone who is not hired yet', (await as('a', () => val(`select public.pay_applicant('${app}', 1000, '')`))) === 'not_hired');
await as('a', () => q(`update public.applications set status='hired' where id='${app}'`));
ok('applicant cannot pay themselves', (await as('b', () => val(`select public.pay_applicant('${app}', 1000, '')`))) === 'not allowed');
ok('a stranger cannot pay', (await as('c', () => val(`select public.pay_applicant('${app}', 1000, '')`))) === 'not allowed');
ok('guest cannot pay', (await as('g', () => val(`select public.pay_applicant('${app}', 1000, '')`))) === 'sign_in_required');
ok('amount limits', (await as('a', () => val(`select public.pay_applicant('${app}', 500000, '')`))) === 'bad_amount' && (await as('a', () => val(`select public.pay_applicant('${app}', 0, '')`))) === 'bad_amount');
const bW = await bal('b'), aW = await bal('a');
ok('company pays the hired person', (await as('a', () => val(`select public.pay_applicant('${app}', 1500, 'First month')`))) === 'ok' && (await bal('b')) === bW + 150000 && (await bal('a')) === aW - 150000);
ok('both sides see the payment; the person is told', (await as('b', () => q(`select * from public.work_payments`))).length === 1 && (await as('c', () => q(`select * from public.work_payments`))).length === 0 && (await val(`select count(*) from public.notifications where user_id='${U.b}' and title like 'You were paid%'`)) == 1);
await blocked('payment rows cannot be written directly', () => as('a', () => q(`insert into public.work_payments (application_id, payer_id, payee_id, amount_paise) values ('${app}', '${U.a}', '${U.b}', 10000)`)));
await db.exec(`insert into public.work_payments (application_id, payer_id, payee_id, amount_paise) values ('${app}', '${U.a}', '${U.b}', 9990000), ('${app}', '${U.a}', '${U.b}', 9990000), ('${app}', '${U.a}', '${U.b}', 9990000), ('${app}', '${U.a}', '${U.b}', 9990000), ('${app}', '${U.a}', '${U.b}', 9990000)`);
ok('total pay per person is capped', (await as('a', () => val(`select public.pay_applicant('${app}', 2000, '')`))) === 'pay_limit');

// Community owner moderates
const modC = await as('a', () => val(`insert into public.communities (name) values ('Moderated') returning id`));
await as('b', () => q(`insert into public.community_members (community_id) values ('${modC}')`)); await as('c', () => q(`insert into public.community_members (community_id) values ('${modC}')`));
const th = await as('b', () => val(`insert into public.threads (community_id, body) values ('${modC}', 'Spam post') returning id`));
ok('another member cannot delete it', (await as('c', () => q(`delete from public.threads where id='${th}' returning id`))).length === 0);
ok('community owner can delete a post', (await as('a', () => q(`delete from public.threads where id='${th}' returning id`))).length === 1);

// Storage warning numbers
const usage = await as('admin', () => val(`select public.admin_usage()`));
ok('admin sees storage and database use', usage && typeof usage.db_bytes === 'number' && usage.storage_limit === 1073741824 && usage.db_limit === 524288000);
await blocked('non-admin reads usage', () => as('b', () => q(`select public.admin_usage()`)));

// Guests are read-only on every table
ok('every table has the guest rule (except three)', (await val(`select count(*) from pg_tables t where schemaname='public' and tablename not in ('profiles','notifications','support_tickets') and (select count(*) from pg_policies p where p.schemaname='public' and p.tablename=t.tablename and p.policyname like 'guests are read-only%') < 3`)) == 0);
for (const [t, cols] of [['follows', `(user_id) values ('${U.a}')`], ['bookmarks', `(post_id) values (gen_random_uuid())`], ['reactions', `(post_id, kind) values (gen_random_uuid(), 'like')`], ['watchlist', `(symbol) values ('INFY')`], ['goals', `(name, target) values ('x', 1)`]]) {
  await blocked(`guest writes to ${t}`, () => as('g', () => q(`insert into public.${t} ${cols}`)));
}

// Nothing is created or destroyed: money in wallets and held equals money added minus withdrawn
ok('money is conserved after everything', (await inSystem()) === (await added()));
ok('nobody calls the internal money functions', await (async () => { for (const f of [`wallet_move('${U.a}','${U.b}',100,'x','y','z')`, `wallet_hold('${U.a}',100,'x','y','z')`, `wallet_credit('${U.a}',100,'x','y','z')`]) { try { await as('a', () => q(`select public.${f}`)); return false; } catch {} } return true; })());

// ===== 100 people at once: last 10 seats, money must stay exact =====
{
  const N = 100, ids = Array.from({ length: N }, (_, i) => `00000000-0000-0000-0001-${String(i).padStart(12, '0')}`);
  for (const id of ids) await db.query(`insert into auth.users (id, email, raw_user_meta_data) values ($1, $2, '{}')`, [id, `load${id.slice(-4)}@x.test`]);
  await db.exec(`insert into public.wallets (user_id, balance_paise, holder_name) select id, 200000, 'Load ' || right(id::text, 4) from public.profiles where id::text like '00000000-0000-0000-0001-%'`);
  const before = await inSystem() + 0;
  const hot = await as('a', () => val(`insert into public.events (title, starts_at, price_rupees, capacity) values ('Sold-out night', '${future()}', 1000, 10) returning id`));
  const aBal = await bal('a');
  let sold = 0, full = 0;
  const results = await Promise.all(ids.map((id) => db.transaction(async (tx) => {
    await tx.exec(`set role authenticated; select set_config('request.jwt.claims', '${JSON.stringify({ sub: id, role: 'authenticated', is_anonymous: false })}', true)`);
    const r = (await tx.query(`select public.book_event('${hot}') as r`)).rows[0].r;
    await tx.exec('reset role'); return r;
  })));
  for (const r of results) { if (r === 'ok') sold++; else if (r === 'event_full') full++; }
  ok('exactly 10 of 100 got a seat, the other 90 were told it is full', sold === 10 && full === 90);
  ok('host received exactly 10 tickets of money', (await bal('a')) === aBal + 10 * 100000);
  ok('losers kept their money', (await val(`select count(*) from public.wallets where user_id::text like '00000000-0000-0000-0001-%' and balance_paise = 200000`)) == 90);
  ok('no overbooking', (await val(`select count(*) from public.registrations where event_id='${hot}'`)) == 10);
  ok('money is conserved after the rush', (await inSystem()) === before + 0);
}

// ===== Terms gate + account deletion cleanup =====
ok('terms start empty', (await val(`select terms_accepted_at is null from public.profiles where id='${U.a}'`)) === true);
await blocked('user sets terms_accepted_at directly', () => as('a', () => q(`update public.profiles set terms_accepted_at = now() where id=auth.uid()`)));
await blocked('user sets terms_version directly', () => as('a', () => q(`update public.profiles set terms_version = '1' where id=auth.uid()`)));
ok('guest cannot accept terms', (await as('g', () => val(`select public.accept_terms('2026-12')`))) === 'sign_in_required');
ok('anon cannot call accept_terms', await as('anon', async () => { try { await q(`select public.accept_terms('2026-12')`); return false; } catch { return true; } }));
ok('bad terms version refused', (await as('a', () => val(`select public.accept_terms('x; drop table')`))) === 'invalid');
ok('accept_terms works', (await as('a', () => val(`select public.accept_terms('2026-12')`))) === 'ok'
  && (await val(`select terms_version from public.profiles where id='${U.a}'`)) === '2026-12'
  && (await val(`select terms_accepted_at is not null from public.profiles where id='${U.a}'`)) === true);
await blocked('user clears terms directly after accepting', () => as('a', () => q(`update public.profiles set terms_accepted_at = null where id=auth.uid()`)));
ok('accepting terms does not unlock role or kyc', (await as('a', async () => { try { await q(`update public.profiles set kyc_verified = true where id=auth.uid()`); return false; } catch { return true; } })));

await db.query(`insert into auth.users (id, email, raw_user_meta_data) values ('00000000-0000-0000-0000-0000000000dd', 'del@x.test', '{}')`);
await db.exec(`insert into storage.objects (bucket_id, name) values ('public-media', '00000000-0000-0000-0000-0000000000dd/pic.png'), ('private-docs', '00000000-0000-0000-0000-0000000000dd/kyc/id.pdf'), ('public-media', '${U.b}/keep.png')`);
const before = await val(`select count(*) from storage.objects`);
U.dd = '00000000-0000-0000-0000-0000000000dd';
ok('delete_my_account works', (await as('dd', () => val(`select public.delete_my_account()`))) === 'ok');
ok('deleted person file records are gone', (await val(`select count(*) from storage.objects where name like '${U.dd}/%'`)) == 0);
ok('other people file records stay', (await val(`select count(*) from storage.objects`)) == before - 2);

// ===== Admin wallet reset =====
{
  const target = U.b;
  await as('b', () => q(`select public.wallet_open('Reset Target')`).catch(() => null));
  await as('b', () => val(`select public.wallet_add(5000)`)).catch(() => null);
  const have = Number(await val(`select balance_paise from public.wallets where user_id='${target}'`));
  ok('target has demo money to reset', have > 0);
  ok('normal user cannot reset', (await as('a', () => val(`select public.admin_reset_wallet('${target}', 'trying')`))) === 'not allowed');
  ok('guest cannot reset', (await as('g', () => val(`select public.admin_reset_wallet('${target}', 'trying')`))) === 'not allowed');
  ok('anon cannot call it', await as('anon', async () => { try { await q(`select public.admin_reset_wallet('${target}', 'x')`); return false; } catch { return true; } }));
  ok('reason is required', (await as('admin', () => val(`select public.admin_reset_wallet('${target}', ' ')`))) === 'reason_required');
  ok('admin cannot reset own wallet', (await as('admin', () => val(`select public.admin_reset_wallet('${U.admin}', 'self')`))) === 'own_wallet');
  await db.query(`insert into auth.users (id, email, raw_user_meta_data) values ('00000000-0000-0000-0000-0000000000f1', 'nowallet@x.test', '{}')`);
  ok('no wallet is reported', (await as('admin', () => val(`select public.admin_reset_wallet('00000000-0000-0000-0000-0000000000f1', 'no wallet here')`))) === 'no_wallet');
  const logs0 = Number(await val(`select count(*) from public.admin_log where action='reset_wallet'`));
  ok('admin reset works', (await as('admin', () => val(`select public.admin_reset_wallet('${target}', 'Stuck during demo')`))) === 'ok');
  ok('balance is now zero', Number(await val(`select balance_paise from public.wallets where user_id='${target}'`)) === 0);
  ok('reversal line written', Number(await val(`select amount_paise from public.wallet_entries where user_id='${target}' and kind='reversal' order by id desc limit 1`)) === -have);
  ok('reset is logged', Number(await val(`select count(*) from public.admin_log where action='reset_wallet'`)) === logs0 + 1);
  ok('person is notified', Number(await val(`select count(*) from public.notifications where user_id='${target}' and title='Your demo wallet was reset'`)) >= 1);
  ok('resetting a zero wallet is fine and adds no reversal', (await as('admin', () => val(`select public.admin_reset_wallet('${target}', 'Again')`))) === 'ok'
    && Number(await val(`select count(*) from public.wallet_entries where user_id='${target}' and kind='reversal' and amount_paise = -${have}`)) === 1);
}

// Storage
await blocked('upload into another person folder', () => as('b', () => q(`insert into storage.objects (bucket_id, name) values ('public-media', '${U.a}/x.png')`)));
await as('b', () => q(`insert into storage.objects (bucket_id, name) values ('public-media', '${U.b}/me.png')`));
ok('upload into own folder works', (await val(`select count(*) from storage.objects where bucket_id='public-media' and name='${U.b}/me.png'`)) == 1);

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
