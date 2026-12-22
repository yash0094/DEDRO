// DEDRO investor workspace tests (migration 0010): portfolios, cash flows, research notes, deal pipeline, notes and history.
// Run: cd supabase/tests && node workspace.mjs
import { db, U, as, q, val, S, ok, blocked, openRound } from './harness.mjs';
await db.exec(`update public.entitlements set free_limit = null, pro_limit = null, business_limit = null`);   // plan limits have their own tests (launch.mjs)

const money = (n) => Number(n);

// ---- A company (approved) and a round to attach deals to ----
const CO = await as('a', () => val(`insert into public.companies (name, industry, status, verified) values ('Orbit Labs', 'Tech', 'approved', true) returning id`));
await as('admin', () => q(`update public.companies set status='approved', verified=true where id='${CO}'`));
const HIDDEN = await as('a', () => val(`insert into public.companies (name, industry) values ('Secret Stealth', 'Tech') returning id`)); // stays pending: only a can see it
const CAMP = await as('a', () => val(`insert into public.campaigns (company_id, title, target_rupees, closes_on) values ('${CO}', 'Seed round', 5000000, '2027-06-01') returning id`)); await openRound(CAMP);

// ---- Portfolios ----
const P1 = await as('b', () => val(`insert into public.portfolios (name, kind) values ('Long term', 'personal') returning id`));
ok('portfolio is created', !!P1);
ok('portfolio is private to its owner', (await as('c', () => q(`select id from public.portfolios`))).length === 0);
await blocked('same portfolio name twice', () => as('b', () => q(`insert into public.portfolios (name) values ('Long term')`)));
await blocked('portfolio name too short', () => as('b', () => q(`insert into public.portfolios (name) values ('x')`)));
await blocked('bad portfolio kind', () => as('b', () => q(`insert into public.portfolios (name, kind) values ('Odd', 'hedge')`)));
await blocked('guest cannot create a portfolio', () => as('g', () => q(`insert into public.portfolios (name) values ('Guest')`)));
await blocked('create a portfolio for someone else', () => as('b', () => q(`insert into public.portfolios (user_id, name) values ('${U.c}', 'Stolen')`)));
await blocked('hand a portfolio to someone else', () => as('b', () => q(`update public.portfolios set user_id='${U.c}' where id='${P1}'`)));
ok('stranger cannot edit or delete a portfolio', (await as('c', () => q(`update public.portfolios set name='pwn' where id='${P1}' returning id`))).length === 0 && (await as('c', () => q(`delete from public.portfolios where id='${P1}' returning id`))).length === 0);
ok('a valid target mix is saved', (await as('b', () => q(`update public.portfolios set targets='{"Equity":60,"Bonds":30,"Mutual fund":10}' where id='${P1}' returning id`))).length === 1);
await blocked('target mix over 100 percent', () => as('b', () => q(`update public.portfolios set targets='{"Equity":70,"Bonds":40}' where id='${P1}'`)));
await blocked('target mix with an unknown asset type', () => as('b', () => q(`update public.portfolios set targets='{"Crypto":10}' where id='${P1}'`)));
await blocked('target mix with a negative share', () => as('b', () => q(`update public.portfolios set targets='{"Equity":-5}' where id='${P1}'`)));
await blocked('target mix with text instead of a number', () => as('b', () => q(`update public.portfolios set targets='{"Equity":"lots"}' where id='${P1}'`)));
await blocked('target mix that is not an object', () => as('b', () => q(`update public.portfolios set targets='[1,2]' where id='${P1}'`)));
for (let i = 2; i <= 10; i++) await as('b', () => q(`insert into public.portfolios (name) values ('Extra ${i}')`));
await blocked('more than 10 portfolios', () => as('b', () => q(`insert into public.portfolios (name) values ('Eleven')`)));

// ---- Investments in a portfolio ----
const I1 = await as('b', () => val(`insert into public.investments (name, category, amount, invested_on, portfolio_id) values ('Alpha Fund', 'Mutual fund', 100000, '2026-01-10', '${P1}') returning id`));
ok('an investment can sit in my portfolio', (await val(`select portfolio_id from public.investments where id='${I1}'`)) === P1);
const PC = await as('c', () => val(`insert into public.portfolios (name) values ('Not yours') returning id`));
await blocked('put my investment in someone else\'s portfolio', () => as('b', () => q(`update public.investments set portfolio_id='${PC}' where id='${I1}'`)));
await blocked('create an investment in someone else\'s portfolio', () => as('b', () => q(`insert into public.investments (name, amount, invested_on, portfolio_id) values ('X', 10, '2026-01-01', '${PC}')`)));
const I2 = await as('b', () => val(`insert into public.investments (name, amount, invested_on) values ('Loose holding', 5000, '2026-02-01') returning id`));
ok('an investment with no portfolio is allowed', (await val(`select portfolio_id from public.investments where id='${I2}'`)) === null);

// ---- Income and cash flows ----
const F1 = await as('b', () => val(`insert into public.investment_flows (investment_id, kind, amount, flow_on) values ('${I1}', 'dividend', 2500, '2026-06-30') returning id`));
ok('a dividend is recorded', !!F1);
await as('b', () => q(`insert into public.investment_flows (investment_id, kind, amount, flow_on, note) values ('${I1}', 'contribution', 20000, '2026-07-10', 'top up')`));
await as('b', () => q(`insert into public.investment_flows (investment_id, kind, amount, flow_on) values ('${I1}', 'proceeds', 30000, '2026-09-01')`));
ok('flows total correctly', money(await val(`select sum(amount) from public.investment_flows where investment_id='${I1}'`)) === 52500);
ok('flows are private', (await as('c', () => q(`select id from public.investment_flows`))).length === 0);
await blocked('flow on someone else\'s investment', () => as('c', () => q(`insert into public.investment_flows (investment_id, kind, amount, flow_on) values ('${I1}', 'dividend', 1, '2026-08-01')`)));
await blocked('flow dated before the investment', () => as('b', () => q(`insert into public.investment_flows (investment_id, kind, amount, flow_on) values ('${I1}', 'dividend', 100, '2025-12-31')`)));
await blocked('flow dated in the future', () => as('b', () => q(`insert into public.investment_flows (investment_id, kind, amount, flow_on) values ('${I1}', 'dividend', 100, '${new Date(Date.now() + 30 * 86400000).toISOString().slice(0, 10)}')`)));
await blocked('zero amount', () => as('b', () => q(`insert into public.investment_flows (investment_id, kind, amount, flow_on) values ('${I1}', 'dividend', 0, '2026-08-01')`)));
await blocked('negative amount', () => as('b', () => q(`insert into public.investment_flows (investment_id, kind, amount, flow_on) values ('${I1}', 'dividend', -5, '2026-08-01')`)));
await blocked('unknown flow kind', () => as('b', () => q(`insert into public.investment_flows (investment_id, kind, amount, flow_on) values ('${I1}', 'bonus', 5, '2026-08-01')`)));
await blocked('guest cannot add a flow', () => as('g', () => q(`insert into public.investment_flows (investment_id, kind, amount, flow_on) values ('${I1}', 'dividend', 5, '2026-08-01')`)));
await blocked('move a flow to another investment', () => as('b', async () => { const r = await q(`update public.investment_flows set investment_id='${I2}' where id='${F1}' returning id`); if (!r.length) throw new Error('no row'); }));
ok('stranger cannot edit or delete a flow', (await as('c', () => q(`update public.investment_flows set amount=1 where id='${F1}' returning id`))).length === 0 && (await as('c', () => q(`delete from public.investment_flows where id='${F1}' returning id`))).length === 0);
await as('b', () => q(`delete from public.investments where id='${I2}'`));
ok('deleting an investment deletes its flows', (await val(`select count(*) from public.investment_flows where investment_id='${I2}'`)) == 0);
await as('b', () => q(`delete from public.portfolios where id='${P1}'`));
ok('deleting a portfolio keeps its investments, unassigned', (await val(`select portfolio_id is null from public.investments where id='${I1}'`)) === true);

// ---- Research notes ----
const N1 = await as('b', () => val(`insert into public.research_notes (title, body, kind, folder, company_id, symbol) values ('Orbit thesis', 'Strong unit economics', 'thesis', 'Mobility', '${CO}', 'ORBT') returning id`));
ok('a note is saved', !!N1);
ok('notes are private', (await as('c', () => q(`select id from public.research_notes`))).length === 0);
ok('a stranger cannot read a note by id', (await as('c', () => q(`select id from public.research_notes where id='${N1}'`))).length === 0);
await blocked('link a note to a company I cannot see', () => as('b', () => q(`insert into public.research_notes (title, company_id) values ('Peek', '${HIDDEN}')`)));
ok('the owner can link a note to their own pending company', (await as('a', () => q(`insert into public.research_notes (title, company_id) values ('Mine', '${HIDDEN}') returning id`))).length === 1);
await blocked('unknown note kind', () => as('b', () => q(`insert into public.research_notes (title, kind) values ('Odd', 'rumour')`)));
await blocked('lower-case symbol', () => as('b', () => q(`insert into public.research_notes (title, symbol) values ('Bad', 'orbt')`)));
await blocked('title too short', () => as('b', () => q(`insert into public.research_notes (title) values ('x')`)));
await blocked('guest cannot write a note', () => as('g', () => q(`insert into public.research_notes (title) values ('Guest note')`)));
await blocked('note for someone else', () => as('b', () => q(`insert into public.research_notes (user_id, title) values ('${U.c}', 'Planted')`)));
await blocked('hand a note to someone else', () => as('b', () => q(`update public.research_notes set user_id='${U.c}' where id='${N1}'`)));
ok('stranger cannot edit or delete a note', (await as('c', () => q(`update public.research_notes set title='pwn' where id='${N1}' returning id`))).length === 0 && (await as('c', () => q(`delete from public.research_notes where id='${N1}' returning id`))).length === 0);
const before = await val(`select updated_at from public.research_notes where id='${N1}'`);
await new Promise((r) => setTimeout(r, 15));
await as('b', () => q(`update public.research_notes set body='Edited' where id='${N1}'`));
ok('editing a note moves its updated time', new Date(await val(`select updated_at from public.research_notes where id='${N1}'`)) > new Date(before));

// ---- Deal pipeline ----
const D1 = await as('b', () => val(`insert into public.deals (name, sector, ticket_rupees, company_id, campaign_id) values ('Orbit Labs', 'Tech', 500000, '${CO}', '${CAMP}') returning id`));
ok('a deal can be linked to a company and a round', (await val(`select campaign_id from public.deals where id='${D1}'`)) === CAMP);
ok('a new deal starts as discovered (sourced)', (await val(`select stage from public.deals where id='${D1}'`)) === 'sourced');
await blocked('the same round cannot be added twice', () => as('b', () => q(`insert into public.deals (name, campaign_id) values ('Again', '${CAMP}')`)));
ok('another investor can add the same round to their own pipeline', (await as('c', () => q(`insert into public.deals (name, campaign_id) values ('Orbit Labs', '${CAMP}') returning id`))).length === 1);
await blocked('link a deal to a company I cannot see', () => as('b', () => q(`insert into public.deals (name, company_id) values ('Peek', '${HIDDEN}')`)));
await blocked('link a deal to a round that does not exist', () => as('b', () => q(`insert into public.deals (name, campaign_id) values ('Ghost', gen_random_uuid())`)));
for (const st of ['screening', 'reviewing', 'diligence', 'offer', 'decision', 'invested', 'passed', 'archived', 'sourced'])
  ok(`stage ${st} is allowed`, (await as('b', () => q(`update public.deals set stage='${st}' where id='${D1}' returning id`))).length === 1);
await blocked('an unknown stage is refused', () => as('b', () => q(`update public.deals set stage='won' where id='${D1}'`)));
await as('b', () => q(`update public.deals set decision='Pass for now: valuation too high', decided_on='2026-12-01' where id='${D1}'`));
ok('a decision note is saved', (await val(`select decision from public.deals where id='${D1}'`)).startsWith('Pass'));
await blocked('decision note too long', () => as('b', () => q(`update public.deals set decision='${'x'.repeat(1001)}' where id='${D1}'`)));

// History
const ev = await as('b', () => q(`select kind, from_stage, to_stage from public.deal_events where deal_id='${D1}' order by id`));
ok('the history starts with a created event', ev[0].kind === 'created' && ev[0].to_stage === 'sourced');
ok('every stage change is in the history', ev.filter((e) => e.kind === 'stage').length === 9 && ev[1].from_stage === 'sourced' && ev[1].to_stage === 'screening');
await as('b', () => q(`update public.deals set name='Orbit Labs Pvt' where id='${D1}'`));
ok('editing something else adds nothing to the history', (await as('b', () => q(`select id from public.deal_events where deal_id='${D1}'`))).length === ev.length);
ok('history is private', (await as('c', () => q(`select id from public.deal_events where deal_id='${D1}'`))).length === 0);
await blocked('nobody writes history by hand', () => as('b', () => q(`insert into public.deal_events (deal_id, user_id, kind, to_stage) values ('${D1}', '${U.b}', 'stage', 'closed')`)));
ok('nobody edits history', (await as('b', () => q(`update public.deal_events set to_stage='invested' where deal_id='${D1}' returning id`))).length === 0);
ok('nobody deletes history', (await as('b', () => q(`delete from public.deal_events where deal_id='${D1}' returning id`))).length === 0);

// Notes on a deal
const DN = await as('b', () => val(`insert into public.deal_notes (deal_id, body) values ('${D1}', 'Call with founder went well') returning id`));
ok('a deal note is saved', !!DN);
ok('deal notes are private', (await as('c', () => q(`select id from public.deal_notes`))).length === 0);
await blocked('note on someone else\'s deal', () => as('c', () => q(`insert into public.deal_notes (deal_id, body) values ('${D1}', 'sneaky')`)));
await blocked('empty deal note', () => as('b', () => q(`insert into public.deal_notes (deal_id, body) values ('${D1}', '')`)));
await blocked('guest deal note', () => as('g', () => q(`insert into public.deal_notes (deal_id, body) values ('${D1}', 'guest')`)));
ok('a deal note cannot be rewritten', (await as('b', () => q(`update public.deal_notes set body='changed' where id='${DN}' returning id`))).length === 0);
ok('stranger cannot delete a deal note', (await as('c', () => q(`delete from public.deal_notes where id='${DN}' returning id`))).length === 0);
ok('the owner can delete a deal note', (await as('b', () => q(`delete from public.deal_notes where id='${DN}' returning id`))).length === 1);

// Checklist categories
const CK = await as('b', () => val(`insert into public.deal_checks (deal_id, label, category) values ('${D1}', 'Audited accounts for 3 years', 'financial') returning id`));
ok('a checklist item can carry a due-diligence area', (await val(`select category from public.deal_checks where id='${CK}'`)) === 'financial');
ok('the area defaults to general', (await as('b', () => val(`insert into public.deal_checks (deal_id, label) values ('${D1}', 'Anything else') returning category`))) === 'general');
await blocked('unknown due-diligence area', () => as('b', () => q(`insert into public.deal_checks (deal_id, label, category) values ('${D1}', 'x', 'astrology')`)));

// ---- Investor identity ----
await as('b', () => q(`insert into public.investor_profiles (user_id, bio, experience, credentials, category) values ('${U.b}', 'Angel since 2019', '12 years in fintech', 'CFA charterholder', 'angel')`));
ok('identity fields are saved', (await val(`select bio from public.investor_profiles where user_id='${U.b}'`)) === 'Angel since 2019');
await blocked('bio too long', () => as('b', () => q(`update public.investor_profiles set bio='${'x'.repeat(601)}' where user_id='${U.b}'`)));
ok('a hidden identity is not readable by others', (await as('c', () => q(`select user_id from public.investor_profiles where user_id='${U.b}'`))).length === 0);

// ---- Signed-out visitors see none of it ----
for (const t of ['portfolios', 'investment_flows', 'research_notes', 'deal_notes', 'deal_events', 'deals'])
  await blocked(`signed-out visitor reads ${t}`, () => as('anon', () => q(`select * from public.${t} limit 1`)));

console.log(`workspace: ${S.pass} passed, ${S.fail} failed`);
process.exit(S.fail ? 1 : 0);
