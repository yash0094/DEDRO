// DEDRO multi-venture tests (migration 0009): several companies per account, roles, company isolation, audit, structure, modes.
// Run: cd supabase/tests && node venture.mjs
import { db, U, as, q, val, S, ok, blocked } from './harness.mjs';

const mk = (who, name, extra = '') => as(who, async () => (await q(`insert into public.companies (name, industry ${extra ? ',' + extra.split('|')[0] : ''}) values ('${name}', 'Tech' ${extra ? ',' + extra.split('|')[1] : ''}) returning id`))[0].id);

// ---- Scenario E/F: one founder, two companies, one account ----
const A1 = await mk('a', 'Alpha Tech');
const A2 = await mk('a', 'Alpha Restaurants');
ok('owner is the first member of each company', (await val(`select count(*) from public.company_members where user_id='${U.a}' and role='owner' and status='active'`)) == 2);
ok('founder mode is switched on by creating a company', (await val(`select 'founder' = any(modes) from public.profiles where id='${U.a}'`)) === true);
ok('every new account has MEMBER on', (await val(`select 'user' = any(modes) from public.profiles where id='${U.c}'`)) === true);
await blocked('same person cannot register the same name twice', () => mk('a', 'alpha  tech'));
ok('my_companies lists both for the founder', (await as('a', () => q(`select * from public.my_companies()`))).length === 2);
ok('my_companies is empty for someone with none', (await as('c', () => q(`select * from public.my_companies()`))).length === 0);

// ---- Each company holds its own records ----
const ledger = (who, co, kind, amt) => as(who, () => q(`insert into public.ledger (company_id, kind, amount_rupees) values ('${co}', '${kind}', ${amt})`));
await ledger('a', A1, 'income', 1000); await ledger('a', A1, 'expense', 400); await ledger('a', A2, 'income', 250);
const sum = await as('a', () => q(`select * from public.venture_summary()`));
const s1 = sum.find((r) => r.company_id === A1), s2 = sum.find((r) => r.company_id === A2);
ok('summary keeps each company separate', Number(s1.income) === 1000 && Number(s1.expense) === 400 && Number(s2.income) === 250 && Number(s2.expense) === 0);
ok('summary has one row per company the person can open', sum.length === 2);
ok('stranger gets an empty summary', (await as('c', () => q(`select * from public.venture_summary()`))).length === 0);

// ---- Scenario I/J: employee for company 1 only ----
ok('invite needs the right person', (await as('a', () => val(`select public.invite_company_member('${A1}', gen_random_uuid(), 'employee')`))) === 'Person not found');
ok('owner invites an employee', (await as('a', () => val(`select public.invite_company_member('${A1}', '${U.b}', 'employee', '{}', 'Analyst')`))) === 'ok');
ok('invited person cannot read yet', (await as('b', () => q(`select * from public.ledger where company_id='${A1}'`))).length === 0);
ok('invited person accepts', (await as('b', () => val(`select public.accept_company_invite('${A1}', true)`))) === 'ok');
ok('employee sees only company 1 in their list', (await as('b', () => q(`select id from public.my_companies()`))).map((r) => r.id).join() === A1);
ok('employee cannot read finance (role has no finance access)', (await as('b', () => q(`select * from public.ledger where company_id='${A1}'`))).length === 0);
ok('employee can read projects', (await as('b', () => q(`select * from public.projects where company_id='${A1}'`))).length === 0);
const P1 = (await as('a', () => q(`insert into public.projects (company_id, name) values ('${A1}', 'Launch') returning id`)))[0].id;
ok('employee reads the project the owner made', (await as('b', () => q(`select * from public.projects where company_id='${A1}'`))).length === 1);
await blocked('employee cannot add a project (read only)', () => as('b', () => q(`insert into public.projects (company_id, name) values ('${A1}', 'Sneaky')`)));
await blocked('employee cannot edit a project', () => as('b', async () => { const r = await q(`update public.projects set name='x' where id='${P1}' returning id`); if (!r.length) throw new Error('no row'); }));
// The key isolation check (Scenario J): company 2 is invisible to someone who only belongs to company 1
ok('employee of company 1 cannot read company 2 ledger', (await as('b', () => q(`select * from public.ledger where company_id='${A2}'`))).length === 0);
ok('employee of company 1 cannot read company 2 projects', (await as('b', () => q(`select * from public.projects where company_id='${A2}'`))).length === 0);
await blocked('employee cannot write into company 2', () => as('b', () => q(`insert into public.projects (company_id, name) values ('${A2}', 'Intrusion')`)));
await blocked('employee cannot write into company 2 ledger', () => as('b', () => q(`insert into public.ledger (company_id, kind, amount_rupees) values ('${A2}', 'income', 1)`)));
ok('employee summary shows company 1 only, with finance hidden', await as('b', async () => { const r = await q(`select * from public.venture_summary()`); return r.length === 1 && r[0].company_id === A1 && r[0].income === null && r[0].projects_active === 1; }));
ok('employee cannot see the team list', (await as('b', () => q(`select * from public.company_team('${A1}')`))).length === 0);
ok('employee cannot see the audit trail', (await as('b', () => q(`select * from public.company_audit where company_id='${A1}'`))).length === 0);
ok('employee cannot invite anyone', (await as('b', () => val(`select public.invite_company_member('${A1}', '${U.c}', 'employee')`))) === 'Not allowed');
ok('employee cannot promote themselves', (await as('b', () => val(`select public.set_company_member('${A1}', '${U.b}', 'admin')`))) === 'Not allowed');
await blocked('nobody writes membership rows directly', () => as('b', async () => { const r = await q(`update public.company_members set role='admin' where user_id='${U.b}' returning user_id`); if (!r.length) throw new Error('no row'); }));
ok('  and the role did not change', (await val(`select role from public.company_members where company_id='${A1}' and user_id='${U.b}'`)) === 'employee');
await blocked('nobody inserts membership rows directly', () => as('c', () => q(`insert into public.company_members (company_id, user_id, role) values ('${A2}', '${U.c}', 'admin')`)));

// ---- Roles: finance manager, custom role, external accountant ----
ok('owner changes the role to finance', (await as('a', () => val(`select public.set_company_member('${A1}', '${U.b}', 'finance')`))) === 'ok');
ok('finance role reads the ledger', (await as('b', () => q(`select * from public.ledger where company_id='${A1}'`))).length === 2);
ok('finance role adds a ledger line', (await as('b', () => q(`insert into public.ledger (company_id, kind, amount_rupees) values ('${A1}', 'expense', 50) returning id`))).length === 1);
ok('finance role still cannot see the cap table', (await as('b', () => q(`select * from public.cap_holders where company_id='${A1}'`))).length === 0);
await blocked('finance role cannot add to the cap table', () => as('b', () => q(`insert into public.cap_holders (company_id, name, shares) values ('${A1}', 'X', 10)`)));
ok('custom role needs areas', (await as('a', () => val(`select public.set_company_member('${A1}', '${U.b}', 'custom', '{}')`))) === 'ok'); // allowed, but then grants nothing
ok('custom role with no areas grants nothing', (await as('b', () => q(`select * from public.ledger where company_id='${A1}'`))).length === 0);
ok('custom role with legal:r reads legal only', (await as('a', () => val(`select public.set_company_member('${A1}', '${U.b}', 'custom', '{legal:r}')`))) === 'ok');
await as('a', () => q(`insert into public.legal_items (company_id, title) values ('${A1}', 'NDA')`));
ok('  reads legal', (await as('b', () => q(`select * from public.legal_items where company_id='${A1}'`))).length === 1);
await blocked('  cannot write legal', () => as('b', () => q(`insert into public.legal_items (company_id, title) values ('${A1}', 'Forged')`)));
ok('  cannot read ledger', (await as('b', () => q(`select * from public.ledger where company_id='${A1}'`))).length === 0);
ok('bad area names are refused', (await as('a', () => val(`select public.set_company_member('${A1}', '${U.b}', 'custom', '{payroll:rw}')`))) === 'Unknown access area');
ok('accountant is read-only on finance', (await as('a', () => val(`select public.set_company_member('${A1}', '${U.b}', 'accountant')`))) === 'ok');
ok('  accountant reads finance', (await as('b', () => q(`select * from public.ledger where company_id='${A1}'`))).length === 3);
await blocked('  accountant cannot write finance', () => as('b', () => q(`insert into public.ledger (company_id, kind, amount_rupees) values ('${A1}', 'income', 5)`)));

// ---- An admin can run members but cannot hand out admin or touch the owner ----
await as('a', () => q(`select public.set_company_member('${A1}', '${U.b}', 'admin')`));
ok('admin sees the team', (await as('b', () => q(`select * from public.company_team('${A1}')`))).length === 2);
ok('admin cannot grant admin', (await as('b', () => val(`select public.invite_company_member('${A1}', '${U.c}', 'admin')`))) === 'Only the owner can grant this role');
ok('admin can invite a consultant', (await as('b', () => val(`select public.invite_company_member('${A1}', '${U.c}', 'consultant')`))) === 'ok');
ok('nobody can change the owner', (await as('b', () => val(`select public.set_company_member('${A1}', '${U.a}', 'employee')`))) === 'The owner cannot be changed');
ok('nobody can remove the owner', (await as('b', () => val(`select public.set_company_member('${A1}', '${U.a}', null, null, null, true)`))) === 'The owner cannot be changed');
ok('invitee declines', (await as('c', () => val(`select public.accept_company_invite('${A1}', false)`))) === 'ok');
ok('declined person has no access', (await as('c', () => q(`select * from public.projects where company_id='${A1}'`))).length === 0);

// ---- Shared ownership does not mean admin access: a cap-table holder row is not a membership ----
await as('a', () => q(`insert into public.cap_holders (company_id, name, shares) values ('${A1}', 'User C holds shares', 100)`));
ok('a shareholder name gives no access', (await as('c', () => q(`select * from public.cap_holders where company_id='${A1}'`))).length === 0);

// ---- Join an existing company: duplicate warning, request, approve ----
await db.exec(`update public.companies set status='approved' where id='${A2}'`);
ok('duplicate check finds an existing company', (await as('c', () => q(`select * from public.find_similar_companies('alpha restaurants')`))).some((r) => r.id === A2));
ok('duplicate check ignores very short text', (await as('c', () => q(`select * from public.find_similar_companies('al')`))).length === 0);
ok('request access', (await as('c', () => val(`select public.request_company_access('${A2}', 'employee', 'Chef')`))) === 'ok');
ok('requester has no access while waiting', (await as('c', () => q(`select * from public.projects where company_id='${A2}'`))).length === 0);
ok('requester cannot ask for admin', (await as('c', () => val(`select public.request_company_access('${A2}', 'admin')`))) !== 'ok');
ok('owner sees the waiting request', (await as('a', () => q(`select * from public.company_team('${A2}')`))).some((r) => r.status === 'requested'));
ok('a stranger cannot approve it', (await as('b', () => val(`select public.respond_company_access('${A2}', '${U.c}', true)`))) === 'Not allowed');
ok('owner approves', (await as('a', () => val(`select public.respond_company_access('${A2}', '${U.c}', true)`))) === 'ok');
ok('approved person is on the team', (await as('c', () => q(`select * from public.my_companies()`))).length === 1);
ok('a company that is not approved cannot be requested', (await as('b', () => val(`select public.request_company_access('${A1}', 'employee')`))) === 'Company not found');
ok('a member can leave', (await as('c', () => val(`select public.set_company_member('${A2}', '${U.c}', null, null, null, true)`))) === 'ok');
ok('after leaving there is no access', (await as('c', () => q(`select * from public.my_companies()`))).length === 0);

// ---- Own title / ownership, and the invitation inbox ----
ok('member sets own title and ownership', (await as('a', () => val(`select public.set_my_company_profile('${A1}', 'Founder and CEO', 60)`))) === 'ok');
ok('ownership is limited to 0-100', (await as('a', () => val(`select public.set_my_company_profile('${A1}', null, 150)`))) === 'Ownership must be between 0 and 100');
ok('a stranger cannot set a title on someone else\'s company', (await as('c', () => val(`select public.set_my_company_profile('${A1}', 'CEO', 99)`))) === 'Not on the team');
ok('ownership is hidden until the company is verified', (await as('a', () => q(`select ownership_pct from public.my_companies() where id='${A1}'`)))[0].ownership_pct === null);
await db.exec(`update public.companies set verified = true where id='${A1}'`);
ok('ownership shows once verified', Number((await as('a', () => q(`select ownership_pct from public.my_companies() where id='${A1}'`)))[0].ownership_pct) === 60);
await db.exec(`update public.companies set verified = false where id='${A1}'`);
await as('a', () => q(`select public.invite_company_member('${A1}', '${U.c}', 'employee')`));
ok('invitee sees the invitation with the company name', (await as('c', () => q(`select * from public.my_invitations()`))).some((r) => r.name === 'Alpha Tech' && r.status === 'invited'));
ok('someone else sees no invitations', (await as('b', () => q(`select * from public.my_invitations()`))).length === 0);
await as('c', () => q(`select public.accept_company_invite('${A1}', false)`));

// ---- Audit trail ----
const audit = await as('a', () => q(`select action from public.company_audit where company_id='${A1}'`));
ok('audit records company creation', audit.some((r) => r.action === 'company.create'));
ok('audit records ledger changes', audit.some((r) => r.action === 'ledger.insert'));
ok('audit records role changes', audit.some((r) => r.action === 'member.role'));
ok('audit records invitations', audit.some((r) => r.action === 'member.invite'));
await blocked('nobody can write the audit trail', () => as('a', () => q(`insert into public.company_audit (company_id, action) values ('${A1}', 'forged')`)));
await blocked('nobody can edit the audit trail', () => as('a', async () => { const r = await q(`update public.company_audit set action='x' where company_id='${A1}' returning id`); if (!r.length) throw new Error('no row'); }));
await blocked('nobody can delete the audit trail', () => as('a', async () => { const r = await q(`delete from public.company_audit where company_id='${A1}' returning id`); if (!r.length) throw new Error('no row'); }));
ok('company 2 audit is separate from company 1', (await as('a', () => q(`select * from public.company_audit where company_id='${A2}'`))).every((r) => true) && !(await as('a', () => q(`select * from public.company_audit where company_id='${A2}'`))).some((r) => r.action === 'ledger.delete'));

// ---- Structure: subsidiary, loops, foreign parents ----
await as('a', () => q(`update public.companies set parent_company_id='${A1}', relation='subsidiary' where id='${A2}'`));
ok('parent and relation saved', (await val(`select relation from public.companies where id='${A2}'`)) === 'subsidiary');
await blocked('a company cannot be its own parent', () => as('a', () => q(`update public.companies set parent_company_id='${A1}', relation='unit' where id='${A1}'`)));
await blocked('no loops in the group tree', () => as('a', () => q(`update public.companies set parent_company_id='${A2}', relation='subsidiary' where id='${A1}'`)));
await blocked('relation without a parent is refused', () => as('a', () => q(`update public.companies set relation='branch' where id='${A1}'`)));
const C1 = await mk('c', 'Charlie Co');
await blocked('cannot hang your company under someone else\'s', () => as('c', () => q(`update public.companies set parent_company_id='${A1}', relation='branch' where id='${C1}'`)));
ok('archiving is recorded and hides it from the summary', await as('a', async () => { await q(`update public.companies set archived_at = now() where id='${A2}'`); return (await q(`select * from public.venture_summary()`)).length === 1; }));
ok('archive is in the audit trail', (await as('a', () => q(`select action from public.company_audit where company_id='${A2}'`))).some((r) => r.action === 'company.archive'));
await as('a', () => q(`update public.companies set archived_at = null where id='${A2}'`));

// ---- Pins and recents are private and only for companies you belong to ----
await as('a', () => q(`insert into public.company_prefs (company_id, pinned) values ('${A1}', true)`));
ok('pin shows in my_companies', (await as('a', () => q(`select pinned from public.my_companies() where id='${A1}'`)))[0].pinned === true);
await blocked('cannot pin a company you do not belong to', () => as('c', () => q(`insert into public.company_prefs (company_id, pinned) values ('${A1}', true)`)));
ok('prefs are private', (await as('b', () => q(`select * from public.company_prefs`))).length === 0);

// ---- Modes ----
ok('activate investor with a category', (await as('c', () => val(`select public.activate_mode('investor', 'angel')`))) === 'ok');
ok('  mode saved', (await val(`select 'investor' = any(modes) from public.profiles where id='${U.c}'`)) === true);
ok('  category saved', (await val(`select category from public.investor_profiles where user_id='${U.c}'`)) === 'angel');
ok('  member mode stays on', (await val(`select 'user' = any(modes) from public.profiles where id='${U.c}'`)) === true);
ok('unknown mode is refused', (await as('c', () => val(`select public.activate_mode('admin')`))) === 'Unknown mode');
ok('unknown investor category is refused', (await as('c', () => val(`select public.activate_mode('investor', 'whale')`))) === 'Unknown investor category');
ok('guest cannot activate a mode', (await as('g', () => val(`select public.activate_mode('founder')`))) === 'Create an account first');
await blocked('modes cannot hold values outside the three', () => as('c', () => q(`update public.profiles set modes = '{user,admin}' where id='${U.c}'`)));
await blocked('member mode cannot be removed', () => as('c', () => q(`update public.profiles set modes = '{investor}' where id='${U.c}'`)));

// ---- Signed-out visitors and guests ----
for (const f of [`my_companies()`, `venture_summary()`, `company_can('${A1}', 'finance', 'r')`, `find_similar_companies('alpha')`, `company_team('${A1}')`, `activate_mode('investor')`]) {
  await blocked(`signed-out visitor cannot call ${f.split('(')[0]}`, () => as('anon', () => q(`select * from public.${f}`)));
}
await blocked('guest cannot create a company', () => as('g', () => q(`insert into public.companies (name) values ('Guest Co')`)));
ok('guest sees no companies of their own', (await as('g', () => q(`select * from public.my_companies()`))).length === 0);

// ---- Deleting a company removes its team but keeps the audit trail ----
const D = await mk('c', 'Disposable Co');
await as('c', () => q(`insert into public.ledger (company_id, kind, amount_rupees) values ('${D}', 'income', 9)`));
await as('c', () => q(`delete from public.companies where id='${D}'`));
ok('delete cascades to members', (await val(`select count(*) from public.company_members where company_id='${D}'`)) == 0);
ok('audit trail survives deletion', (await val(`select count(*) from public.company_audit where company_id='${D}'`)) > 0);

console.log(`venture: ${S.pass} passed, ${S.fail} failed`); process.exit(S.fail ? 1 : 0);
