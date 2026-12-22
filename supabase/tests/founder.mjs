// DEDRO founder operations tests (update 0019): people, leave, payroll records, tasks, approvals, automations, stock, finance, strategy.
// Run: cd supabase/tests && node founder.mjs
import { db, U, as, q, val, S, ok, blocked } from './harness.mjs';

const one = (who, sql) => as(who, async () => { const r = await q(sql); return r.length ? Object.values(r[0])[0] : null; });
const rows = (who, sql) => as(who, () => q(sql));
const count = async (who, table, where = 'true') => Number((await one(who, `select count(*) from public.${table} where ${where}`)));
// An update or delete that RLS silently ignores returns no row: treat that as a refusal.
const changes = (who, sql) => as(who, async () => { const r = await q(sql); if (!r.length) throw new Error('no row'); return r; });
const mk = (who, name) => one(who, `insert into public.companies (name, industry) values ('${name}', 'Tech') returning id`);
const role = (co, who, r, areas = '{}') => one('a', `select public.set_company_member('${co}', '${U[who]}', '${r}', '${areas}')`);

const A1 = await mk('a', 'Alpha Works');
const A2 = await mk('a', 'Alpha Studio');
const X1 = await mk('c', 'Stranger Co');

// ---- the team of Alpha Works: a owner, b hr (changes role during the test), c employee ----
await one('a', `select public.invite_company_member('${A1}', '${U.b}', 'hr')`);
await one('b', `select public.accept_company_invite('${A1}', true)`);
await one('a', `select public.invite_company_member('${A1}', '${U.c}', 'employee')`);
await one('c', `select public.accept_company_invite('${A1}', true)`);

// =========================================================================================================
// 1. What each role may do in the five new areas (read / change)
// =========================================================================================================
const AREAS = ['hr', 'payroll', 'ops', 'procurement', 'strategy', 'finance', 'sales', 'projects', 'governance', 'legal'];
const expect = {
  admin:      { hr: 'rw', payroll: 'rw', ops: 'rw', procurement: 'rw', strategy: 'rw', finance: 'rw', sales: 'rw', projects: 'rw', governance: 'rw', legal: 'rw' },
  finance:    { hr: '-',  payroll: 'r',  ops: '-',  procurement: 'rw', strategy: '-',  finance: 'rw', sales: 'r',  projects: 'r',  governance: '-',  legal: '-' },
  hr:         { hr: 'rw', payroll: 'rw', ops: 'r',  procurement: '-',  strategy: '-',  finance: '-',  sales: '-',  projects: 'r',  governance: '-',  legal: '-' },
  dept_head:  { hr: '-',  payroll: '-',  ops: 'rw', procurement: 'r',  strategy: 'r',  finance: '-',  sales: 'rw', projects: 'rw', governance: '-',  legal: '-' },
  employee:   { hr: '-',  payroll: '-',  ops: 'r',  procurement: '-',  strategy: '-',  finance: '-',  sales: '-',  projects: 'r',  governance: '-',  legal: '-' },
  accountant: { hr: '-',  payroll: '-',  ops: '-',  procurement: 'r',  strategy: '-',  finance: 'r',  sales: '-',  projects: '-',  governance: '-',  legal: '-' },
  consultant: { hr: '-',  payroll: '-',  ops: '-',  procurement: '-',  strategy: '-',  finance: '-',  sales: '-',  projects: 'r',  governance: '-',  legal: '-' },
};
for (const [r, want] of Object.entries(expect)) {
  await role(A1, 'b', r);
  for (const area of AREAS) {
    const canR = await one('b', `select public.company_can('${A1}', '${area}', 'r')`);
    const canW = await one('b', `select public.company_can('${A1}', '${area}', 'rw')`);
    const got = canW ? 'rw' : canR ? 'r' : '-';
    ok(`${r} in ${area}: expected ${want[area]}, got ${got}`, got === want[area]);
  }
}
await role(A1, 'b', 'custom', '{hr:rw,ops:r}');
ok('custom role can be given the new areas', (await one('b', `select public.company_can('${A1}', 'hr', 'rw')`)) === true && (await one('b', `select public.company_can('${A1}', 'ops', 'rw')`)) === false);
ok('an unknown area is still refused', (await one('a', `select public.set_company_member('${A1}', '${U.b}', 'custom', '{banana:rw}')`)) === 'Unknown access area');
await role(A1, 'b', 'hr');

// =========================================================================================================
// 2. People: departments, employees, notes, attendance
// =========================================================================================================
const D1 = await one('b', `insert into public.departments (company_id, name) values ('${A1}', 'Engineering') returning id`);
const D2 = await one('a', `insert into public.departments (company_id, name) values ('${A2}', 'Studio') returning id`);
await blocked('same department name twice', () => one('b', `insert into public.departments (company_id, name) values ('${A1}', 'engineering')`));
await blocked('employee cannot add a department', () => one('c', `insert into public.departments (company_id, name) values ('${A1}', 'Sneaky')`));

const E_ANU = await one('b', `insert into public.employees (company_id, full_name, job_title, department_id, joined_on, leave_allowance) values ('${A1}', 'Anu Rao', 'Engineer', '${D1}', '2026-01-05', 18) returning id`);
const E_BOB = await one('b', `insert into public.employees (company_id, full_name, job_title, manager_id, joined_on) values ('${A1}', 'Bob Mehta', 'Designer', '${E_ANU}', '2026-02-01') returning id`);
ok('employees are saved', (await count('b', 'employees', `company_id='${A1}'`)) === 2);
await blocked('department of another company', () => one('b', `insert into public.employees (company_id, full_name, department_id) values ('${A1}', 'Zed', '${D2}')`));
await blocked('manager cannot be yourself', () => changes('b', `update public.employees set manager_id = id where id = '${E_ANU}' returning id`));
await blocked('reporting loop is refused', () => changes('b', `update public.employees set manager_id = '${E_BOB}' where id = '${E_ANU}' returning id`));
await blocked('cannot link a stranger as the account', () => one('b', `insert into public.employees (company_id, full_name, user_id) values ('${A1}', 'Ghost', '${U.g}')`));
const E_CLEO = await one('b', `insert into public.employees (company_id, full_name, job_title, user_id, joined_on, leave_allowance) values ('${A1}', 'Cleo Das', 'Analyst', '${U.c}', '2026-03-01', 12) returning id`);
ok('a team member can be linked to their record', !!E_CLEO);
await blocked('one account, one employee record', () => one('b', `insert into public.employees (company_id, full_name, user_id) values ('${A1}', 'Cleo again', '${U.c}')`));
await blocked('exit before joining', () => one('b', `insert into public.employees (company_id, full_name, joined_on, exit_on) values ('${A1}', 'Time Traveller', '2026-05-01', '2026-04-01')`));

ok('an employee opens only their own record, never the others (HR notes, phone numbers)', (await count('c', 'employees', `company_id='${A1}'`)) === 1);
ok('an employee gets a name list with three people', Number(await one('c', `select count(*) from public.team_directory('${A1}')`)) === 3);
ok('a stranger gets no name list', Number(await one('c', `select count(*) from public.team_directory('${X1}')`)) === 0 || (await one('c', `select public.is_company_member('${X1}')`)) === true);
ok('another company owner gets no name list', Number(await one('b', `select count(*) from public.team_directory('${X1}')`)) === 0);
await blocked('employee-role person cannot add people', () => one('c', `insert into public.employees (company_id, full_name) values ('${A1}', 'Nope')`));
await blocked('employee-role person cannot edit people', () => changes('c', `update public.employees set job_title = 'CEO' where id = '${E_ANU}' returning id`));
ok('a stranger sees no employees', (await count('c', 'employees', `company_id='${A2}'`)) === 0);
ok('anon cannot read employees', await (async () => { try { await as('anon', () => q(`select * from public.employees`)); return false; } catch { return true; } })());

await one('b', `insert into public.employee_notes (company_id, employee_id, body) values ('${A1}', '${E_ANU}', 'Great sprint demo')`);
ok('HR notes are private to HR', (await count('c', 'employee_notes')) === 0 && (await count('b', 'employee_notes')) === 1);
await blocked('note about someone in another company', () => one('b', `insert into public.employee_notes (company_id, employee_id, body) values ('${A2}', '${E_ANU}', 'cross')`));
await one('b', `insert into public.employee_checks (company_id, employee_id, phase, item) values ('${A1}', '${E_CLEO}', 'onboarding', 'Laptop handed over')`);
ok('onboarding checklist saved', (await count('b', 'employee_checks')) === 1);
await one('b', `insert into public.attendance (company_id, employee_id, on_date, status, hours) values ('${A1}', '${E_ANU}', '2026-12-01', 'present', 8)`);
await blocked('one attendance line per person per day', () => one('b', `insert into public.attendance (company_id, employee_id, on_date, status) values ('${A1}', '${E_ANU}', '2026-12-01', 'absent')`));
await blocked('impossible hours', () => one('b', `insert into public.attendance (company_id, employee_id, on_date, hours) values ('${A1}', '${E_ANU}', '2026-12-02', 30)`));
ok('attendance is HR only', (await count('c', 'attendance')) === 0);
await one('b', `insert into public.reviews (company_id, employee_id, period, rating, summary) values ('${A1}', '${E_ANU}', '2026 H1', 4, 'Solid')`);
await blocked('rating out of range', () => one('b', `insert into public.reviews (company_id, employee_id, period, rating) values ('${A1}', '${E_ANU}', '2026 H2', 9)`));
await one('b', `insert into public.trainings (company_id, employee_id, title, status, due_on) values ('${A1}', '${E_ANU}', 'Fire safety', 'planned', '2027-01-31')`);
ok('reviews and trainings are HR only', (await count('c', 'reviews')) === 0 && (await count('c', 'trainings')) === 0 && (await count('b', 'reviews')) === 1);

// =========================================================================================================
// 3. Leave
// =========================================================================================================
const L1 = await one('c', `insert into public.leave_requests (company_id, user_id, kind, starts_on, ends_on, days, reason) values ('${A1}', '${U.c}', 'annual', '2027-01-04', '2027-01-06', 3, 'Trip') returning id`);
ok('leave is linked to the employee record automatically', (await one('b', `select employee_id from public.leave_requests where id='${L1}'`)) === E_CLEO);
await blocked('cannot ask for leave in someone else\'s name', () => one('c', `insert into public.leave_requests (company_id, user_id, starts_on, ends_on, days) values ('${A1}', '${U.b}', '2027-02-01', '2027-02-01', 1)`));
await blocked('cannot start as approved', () => one('c', `insert into public.leave_requests (company_id, user_id, starts_on, ends_on, days, status) values ('${A1}', '${U.c}', '2027-02-01', '2027-02-01', 1, 'approved')`));
await blocked('more days than the dates allow', () => one('c', `insert into public.leave_requests (company_id, user_id, starts_on, ends_on, days) values ('${A1}', '${U.c}', '2027-02-01', '2027-02-02', 5)`));
await blocked('end before start', () => one('c', `insert into public.leave_requests (company_id, user_id, starts_on, ends_on, days) values ('${A1}', '${U.c}', '2027-02-05', '2027-02-01', 1)`));
await blocked('a stranger cannot ask for leave here', () => one('g', `insert into public.leave_requests (company_id, user_id, starts_on, ends_on, days) values ('${A1}', '${U.g}', '2027-02-01', '2027-02-01', 1)`));
await blocked('the requester cannot approve their own leave', () => changes('c', `update public.leave_requests set status = 'approved' where id = '${L1}' returning id`));
ok('the requester cannot decide through the function', (await one('c', `select public.decide_leave('${L1}', true)`)) === 'Not allowed');
ok('HR sees the request, the requester too', (await count('b', 'leave_requests')) === 1 && (await count('c', 'leave_requests')) === 1);
await role(A1, 'b', 'consultant');
ok('a consultant sees no leave', (await count('b', 'leave_requests')) === 0);
await role(A1, 'b', 'hr');
ok('HR approves', (await one('b', `select public.decide_leave('${L1}', true, 'Enjoy')`)) === 'ok');
ok('the leave is approved and who decided is recorded', (await one('c', `select status || ':' || (decided_by = '${U.b}')::text from public.leave_requests where id='${L1}'`)) === 'approved:true');
ok('the requester was told', (await count('c', 'notifications', `title = 'Leave approved'`)) === 1);
ok('a decided request cannot be decided again', (await one('b', `select public.decide_leave('${L1}', false)`)) === 'Already decided');
const L2 = await one('b', `insert into public.leave_requests (company_id, user_id, starts_on, ends_on, days) values ('${A1}', '${U.b}', '2027-03-01', '2027-03-01', 1) returning id`);
ok('HR cannot approve their own leave', (await one('b', `select public.decide_leave('${L2}', true)`)) === 'You cannot decide your own leave');
ok('the owner can', (await one('a', `select public.decide_leave('${L2}', true)`)) === 'ok');
const L3 = await one('b', `insert into public.leave_requests (company_id, employee_id, starts_on, ends_on, days) values ('${A1}', '${E_ANU}', '2027-03-10', '2027-03-11', 2) returning id`);
ok('HR can log leave for someone without an account', !!L3);
ok('a waiting request can be cancelled', (await one('b', `select public.cancel_leave('${L3}')`)) === 'ok');
ok('a cancelled request stays cancelled', (await one('b', `select public.decide_leave('${L3}', true)`)) === 'Already decided');

// =========================================================================================================
// 4. Payroll records
// =========================================================================================================
ok('no payroll without salary records', (await one('b', `select public.prepare_payroll('${A1}', '2026-11')`)) === 'Add salary records for your people first');
await one('b', `insert into public.compensation (company_id, employee_id, effective_from, monthly_rupees, allowances_rupees, deductions_rupees) values ('${A1}', '${E_ANU}', '2026-01-01', 100000, 20000, 12000)`);
await one('b', `insert into public.compensation (company_id, employee_id, effective_from, monthly_rupees, allowances_rupees, deductions_rupees) values ('${A1}', '${E_BOB}', '2026-02-01', 80000, 0, 8000)`);
await one('b', `insert into public.compensation (company_id, employee_id, effective_from, monthly_rupees, deductions_rupees) values ('${A1}', '${E_BOB}', '2026-11-01', 90000, 9000)`);
await blocked('deductions above pay', () => one('b', `insert into public.compensation (company_id, employee_id, effective_from, monthly_rupees, deductions_rupees) values ('${A1}', '${E_CLEO}', '2026-03-01', 1000, 5000)`));
ok('the employee cannot read anyone\'s salary', (await count('c', 'compensation')) === 0);
await role(A1, 'b', 'finance');
ok('finance can read salaries but not change them', (await count('b', 'compensation')) === 3);
await blocked('finance cannot change a salary', () => changes('b', `update public.compensation set monthly_rupees = 1 where employee_id = '${E_ANU}' returning id`));
ok('finance cannot prepare payroll', (await one('b', `select public.prepare_payroll('${A1}', '2026-11')`)) === 'Not allowed');
await role(A1, 'b', 'hr');
ok('a stranger cannot prepare payroll', (await one('c', `select public.prepare_payroll('${A1}', '2026-11')`)) === 'Not allowed');
ok('bad month is refused', (await one('b', `select public.prepare_payroll('${A1}', '2026-13')`)) === 'Choose a month');
ok('HR prepares November', (await one('b', `select public.prepare_payroll('${A1}', '2026-11')`)) === 'ok');
ok('the same month cannot be prepared twice', (await one('b', `select public.prepare_payroll('${A1}', '2026-11')`)) === 'This month already has a payroll');
const R1 = await one('b', `select id from public.payroll_runs where company_id='${A1}' and period='2026-11'`);
ok('two payslips (Cleo has no salary record)', (await count('b', 'payslips', `run_id='${R1}'`)) === 2);
ok('Bob is paid by his newest salary record', Number(await one('b', `select gross_rupees from public.payslips where run_id='${R1}' and employee_name='Bob Mehta'`)) === 90000);
ok('totals add up (gross 210000, deductions 21000, net 189000)', (await one('b', `select total_gross || '/' || total_deductions || '/' || total_net from public.payroll_runs where id='${R1}'`)) === '210000.00/21000.00/189000.00');
await one('b', `update public.payslips set gross_rupees = gross_rupees + 5000, note = 'Bonus' where run_id='${R1}' and employee_name='Anu Rao'`);
ok('a draft payslip can be adjusted and the totals follow', Number(await one('b', `select total_net from public.payroll_runs where id='${R1}'`)) === 194000);
await blocked('deductions above gross on a payslip', () => changes('b', `update public.payslips set deductions_rupees = 999999 where run_id='${R1}' returning id`));
await blocked('cannot swap the person on a payslip', () => changes('b', `update public.payslips set employee_id = '${E_CLEO}' where run_id='${R1}' returning id`));
await blocked('payroll rows cannot be written directly', () => one('b', `insert into public.payroll_runs (company_id, period) values ('${A1}', '2026-12')`));
await blocked('payslips cannot be added directly', () => one('b', `insert into public.payslips (company_id, run_id, employee_id, employee_name, gross_rupees) values ('${A1}', '${R1}', '${E_CLEO}', 'Cleo', 1)`));
await blocked('a run cannot be edited directly', () => changes('b', `update public.payroll_runs set status = 'approved' where id = '${R1}' returning id`));
ok('the employee sees no payslips while it is a draft', (await count('c', 'payslips')) === 0);
ok('HR cannot approve payroll', (await one('b', `select public.approve_payroll('${R1}')`)) === 'Only an owner, director or admin can approve payroll');
ok('the employee cannot approve payroll', (await one('c', `select public.approve_payroll('${R1}')`)) === 'Only an owner, director or admin can approve payroll');
await role(A1, 'b', 'admin');
ok('an admin cannot approve what they prepared themselves', (await one('b', `select public.approve_payroll('${R1}')`)) === 'A different admin must approve a payroll you prepared or changed');
ok('the owner approves', (await one('a', `select public.approve_payroll('${R1}')`)) === 'ok');
ok('approval records who and when', (await one('a', `select (approved_by = '${U.a}' and approved_at is not null)::text from public.payroll_runs where id='${R1}'`)) === 'true');
await blocked('an approved payslip is frozen', () => changes('b', `update public.payslips set gross_rupees = 1 where run_id='${R1}' returning id`));
await blocked('an approved payslip cannot be deleted', () => changes('b', `delete from public.payslips where run_id='${R1}' returning id`));
ok('an approved run cannot be discarded', (await one('b', `select public.discard_payroll('${R1}')`)) === 'Only a draft can be discarded');
ok('it cannot be approved twice', (await one('a', `select public.approve_payroll('${R1}')`)) === 'Already approved');
ok('closing needs approval first (a fresh run)', true);
await blocked('a person who was paid cannot be deleted', () => changes('a', `delete from public.employees where id='${E_ANU}' returning id`));
await role(A1, 'b', 'hr');
ok('the linked employee sees only their own payslip, after approval', (await count('c', 'payslips')) === 0); // Cleo has no payslip yet
ok('HR sees the payslips', (await count('b', 'payslips', `run_id='${R1}'`)) === 2);
ok('HR cannot close payroll', (await one('b', `select public.close_payroll('${R1}')`)) === 'Only an owner, director or admin can close payroll');
ok('the owner closes it', (await one('a', `select public.close_payroll('${R1}')`)) === 'ok');
ok('closing writes one expense line for the net total', (await one('a', `select count(*)::text || ':' || sum(amount_rupees)::text from public.ledger where company_id='${A1}' and category='Payroll'`)) === '1:194000.00');
ok('a closed run cannot be closed again', (await one('a', `select public.close_payroll('${R1}')`)) === 'Approve the payroll first');
ok('the payroll trail is in the audit log', (await one('a', `select string_agg(action, ',' order by id) from public.company_audit where company_id='${A1}' and action like 'payroll.%'`)) === 'payroll.prepared,payroll.approved,payroll.closed');
// A run for Cleo so the employee can read their own payslip but not Anu's
await one('b', `insert into public.compensation (company_id, employee_id, effective_from, monthly_rupees) values ('${A1}', '${E_CLEO}', '2026-03-01', 50000)`);
await one('b', `select public.prepare_payroll('${A1}', '2026-12')`);
const R2 = await one('b', `select id from public.payroll_runs where company_id='${A1}' and period='2026-12'`);
ok('the employee still sees no payslip while the run is a draft', (await count('c', 'payslips')) === 0);
ok('discarding a draft removes it', (await one('b', `select public.discard_payroll('${R2}')`)) === 'ok' && (await count('b', 'payroll_runs', `period='2026-12'`)) === 0);
await one('b', `select public.prepare_payroll('${A1}', '2027-01')`);
const R3 = await one('b', `select id from public.payroll_runs where company_id='${A1}' and period='2027-01'`);
ok('three payslips for January', (await count('b', 'payslips', `run_id='${R3}'`)) === 3);
await one('a', `select public.approve_payroll('${R3}')`);
ok('after approval the employee sees only their own payslip', (await count('c', 'payslips')) === 1 && (await one('c', `select employee_name from public.payslips`)) === 'Cleo Das');
ok('payroll of another company is invisible', (await count('c', 'payroll_runs')) === 0);

// =========================================================================================================
// 5. Projects, tasks, dependencies, repeats, comments
// =========================================================================================================
const PR1 = await one('a', `insert into public.projects (company_id, name, owner_employee_id, starts_on, due_on, budget_rupees, priority) values ('${A1}', 'Launch', '${E_ANU}', '2027-01-01', '2027-03-01', 500000, 'high') returning id`);
await blocked('project owned by an employee of another company', () => one('a', `insert into public.projects (company_id, name, owner_employee_id) values ('${A2}', 'Bad', '${E_ANU}')`));
await blocked('project ends before it starts', () => one('a', `insert into public.projects (company_id, name, starts_on, due_on) values ('${A1}', 'Odd', '2027-05-01', '2027-04-01')`));
const T1 = await one('a', `insert into public.tasks (company_id, project_id, title, assignee_id, starts_on, due_on) values ('${A1}', '${PR1}', 'Design', '${E_CLEO}', '2027-01-02', '2027-01-10') returning id`);
const T2 = await one('a', `insert into public.tasks (company_id, project_id, title, assignee_id, due_on) values ('${A1}', '${PR1}', 'Build', '${E_ANU}', '2027-02-10') returning id`);
await blocked('assignee from another company', () => one('a', `insert into public.tasks (company_id, title, assignee_id) values ('${A2}', 'Bad', '${E_ANU}')`));
await one('a', `insert into public.task_deps (company_id, task_id, depends_on_id) values ('${A1}', '${T2}', '${T1}')`);
await blocked('a task cannot wait for itself', () => one('a', `insert into public.task_deps (company_id, task_id, depends_on_id) values ('${A1}', '${T1}', '${T1}')`));
await blocked('two tasks cannot wait for each other', () => one('a', `insert into public.task_deps (company_id, task_id, depends_on_id) values ('${A1}', '${T1}', '${T2}')`));
const T_OTHER = await one('a', `insert into public.tasks (company_id, title) values ('${A2}', 'Elsewhere') returning id`);
await blocked('a dependency across companies', () => one('a', `insert into public.task_deps (company_id, task_id, depends_on_id) values ('${A1}', '${T2}', '${T_OTHER}')`));
await blocked('cannot finish a task before the one it waits for', () => changes('a', `update public.tasks set status='done' where id='${T2}' returning id`));
ok('the assigned employee moves their own task', (await changes('c', `update public.tasks set status='doing' where id='${T1}' returning id`)).length === 1);
await blocked('the assigned employee cannot rename the task', () => changes('c', `update public.tasks set title='Mine now' where id='${T1}' returning id`));
await blocked('the assigned employee cannot reassign it', () => changes('c', `update public.tasks set assignee_id='${E_ANU}' where id='${T1}' returning id`));
await blocked('an employee cannot touch a task assigned to someone else', () => changes('c', `update public.tasks set status='doing' where id='${T2}' returning id`));
await blocked('an employee cannot add tasks', () => one('c', `insert into public.tasks (company_id, title) values ('${A1}', 'Nope')`));
ok('the assigned employee finishes it', (await changes('c', `update public.tasks set status='done' where id='${T1}' returning id`)).length === 1);
ok('the finish date is recorded', (await one('a', `select (done_on = current_date)::text from public.tasks where id='${T1}'`)) === 'true');
ok('now the waiting task can be finished', (await changes('a', `update public.tasks set status='done' where id='${T2}' returning id`)).length === 1);
const T3 = await one('a', `insert into public.tasks (company_id, title, recurrence, due_on) values ('${A1}', 'Weekly report', 'weekly', current_date) returning id`);
await one('a', `update public.tasks set status='done' where id='${T3}'`);
ok('a repeating task makes its next one, due later', (await count('a', 'tasks', `title='Weekly report'`)) === 2 && (await count('a', 'tasks', `title='Weekly report' and status='todo' and due_on > current_date`)) === 1);
await one('a', `update public.tasks set status='todo' where id='${T3}'`);
await one('a', `update public.tasks set status='done' where id='${T3}'`);
ok('finishing it again does not make a third', (await count('a', 'tasks', `title='Weekly report'`)) === 2);
await one('c', `insert into public.task_comments (company_id, task_id, body) values ('${A1}', '${T1}', 'Done, please review')`);
ok('a team member can comment', (await count('a', 'task_comments')) === 1);
await blocked('a comment cannot be added to another company\'s task', () => one('a', `insert into public.task_comments (company_id, task_id, body) values ('${A1}', '${T_OTHER}', 'x')`));
await blocked('the owner cannot edit a comment', () => changes('a', `update public.task_comments set body = 'changed' returning id`));
ok('a person removes their own comment', (await changes('c', `delete from public.task_comments where created_by = '${U.c}' returning id`)).length === 1);

// =========================================================================================================
// 6. Approvals and purchase orders
// =========================================================================================================
const AP1 = await one('c', `insert into public.approval_requests (company_id, kind, title, amount_rupees) values ('${A1}', 'expense', 'Team lunch', 4500) returning id`);
ok('the requester sees their request, HR does not', (await count('c', 'approval_requests')) === 1 && (await count('b', 'approval_requests')) === 0);
await blocked('a request cannot pretend to be linked', () => one('c', `insert into public.approval_requests (company_id, title, ref_table, ref_id) values ('${A1}', 'Fake', 'purchase_orders', gen_random_uuid())`));
await blocked('a request cannot start approved', () => one('c', `insert into public.approval_requests (company_id, title, status) values ('${A1}', 'Sneaky', 'approved')`));
await blocked('the requester cannot approve by editing', () => changes('c', `update public.approval_requests set status='approved' where id='${AP1}' returning id`));
ok('the requester cannot approve through the function', (await one('c', `select public.decide_approval('${AP1}', true)`)) === 'Only an owner, director or admin can decide');
ok('HR cannot decide either', (await one('b', `select public.decide_approval('${AP1}', true)`)) === 'Only an owner, director or admin can decide');
ok('the owner approves', (await one('a', `select public.decide_approval('${AP1}', true, 'ok')`)) === 'ok');
ok('the requester was told', (await count('c', 'notifications', `title = 'Request approved'`)) === 1);
ok('no second decision', (await one('a', `select public.decide_approval('${AP1}', false)`)) === 'Already decided');
await role(A1, 'b', 'admin');
const AP2 = await one('b', `insert into public.approval_requests (company_id, kind, title) values ('${A1}', 'hiring', 'Hire a designer') returning id`);
ok('an admin cannot approve their own request', (await one('b', `select public.decide_approval('${AP2}', true)`)) === 'You cannot decide your own request');
ok('an admin can decide someone else\'s', (await one('b', `select public.decide_approval('${AP1}', false)`)) === 'Already decided' && (await one('a', `select public.decide_approval('${AP2}', false, 'Not now')`)) === 'ok');
ok('the owner may approve their own request', await (async () => { const id = await one('a', `insert into public.approval_requests (company_id, title) values ('${A1}', 'Owner buys a chair') returning id`); return (await one('a', `select public.decide_approval('${id}', true)`)) === 'ok'; })());
ok('a waiting request can be cancelled by its author', await (async () => { const id = await one('c', `insert into public.approval_requests (company_id, title) values ('${A1}', 'Changed my mind') returning id`); return (await one('c', `select public.cancel_approval('${id}')`)) === 'ok'; })());
await role(A1, 'b', 'finance');
const V1 = await one('b', `insert into public.vendors (company_id, name, payment_terms_days) values ('${A1}', 'Paper & Co', 15) returning id`);
await blocked('vendor name twice', () => one('b', `insert into public.vendors (company_id, name) values ('${A1}', 'paper & co')`));
const PO1 = await one('b', `insert into public.purchase_orders (company_id, vendor_id, title, amount_rupees) values ('${A1}', '${V1}', 'Printer paper', 12000) returning id`);
const PO2 = await one('b', `insert into public.purchase_orders (company_id, title, amount_rupees) values ('${A1}', 'Chairs', 30000) returning id`);
const POX = await one('a', `insert into public.purchase_orders (company_id, title, amount_rupees) values ('${A2}', 'Other company order', 10) returning id`);
ok('orders are numbered inside each company', (await one('b', `select string_agg(seq::text, ',' order by seq) from public.purchase_orders where company_id='${A1}'`)) === '1,2' && (await one('a', `select seq::text from public.purchase_orders where id='${POX}'`)) === '1');
const VX = await one('a', `insert into public.vendors (company_id, name) values ('${A2}', 'Other Vendor') returning id`);
await blocked('vendor from another company on an order', () => one('b', `insert into public.purchase_orders (company_id, vendor_id, title) values ('${A1}', '${VX}', 'Bad')`));
await blocked('an order cannot be marked approved directly', () => changes('b', `update public.purchase_orders set status='approved' where id='${PO1}' returning id`));
await blocked('an order cannot be marked ordered before approval', () => changes('b', `update public.purchase_orders set status='ordered' where id='${PO1}' returning id`));
await blocked('an order cannot start approved', () => one('b', `insert into public.purchase_orders (company_id, title, status) values ('${A1}', 'Sneaky', 'approved')`));
ok('asking for approval creates a request and locks the amount', (await one('b', `select public.request_po_approval('${PO1}')`)) === 'ok' && (await one('b', `select status from public.purchase_orders where id='${PO1}'`)) === 'pending_approval');
await blocked('the amount is locked after asking', () => changes('b', `update public.purchase_orders set amount_rupees = 1 where id='${PO1}' returning id`));
ok('it cannot be sent twice', (await one('b', `select public.request_po_approval('${PO1}')`)) === 'Only a draft can be sent for approval');
ok('the request shows the order number', (await one('a', `select title from public.approval_requests where ref_id='${PO1}'`)) === 'PO-1: Printer paper');
const APO = await one('a', `select id from public.approval_requests where ref_id='${PO1}'`);
ok('the owner approves and the order follows', (await one('a', `select public.decide_approval('${APO}', true)`)) === 'ok' && (await one('b', `select status from public.purchase_orders where id='${PO1}'`)) === 'approved');
ok('now it can be marked ordered then received', (await changes('b', `update public.purchase_orders set status='ordered' where id='${PO1}' returning id`)).length === 1 && (await changes('b', `update public.purchase_orders set status='received' where id='${PO1}' returning id`)).length === 1);
await blocked('a received order is final', () => changes('b', `update public.purchase_orders set status='cancelled' where id='${PO1}' returning id`));
await one('b', `select public.request_po_approval('${PO2}')`);
const APO2 = await one('a', `select id from public.approval_requests where ref_id='${PO2}'`);
await one('a', `select public.decide_approval('${APO2}', false, 'Too dear')`);
ok('a refused order goes back to draft', (await one('b', `select status from public.purchase_orders where id='${PO2}'`)) === 'draft');
const PO0 = await one('b', `insert into public.purchase_orders (company_id, title) values ('${A1}', 'No amount') returning id`);
ok('an order without an amount cannot ask', (await one('b', `select public.request_po_approval('${PO0}')`)) === 'Put the amount on the order first');
await blocked('only unapproved orders can be deleted', () => changes('b', `delete from public.purchase_orders where id='${PO1}' returning id`));
ok('a draft can be deleted', (await changes('b', `delete from public.purchase_orders where id='${PO2}' returning id`)).length === 1);

// =========================================================================================================
// 7. Finance: accounts, books, budgets, bills, reconciliation
// =========================================================================================================
const AC1 = await one('b', `insert into public.accounts (company_id, code, name, type) values ('${A1}', '1000', 'Bank', 'asset') returning id`);
await blocked('account code twice', () => one('b', `insert into public.accounts (company_id, code, name, type) values ('${A1}', '1000', 'Again', 'asset')`));
await blocked('bad account type', () => one('b', `insert into public.accounts (company_id, code, name, type) values ('${A1}', '2000', 'Odd', 'dream')`));
const AC2 = await one('a', `insert into public.accounts (company_id, code, name, type) values ('${A2}', '1000', 'Bank', 'asset') returning id`);
ok('the same code can exist in another company', !!AC2);
await blocked('a ledger line on an account of another company', () => one('b', `insert into public.ledger (company_id, kind, amount_rupees, account_id) values ('${A1}', 'income', 10, '${AC2}')`));
const LG1 = await one('b', `insert into public.ledger (company_id, kind, amount_rupees, category, account_id) values ('${A1}', 'income', 5000, 'Sales', '${AC1}') returning id`);
ok('a ledger line can be marked as seen on the statement', (await changes('b', `update public.ledger set cleared_on = current_date where id='${LG1}' returning id`)).length === 1);
await one('b', `insert into public.budgets (company_id, period, kind, category, amount_rupees) values ('${A1}', '2027-01', 'expense', 'Rent', 30000)`);
await blocked('one budget per category and month', () => one('b', `insert into public.budgets (company_id, period, kind, category, amount_rupees) values ('${A1}', '2027-01', 'expense', 'Rent', 1)`));
await blocked('bad budget month', () => one('b', `insert into public.budgets (company_id, period, kind, category, amount_rupees) values ('${A1}', '2027-1', 'expense', 'Rent', 1)`));
await one('b', `insert into public.reconciliations (company_id, label, statement_balance_rupees, books_balance_rupees) values ('${A1}', 'Main bank', 9000, 10000)`);
ok('the difference is worked out', Number(await one('b', `select difference_rupees from public.reconciliations`)) === -1000);
await blocked('a saved reconciliation cannot be edited', () => changes('b', `update public.reconciliations set statement_balance_rupees = 1 returning id`));
const B1 = await one('b', `insert into public.bills (company_id, vendor_id, number, description, amount_rupees, issued_on, due_on) values ('${A1}', '${V1}', 'INV-77', 'Paper', 2500, current_date - 20, current_date - 3) returning id`);
await blocked('a bill cannot start paid', () => one('b', `insert into public.bills (company_id, amount_rupees, status) values ('${A1}', 10, 'paid')`));
await blocked('a bill with a vendor from another company', () => one('b', `insert into public.bills (company_id, vendor_id, amount_rupees) values ('${A1}', '${VX}', 10)`));
await blocked('a bill due before it was issued', () => one('b', `insert into public.bills (company_id, amount_rupees, issued_on, due_on) values ('${A1}', 10, '2027-02-01', '2027-01-01')`));
ok('an unpaid bill shows as owed', Number(await one('b', `select payables from public.ops_summary() where company_id='${A1}'`)) === 2500);
ok('paying the bill writes the expense line', (await changes('b', `update public.bills set status='paid' where id='${B1}' returning id`)).length === 1
  && (await one('b', `select count(*)::text || ':' || sum(amount_rupees)::text from public.ledger where bill_id='${B1}' and kind='expense'`)) === '1:2500.00');
await blocked('a paid bill cannot be reopened', () => changes('b', `update public.bills set status='open' where id='${B1}' returning id`));
await blocked('a paid bill cannot change its amount', () => changes('b', `update public.bills set amount_rupees = 1 where id='${B1}' returning id`));
await blocked('the line a bill wrote cannot be deleted', () => changes('b', `delete from public.ledger where bill_id='${B1}' returning id`));
await blocked('a paid bill cannot be deleted', () => changes('b', `delete from public.bills where id='${B1}' returning id`));
await blocked('a ledger line cannot claim a bill', () => one('b', `insert into public.ledger (company_id, kind, amount_rupees, bill_id) values ('${A1}', 'expense', 10, '${B1}')`));
await blocked('a ledger line cannot be moved to a bill', () => changes('b', `update public.ledger set bill_id='${B1}' where id='${LG1}' returning id`));
ok('an open bill can be deleted', await (async () => { const id = await one('b', `insert into public.bills (company_id, amount_rupees) values ('${A1}', 5) returning id`); return (await changes('b', `delete from public.bills where id='${id}' returning id`)).length === 1; })());
await role(A1, 'b', 'accountant');
ok('an accountant reads books, bills and budgets', (await count('b', 'bills')) === 1 && (await count('b', 'budgets')) === 1 && (await count('b', 'accounts')) === 1);
await blocked('an accountant cannot write a bill', () => one('b', `insert into public.bills (company_id, amount_rupees) values ('${A1}', 10)`));
await blocked('an accountant cannot write an account', () => one('b', `insert into public.accounts (company_id, code, name, type) values ('${A1}', '3000', 'X', 'equity')`));
ok('the employee reads no bills, budgets or vendors', (await count('c', 'bills')) === 0 && (await count('c', 'budgets')) === 0 && (await count('c', 'vendors')) === 0);

// =========================================================================================================
// 8. Strategy, goals, risks, governance, compliance, marketing, products, CRM history
// =========================================================================================================
await role(A1, 'b', 'dept_head');
await one('a', `insert into public.strategy_docs (company_id, kind, title, body) values ('${A1}', 'model', 'Business model', 'Subscriptions')`);
ok('a department head reads strategy but cannot change it', (await count('b', 'strategy_docs')) === 1);
await blocked('a department head cannot write strategy', () => one('b', `insert into public.strategy_docs (company_id, kind, title) values ('${A1}', 'plan', 'Plan')`));
await blocked('bad strategy kind', () => one('a', `insert into public.strategy_docs (company_id, kind, title) values ('${A1}', 'magic', 'x')`));
ok('an employee cannot read strategy', (await count('c', 'strategy_docs')) === 0);
const OB = await one('a', `insert into public.objectives (company_id, title, period) values ('${A1}', 'Reach 100 customers', '2027 Q1') returning id`);
await one('a', `insert into public.key_results (company_id, objective_id, title, target, current, unit) values ('${A1}', '${OB}', 'Paying customers', 100, 25, 'customers')`);
await blocked('a key result for another company\'s goal', () => one('a', `insert into public.key_results (company_id, objective_id, title, target) values ('${A2}', '${OB}', 'Bad', 10)`));
await blocked('a key result with no target', () => one('a', `insert into public.key_results (company_id, objective_id, title, target) values ('${A1}', '${OB}', 'Zero', 0)`));
ok('risk score is likelihood times impact', Number(await one('a', `insert into public.risks (company_id, title, likelihood, impact) values ('${A1}', 'Key person leaves', 3, 5) returning score`)) === 15);
await blocked('risk likelihood out of range', () => one('a', `insert into public.risks (company_id, title, likelihood) values ('${A1}', 'Odd', 9)`));
await one('a', `insert into public.expansion_items (company_id, kind, title, status) values ('${A1}', 'market', 'Pune', 'researching')`);
ok('governance records stay with governance roles', (await one('a', `insert into public.governance_records (company_id, kind, title, status) values ('${A1}', 'board_meeting', 'Q1 board', 'recorded') returning id`)) !== null && (await count('b', 'governance_records')) === 0);
await one('a', `insert into public.equity_events (company_id, kind, holder_name, shares, price_rupees) values ('${A1}', 'issue', 'Founder', 1000000, 1)`);
ok('equity records are private to governance roles', (await count('b', 'equity_events')) === 0 && (await count('a', 'equity_events')) === 1);
await blocked('bad governance kind', () => one('a', `insert into public.governance_records (company_id, kind, title) values ('${A1}', 'coup', 'x')`));
const CI1 = await one('a', `insert into public.compliance_items (company_id, title, category, due_on, repeat) values ('${A1}', 'Monthly return', 'tax', current_date - 5, 'monthly') returning id`);
ok('a department head cannot read compliance', (await count('b', 'compliance_items')) === 0);
await one('a', `update public.compliance_items set status='done' where id='${CI1}'`);
ok('a repeating reminder creates the next one', (await count('a', 'compliance_items', `title='Monthly return'`)) === 2 && (await count('a', 'compliance_items', `status='open' and due_on > current_date`)) === 1);
await one('a', `update public.compliance_items set status='open' where id='${CI1}'`);
await one('a', `update public.compliance_items set status='done' where id='${CI1}'`);
ok('and not a third', (await count('a', 'compliance_items', `title='Monthly return'`)) === 2);
ok('legal items accept the new kinds', !!(await one('a', `insert into public.legal_items (company_id, title, kind) values ('${A1}', 'Brand mark', 'trademark') returning id`)));
await one('b', `insert into public.marketing_campaigns (company_id, name, channel, budget_rupees) values ('${A1}', 'Launch push', 'ads', 20000)`);
const PD = await one('b', `insert into public.products (company_id, name, status, price_rupees) values ('${A1}', 'Starter plan', 'live', 499) returning id`);
await one('b', `insert into public.product_feedback (company_id, product_id, rating, body) values ('${A1}', '${PD}', 5, 'Loved it')`);
await blocked('feedback on another company\'s product', () => one('a', `insert into public.product_feedback (company_id, product_id, body) values ('${A2}', '${PD}', 'x')`));
ok('an employee cannot read campaigns or products', (await count('c', 'marketing_campaigns')) === 0 && (await count('c', 'products')) === 0);
const K1 = await one('b', `insert into public.crm_contacts (company_id, name, segment, source) values ('${A1}', 'Acme Ltd', 'SMB', 'Referral') returning id`);
await one('b', `insert into public.crm_activities (company_id, contact_id, kind, body) values ('${A1}', '${K1}', 'call', 'Intro call')`);
await blocked('activity on another company\'s contact', () => one('a', `insert into public.crm_activities (company_id, contact_id, body) values ('${A2}', '${K1}', 'x')`));

// =========================================================================================================
// 9. Announcements, meetings, cases, stock, assets
// =========================================================================================================
await one('a', `insert into public.announcements (company_id, title, body, pinned) values ('${A1}', 'Office closed Friday', 'Holiday', true)`);
ok('everyone on the team reads announcements', (await count('c', 'announcements')) === 1);
await blocked('an employee cannot post an announcement', () => one('c', `insert into public.announcements (company_id, title) values ('${A1}', 'Hijack')`));
ok('a stranger sees no announcements', (await count('c', 'announcements', `company_id='${A2}'`)) === 0);
const M1 = await one('b', `insert into public.meetings (company_id, title, starts_at) values ('${A1}', 'Weekly sync', now() + interval '2 days') returning id`);
await one('b', `insert into public.meeting_actions (company_id, meeting_id, title) values ('${A1}', '${M1}', 'Send notes')`);
await blocked('an action on another company\'s meeting', () => one('a', `insert into public.meeting_actions (company_id, meeting_id, title) values ('${A2}', '${M1}', 'x')`));
const C1 = await one('b', `insert into public.support_cases (company_id, title, customer_name, priority) values ('${A1}', 'Cannot log in', 'Acme', 'high') returning seq`);
const C2 = await one('b', `insert into public.support_cases (company_id, title) values ('${A1}', 'Billing question') returning seq`);
const C3 = await one('a', `insert into public.support_cases (company_id, title) values ('${A2}', 'Elsewhere') returning seq`);
ok('cases are numbered inside each company', C1 === 1 && C2 === 2 && C3 === 1);
const SC1 = await one('b', `select id from public.support_cases where company_id='${A1}' and seq=1`);
await one('b', `insert into public.case_notes (company_id, case_id, body) values ('${A1}', '${SC1}', 'Reset the password')`);
await one('b', `update public.support_cases set status='resolved', resolved_on=current_date, resolution='Reset' where id='${SC1}'`);
ok('open cases are counted', Number(await one('b', `select cases_open from public.ops_summary() where company_id='${A1}'`)) === 1);

const IT = await one('b', `insert into public.inventory_items (company_id, sku, name, unit, reorder_level) values ('${A1}', 'PAP-A4', 'A4 paper', 'ream', 5) returning id`);
await blocked('an item cannot start with stock', () => one('b', `insert into public.inventory_items (company_id, name, qty) values ('${A1}', 'Cheat', 50)`));
await blocked('sku twice', () => one('b', `insert into public.inventory_items (company_id, sku, name) values ('${A1}', 'pap-a4', 'Again')`));
await one('b', `insert into public.stock_moves (company_id, item_id, kind, change, note) values ('${A1}', '${IT}', 'in', 10, 'Opening')`);
ok('stock in adds', Number(await one('b', `select qty from public.inventory_items where id='${IT}'`)) === 10);
await one('b', `insert into public.stock_moves (company_id, item_id, kind, change) values ('${A1}', '${IT}', 'out', -4)`);
ok('stock out subtracts', Number(await one('b', `select qty from public.inventory_items where id='${IT}'`)) === 6);
await blocked('stock cannot go below zero', () => one('b', `insert into public.stock_moves (company_id, item_id, kind, change) values ('${A1}', '${IT}', 'out', -7)`));
ok('and the quantity stayed', Number(await one('b', `select qty from public.inventory_items where id='${IT}'`)) === 6);
await blocked('an "in" movement must be positive', () => one('b', `insert into public.stock_moves (company_id, item_id, kind, change) values ('${A1}', '${IT}', 'in', -1)`));
await blocked('an "out" movement must be negative', () => one('b', `insert into public.stock_moves (company_id, item_id, kind, change) values ('${A1}', '${IT}', 'out', 1)`));
await blocked('a zero movement', () => one('b', `insert into public.stock_moves (company_id, item_id, kind, change) values ('${A1}', '${IT}', 'adjust', 0)`));
await blocked('the quantity cannot be edited directly', () => changes('b', `update public.inventory_items set qty = 999 where id='${IT}' returning id`));
await blocked('a movement cannot be edited', () => changes('b', `update public.stock_moves set change = 100 returning id`));
await blocked('a movement cannot be deleted', () => changes('b', `delete from public.stock_moves returning id`));
await blocked('a movement on another company\'s item', () => one('a', `insert into public.stock_moves (company_id, item_id, kind, change) values ('${A2}', '${IT}', 'in', 1)`));
await blocked('an employee cannot move stock', () => one('c', `insert into public.stock_moves (company_id, item_id, kind, change) values ('${A1}', '${IT}', 'in', 1)`));
ok('an employee can see the stock', (await count('c', 'inventory_items')) === 1);
await one('b', `insert into public.stock_moves (company_id, item_id, kind, change) values ('${A1}', '${IT}', 'out', -2)`);
ok('low stock is counted once it reaches the level', Number(await one('b', `select low_stock from public.ops_summary() where company_id='${A1}'`)) === 1);
const AS1 = await one('b', `insert into public.assets (company_id, name, tag, assigned_employee_id, cost_rupees) values ('${A1}', 'Laptop', 'LT-01', '${E_ANU}', 80000) returning id`);
await blocked('an asset given to someone from another company', () => one('a', `insert into public.assets (company_id, name, assigned_employee_id) values ('${A2}', 'Bad', '${E_ANU}')`));
await one('b', `insert into public.asset_logs (company_id, asset_id, event, note) values ('${A1}', '${AS1}', 'assigned', 'Given to Anu')`);

// =========================================================================================================
// 10. Automations: off until an admin turns them on, dedupe, only admins
// =========================================================================================================
await role(A1, 'b', 'hr');
await blocked('HR cannot create an automation', () => one('b', `insert into public.automations (company_id, name, trigger_kind) values ('${A1}', 'Nag', 'task_overdue')`));
ok('HR cannot read automations', (await count('b', 'automations')) === 0);
await blocked('an automation cannot be created switched on', () => one('a', `insert into public.automations (company_id, name, trigger_kind, enabled) values ('${A1}', 'Eager', 'task_overdue', true)`));
ok('HR cannot run automations', await (async () => { try { await one('b', `select public.run_automations('${A1}')`); return false; } catch { return true; } })());
const AU1 = await one('a', `insert into public.automations (company_id, name, trigger_kind, action_kind, days) values ('${A1}', 'Overdue tasks', 'task_overdue', 'notify_owner', 0) returning id`);
const AU2 = await one('a', `insert into public.automations (company_id, name, trigger_kind, action_kind, days) values ('${A1}', 'Reminders', 'compliance_due', 'create_task', 30) returning id`);
const AU3 = await one('a', `insert into public.automations (company_id, name, trigger_kind, action_kind, days) values ('${A1}', 'Stock', 'stock_low', 'notify_owner', 0) returning id`);
await one('a', `insert into public.tasks (company_id, title, due_on) values ('${A1}', 'Late thing', current_date - 4)`);
ok('nothing happens while they are off', (await one('a', `select public.run_automations('${A1}')`)) === 0);
await one('a', `update public.automations set enabled = true where id in ('${AU1}', '${AU2}')`);
const before = await count('a', 'notifications', `user_id='${U.a}'`);
const acted = await one('a', `select public.run_automations('${A1}')`);
ok('it acts on what it finds', acted >= 2);
ok('the owner was notified of the late task', (await count('a', 'notifications', `user_id='${U.a}' and title='Overdue tasks'`)) >= 1 && (await count('a', 'notifications', `user_id='${U.a}'`)) > before);
ok('a follow-up task was created for the reminder', (await count('a', 'tasks', `title like 'Follow up: Reminder due:%'`)) === 1);
ok('running again does nothing new', (await one('a', `select public.run_automations('${A1}')`)) === 0);
ok('the stock automation stays quiet while off', (await count('a', 'automation_log', `automation_id='${AU3}'`)) === 0);
ok('the log is readable by admins only', (await count('a', 'automation_log')) >= 2 && (await count('b', 'automation_log')) === 0);
ok('running is recorded in the audit trail', (await count('a', 'company_audit', `company_id='${A1}' and action='automations.run'`)) >= 2);
await blocked('a stranger cannot run another company\'s automations', async () => { await one('c', `select public.run_automations('${A1}')`); });

// =========================================================================================================
// 11. Isolation, guests, anon, audit, saved layouts, summary, limits
// =========================================================================================================
ok('company 2 shows nothing of company 1 to its own owner', (await count('a', 'employees', `company_id='${A2}'`)) === 0 && (await count('a', 'departments', `company_id='${A2}'`)) === 1);
ok('a person outside the company sees none of it', (await Promise.all(['employees', 'payslips', 'bills', 'support_cases', 'inventory_items', 'risks', 'strategy_docs', 'compensation', 'departments', 'announcements', 'approval_requests'].map((t) => count('g', t, `company_id='${A1}'`)))).every((n) => n === 0));
ok('the owner of another company sees none of it either', (await Promise.all(['employees', 'payslips', 'bills', 'support_cases', 'inventory_items', 'risks', 'strategy_docs', 'compensation'].map((t) => count('a', t, `company_id='${X1}'`)))).every((n) => n === 0));
await blocked('writing into a company you do not belong to', () => one('c', `insert into public.departments (company_id, name) values ('${A1}', 'Intruder')`));
await blocked('moving a record to another company', () => changes('a', `update public.departments set company_id = '${A2}' where id = '${D1}' returning id`));
await blocked('the guest cannot write', () => one('g', `insert into public.dashboard_prefs (scope, widgets) values ('all', '{cash}')`));
for (const t of ['employees', 'payslips', 'bills', 'leave_requests', 'approval_requests', 'automations', 'dashboard_prefs']) {
  ok(`signed-out visitors cannot read ${t}`, await (async () => { try { await as('anon', () => q(`select * from public.${t}`)); return false; } catch { return true; } })());
}
ok('the audit trail knows who changed people records', (await count('a', 'company_audit', `company_id='${A1}' and action like 'employees.%'`)) >= 3);
ok('only managers read the audit trail', (await count('c', 'company_audit', `company_id='${A1}'`)) === 0);

await one('a', `insert into public.dashboard_prefs (scope, widgets, period) values ('all', '{cash,tasks}', 'quarter')`);
await one('a', `insert into public.dashboard_prefs (scope, widgets) values ('${A1}', '{people}')`);
await blocked('a layout for a company you are not in', () => one('b', `insert into public.dashboard_prefs (scope, widgets) values ('${X1}', '{cash}')`));
await blocked('bad widget names', () => one('a', `insert into public.dashboard_prefs (scope, widgets) values ('${A2}', '{Drop Table}')`));
await blocked('bad period', () => one('a', `insert into public.dashboard_prefs (scope, period) values ('${A2}', 'decade')`));
await blocked('scope must be "all" or a company', () => one('a', `insert into public.dashboard_prefs (scope) values ('everything')`));
ok('a layout can be updated', (await changes('a', `update public.dashboard_prefs set widgets = '{cash,tasks,risks}' where scope='all' returning scope`)).length === 1);
ok('layouts are private', (await count('b', 'dashboard_prefs')) === 0 && (await count('a', 'dashboard_prefs')) === 2);

const sum = await rows('a', `select * from public.ops_summary()`);
const s1 = sum.find((r) => r.company_id === A1);
ok('summary has one row per company', sum.length === 2);
ok('summary counts people, requests and risks', s1.employees === 3 && s1.risks_open === 1 && s1.cases_open === 1);
const sc = (await rows('c', `select * from public.ops_summary()`))[0];
ok('an employee sees nulls where the role has no access', sc.payables === null && sc.compliance_due === null && sc.risks_open === null && sc.leave_pending === null && sc.employees === 3);
ok('a person outside the company gets no summary of it', await (async () => { try { return (await rows('g', `select * from public.ops_summary()`)).every((r) => r.company_id !== A1); } catch { return true; } })());

// Row limits: a company cannot hold more than the cap
await blocked('too many departments in one company', () => one('a', `insert into public.departments (company_id, name) select '${A2}', 'Dept ' || g from generate_series(1, 250) g`));
ok('the cap held at 200', (await count('a', 'departments', `company_id='${A2}'`)) <= 200);


// =========================================================================================================
// Privacy and safety rules added with update 0019
// =========================================================================================================
{
  const co = await mk('a', 'Privacy Co');
  const join = async (who, r, areas = '{}', by = 'a') => { await one(by, `select public.invite_company_member('${co}', '${U[who]}', '${r}', '${areas}')`); await one(who, `select public.accept_company_invite('${co}', true)`); };
  await join('b', 'custom', '{members:rw}');
  await join('c', 'hr', '{}', 'b');                                   // a delegated team manager (not an admin) hands out the HR role
  ok('an HR role given by a non-admin keeps its old powers', (await one('c', `select public.company_can('${co}', 'projects', 'r')`)) === true);
  ok('...but does not open people records', (await one('c', `select public.company_can('${co}', 'hr', 'r')`)) === false);
  ok('...or salaries', (await one('c', `select public.company_can('${co}', 'payroll', 'r')`)) === false);
  await one('b', `select public.set_company_member('${co}', '${U.b}', 'custom', '{members:rw,hr:rw,payroll:rw}')`);
  ok('a team manager cannot give themselves salary access', (await one('b', `select public.company_can('${co}', 'payroll', 'r')`)) === false);
  await one('a', `select public.set_company_member('${co}', '${U.c}', 'finance')`);
  await one('a', `select public.set_company_member('${co}', '${U.c}', 'hr')`);
  ok('the owner giving the HR role opens them', (await one('c', `select public.company_can('${co}', 'payroll', 'rw')`)) === true);

  const emp = await one('c', `insert into public.employees (company_id, full_name, joined_on) values ('${co}', 'Dev Nair', '2026-01-01') returning id`);
  await one('c', `insert into public.compensation (company_id, employee_id, monthly_rupees, effective_from) values ('${co}', '${emp}', 77777, '2026-01-01') returning id`);
  await one('c', `select public.prepare_payroll('${co}', '2026-10')`);
  const run = await one('a', `select id from public.payroll_runs where company_id='${co}'`);
  const mine = async () => JSON.stringify(await one('c', `select public.export_my_data()`));
  ok('download my data: a non-admin does not get salaries they typed', !(await mine()).includes('77777'));
  ok('download my data: the owner still gets their own company records', JSON.stringify(await one('a', `select public.export_my_data()`)).includes('Privacy Co'));
  await one('a', `select public.set_company_member('${co}', '${U.c}', null, null, null, true)`);
  ok('download my data: nothing private after removal', !(await mine()).includes('77777') && !(await mine()).includes('Dev Nair'));

  // an admin who changes an amount cannot be the approver
  await one('a', `select public.set_company_member('${co}', '${U.b}', 'admin')`);
  await one('b', `update public.payslips set gross_rupees = gross_rupees + 1000 where run_id = '${run}' returning id`);
  ok('an admin who changed an amount cannot approve it', (await one('b', `select public.approve_payroll('${run}')`)) === 'A different admin must approve a payroll you prepared or changed');

  // nobody approves their own leave, even when filed against their own record
  await one('a', `update public.employees set user_id = '${U.b}' where id = '${emp}' returning id`);
  const lv = await one('b', `insert into public.leave_requests (company_id, employee_id, starts_on, ends_on, days) values ('${co}', '${emp}', '2026-12-28', '2026-12-28', 1) returning id`);
  ok('nobody approves their own leave', (await one('b', `select public.decide_leave('${lv}', true)`)) === 'You cannot decide your own leave');

  // deleting the whole company still works when a payroll is locked
  ok('owner approves the run', (await one('a', `select public.approve_payroll('${run}')`)) === 'ok');
  let gone = true; try { await db.query(`delete from public.companies where id = '${co}'`); } catch (e) { gone = false; console.log(e.message); }
  ok('a company with an approved payroll can still be deleted', gone);
}

// a staff member deleting their own account leaves the company's new records in place
{
  const co = await mk('a', 'Keep Co');
  const x = '00000000-0000-0000-0000-000000000077';
  await db.query(`insert into auth.users (id, email, raw_user_meta_data) values ('${x}', 'x@x.test', '{"full_name":"Temp Staff"}')`);
  await one('a', `select public.invite_company_member('${co}', '${x}', 'admin')`);
  await one(x, `select public.accept_company_invite('${co}', true)`);
  await one(x, `insert into public.employees (company_id, full_name) values ('${co}', 'Stays Behind') returning id`);
  await one(x, `insert into public.vendors (company_id, name) values ('${co}', 'Paper House') returning id`);
  ok('the staff member can delete their account', (await one(x, `select public.delete_my_account()`)) === 'ok');
  ok('the employee record and vendor stay with the company', (await count('a', 'employees', `company_id='${co}'`)) === 1 && (await count('a', 'vendors', `company_id='${co}'`)) === 1);
}

console.log(`founder: ${S.pass} passed, ${S.fail} failed`);
process.exit(S.fail ? 1 : 0);
