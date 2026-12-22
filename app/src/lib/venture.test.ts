import { test } from 'node:test';
import assert from 'node:assert/strict';
import { alertsFor, buildTree, canDo, groupTotals, roleAllows, type Summary, auditLabel } from './ventureCore.ts';

test('role table matches the database function', () => {
  // Same cases the database test checks (supabase/tests/venture.mjs).
  assert.ok(roleAllows('owner', [], 'members', 'rw') && roleAllows('director', [], 'legal', 'rw') && roleAllows('admin', [], 'governance', 'rw'));
  assert.ok(roleAllows('finance', [], 'finance', 'rw') && roleAllows('finance', [], 'sales', 'r') && !roleAllows('finance', [], 'sales', 'rw'));
  assert.ok(!roleAllows('finance', [], 'governance', 'r') && !roleAllows('finance', [], 'members', 'r'));
  assert.ok(roleAllows('employee', [], 'projects', 'r') && !roleAllows('employee', [], 'projects', 'rw') && !roleAllows('employee', [], 'finance', 'r'));
  assert.ok(roleAllows('accountant', [], 'finance', 'r') && !roleAllows('accountant', [], 'finance', 'rw'));
  assert.ok(roleAllows('dept_head', [], 'projects', 'rw') && roleAllows('dept_head', [], 'sales', 'rw') && !roleAllows('dept_head', [], 'finance', 'r'));
  assert.ok(roleAllows('hr', [], 'projects', 'r') && !roleAllows('consultant', [], 'finance', 'r'));
  assert.ok(roleAllows('custom', ['legal:r'], 'legal', 'r') && !roleAllows('custom', ['legal:r'], 'legal', 'rw') && !roleAllows('custom', ['legal:r'], 'finance', 'r'));
  assert.ok(roleAllows('custom', ['finance:rw'], 'finance', 'r') && roleAllows('custom', ['finance:rw'], 'finance', 'rw'));
  assert.ok(!roleAllows('custom', [], 'projects', 'r') && !roleAllows('nobody', [], 'projects', 'r'));
});
test('the owner can do everything even without a role row', () => {
  assert.ok(canDo({ role: 'employee', areas: [], is_owner: true }, 'finance', 'rw'));
  assert.ok(!canDo(null, 'finance'));
});

const S = (o: Partial<Summary>): Summary => ({ company_id: 'x', income: 0, expense: 0, receivable: 0, pipeline: 0, projects_active: 0, tasks_open: 0, tasks_overdue: 0, team: 1, ...o });
test('group totals add up what you may see and count what you may not', () => {
  const t = groupTotals([S({ income: 1000, expense: 400, receivable: 50, pipeline: 200, projects_active: 2, tasks_open: 5, tasks_overdue: 1, team: 3 }),
    S({ income: null, expense: null, receivable: null, pipeline: null, projects_active: 1, tasks_open: 2, tasks_overdue: 0, team: 2 }),
    S({ income: 250, expense: 0, receivable: 0, pipeline: null, projects_active: null, tasks_open: null, tasks_overdue: null, team: 1 })]);
  assert.equal(t.income, 1250); assert.equal(t.expense, 400); assert.equal(t.profit, 850); assert.equal(t.receivable, 50);
  assert.equal(t.pipeline, 200); assert.equal(t.projects, 3); assert.equal(t.tasksOpen, 7); assert.equal(t.overdue, 1); assert.equal(t.team, 6);
  assert.deepEqual(t.hidden, { finance: 1, sales: 2, projects: 1 }); assert.equal(t.companies, 3);
});
test('alerts only report what the numbers show', () => {
  assert.deepEqual(alertsFor({ status: 'approved', archived_at: null }, S({})), []);
  assert.deepEqual(alertsFor({ status: 'pending', archived_at: null }, S({ tasks_overdue: 2, receivable: 10 })), ['Waiting for DEDRO approval', '2 overdue tasks', 'Invoices waiting for payment']);
  assert.deepEqual(alertsFor({ status: 'approved', archived_at: null }, undefined), []);
});
test('group structure lists parents first and keeps orphans on top', () => {
  const list = [
    { id: 'c', parent_company_id: 'a' }, { id: 'a', parent_company_id: null }, { id: 'b', parent_company_id: 'a' },
    { id: 'd', parent_company_id: 'c' }, { id: 'e', parent_company_id: 'missing' },
  ];
  const t = buildTree(list);
  assert.deepEqual(t.map((x) => `${x.id}${x.depth}`), ['a0', 'c1', 'd2', 'b1', 'e0']);
  assert.equal(t.length, list.length);
});
test('a broken loop in the data can never hang the screen', () => {
  const t = buildTree([{ id: 'a', parent_company_id: 'b' }, { id: 'b', parent_company_id: 'a' }]);
  assert.ok(t.length <= 2);
});
test('activity log lines are in plain words', () => {
  assert.equal(auditLabel('member.role', 'finance'), 'Changed a role (Finance manager)');
  assert.equal(auditLabel('company.archive'), 'Archived the company');
  assert.equal(auditLabel('ledger.delete', 'abc'), 'Deleted a money entry');
  assert.equal(auditLabel('invoices.insert'), 'Added an invoice');
  assert.equal(auditLabel('something.else'), 'something.else');
});

test('the areas added by update 19 follow the database', () => {
  assert.ok(roleAllows('hr', [], 'payroll', 'rw') && roleAllows('hr', [], 'ops', 'r') && !roleAllows('hr', [], 'ops', 'rw'));
  assert.ok(roleAllows('finance', [], 'procurement', 'rw') && roleAllows('finance', [], 'payroll', 'r') && !roleAllows('finance', [], 'hr', 'r'));
  assert.ok(roleAllows('dept_head', [], 'ops', 'rw') && roleAllows('dept_head', [], 'strategy', 'r') && !roleAllows('employee', [], 'payroll', 'r'));
});
