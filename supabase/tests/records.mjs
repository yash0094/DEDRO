// Update 0020: company records stay when a staff member leaves; former staff cannot download them; the investor's private deal room.
// Run: cd supabase/tests && node records.mjs
import { U, as, q, val, S, ok, blocked } from './harness.mjs';
const one = (who, sql) => as(who, async () => { const r = await q(sql); return r.length ? Object.values(r[0])[0] : null; });

const co = await one('a', `insert into public.companies (name, industry) values ('Records Co', 'Tech') returning id`);
const join = async (who, r) => { await one('a', `select public.invite_company_member('${co}', '${U[who]}', 'admin')`); await one(who, `select public.accept_company_invite('${co}', true)`); };
await join('b', 'admin');

// b (staff) types one record into each of the older company tables
const made = {
  cap_holders: `insert into public.cap_holders (company_id, name, shares) values ('${co}', 'Holder', 10)`,
  company_updates: `insert into public.company_updates (company_id, title, body) values ('${co}', 'Monthly update', 'Secret numbers')`,
  crm_contacts: `insert into public.crm_contacts (company_id, name, notes) values ('${co}', 'Big Customer', 'Secret notes')`,
  invoices: `insert into public.invoices (company_id, number, amount_rupees) values ('${co}', 'INV-1', 500)`,
  ledger: `insert into public.ledger (company_id, kind, amount_rupees, note) values ('${co}', 'income', 900, 'Secret income')`,
  legal_items: `insert into public.legal_items (company_id, title, counterparty) values ('${co}', 'Lease', 'Landlord')`,
  projects: `insert into public.projects (company_id, name) values ('${co}', 'Launch')`,
  tasks: `insert into public.tasks (company_id, title) values ('${co}', 'Call the bank')`,
};
for (const [t, sql] of Object.entries(made)) {
  try { await as('b', () => q(sql)); } catch (e) { console.log('setup', t, e.message); }
  ok(`${t}: the staff member's record was saved`, Number(await val(`select count(*) from public.${t} where created_by = '${U.b}'`)) === 1);
}

const dl = async () => one('b', `select public.export_my_data()`);
let d = await dl();
ok('while still on the team, the download has the record', JSON.stringify(d['ledger.created_by']).includes('Secret income'));
await one('a', `select public.set_company_member('${co}', '${U.b}', 'none')`).catch(() => {});
if (await val(`select count(*) from public.company_members where company_id = '${co}' and user_id = '${U.b}' and status = 'active'`) != 0) await q(`delete from public.company_members where company_id = '${co}' and user_id = '${U.b}'`);
d = await dl();
const text = JSON.stringify(d);
for (const secret of ['Secret numbers', 'Secret notes', 'Secret income', 'Big Customer', 'Call the bank', 'INV-1', 'Landlord']) ok(`former staff download does not include "${secret}"`, !text.includes(secret));
ok('former staff still sees that they entered a record', d['ledger.created_by']?.length === 1 && !!d['ledger.created_by'][0].created_at);

ok('the staff member can delete their account', (await one('b', `select public.delete_my_account()`)) === 'ok');
ok('their account is gone', Number(await val(`select count(*) from public.profiles where id = '${U.b}'`)) === 0);
for (const t of Object.keys(made)) ok(`${t}: the company keeps the record, without their name`, Number(await val(`select count(*) from public.${t} where company_id = '${co}' and created_by is null`)) === 1);
ok('the owner still reads the books', Number(await one('a', `select count(*) from public.ledger where company_id = '${co}'`)) === 1);
ok('the owner can still edit a record with no author', (await one('a', `update public.tasks set status = 'doing' where company_id = '${co}' returning status`)) === 'doing');

// ---- investor deal room: private to the investor ----
const deal = await one('a', `insert into public.deals (name) values ('Target') returning id`);
const rec = await one('a', `insert into public.deal_records (deal_id, kind, title) values ('${deal}', 'question', 'What is the churn?') returning id`);
ok('the investor adds to their own deal room', !!rec);
ok('and answers it', (await one('a', `update public.deal_records set answer = '2%', status = 'answered' where id = '${rec}' returning status`)) === 'answered');
ok('another account sees nothing', Number(await one('c', `select count(*) from public.deal_records`)) === 0);
await blocked('another account cannot add to it', () => as('c', () => q(`insert into public.deal_records (deal_id, kind, title) values ('${deal}', 'term', 'x')`)));
await blocked('a guest cannot write', () => as('g', () => q(`insert into public.deal_records (deal_id, kind, title) values ('${deal}', 'term', 'x')`)));
await blocked('an unknown kind is refused', () => as('a', () => q(`insert into public.deal_records (deal_id, kind, title) values ('${deal}', 'payment', 'x')`)));
ok('it is in the investor\'s own download', JSON.stringify(await one('a', `select public.export_my_data()`)).includes('What is the churn?'));
await one('a', `delete from public.deals where id = '${deal}'`);
ok('deleting the deal removes its room', Number(await val(`select count(*) from public.deal_records`)) === 0);
ok('a holding can have a region', (await one('a', `insert into public.investments (name, amount, invested_on, region) values ('Co', 100, current_date, 'Karnataka') returning region`)) === 'Karnataka');

console.log(`records: ${S.pass} passed, ${S.fail} failed`);
process.exit(S.fail ? 1 : 0);
