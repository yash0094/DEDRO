/**
 * The Founder tools that sit on the update 19 tables, described as data. One screen (app/ws/[module].tsx) draws them all.
 * The database decides who may read and change what; these rules only hide buttons that would be refused.
 */
export type OpsArea = 'hr' | 'payroll' | 'ops' | 'procurement' | 'strategy' | 'finance' | 'sales' | 'projects' | 'governance' | 'legal';
export type Field = {
  k: string; l: string; t?: 'text' | 'multi' | 'num' | 'date' | 'datetime' | 'choice' | 'ref' | 'bool';
  o?: string[]; ref?: { table: string; label: string }; req?: boolean; def?: string; createOnly?: boolean; hint?: string;
};
export type Module = {
  key: string; table: string; title: string; icon: string; group: string; desc: string;
  /** Who may change: an area, or 'member' (any team member, own requests) or 'admin' (owner, director, administrator). */
  write: OpsArea | 'member' | 'admin';
  read: (OpsArea | 'member' | 'admin')[];
  fields: Field[]; order: [string, boolean]; heading: string; lines?: string[]; money?: string; status?: string;
  edit?: boolean; remove?: boolean;
};

const f = (k: string, l: string, extra: Partial<Field> = {}): Field => ({ k, l, t: 'text', ...extra });
const d = (k: string, l: string, extra: Partial<Field> = {}): Field => f(k, l, { t: 'date', ...extra });
const n = (k: string, l: string, extra: Partial<Field> = {}): Field => f(k, l, { t: 'num', ...extra });
const m = (k: string, l: string, extra: Partial<Field> = {}): Field => f(k, l, { t: 'multi', ...extra });
const c = (k: string, l: string, o: string[], extra: Partial<Field> = {}): Field => f(k, l, { t: 'choice', o, def: o[0], ...extra });
const r = (k: string, l: string, table: string, label: string, extra: Partial<Field> = {}): Field => f(k, l, { t: 'ref', ref: { table, label }, ...extra });
const emp = (req = true, k = 'employee_id', l = 'Person') => r(k, l, 'employees', 'full_name', { req });

type Spec = Omit<Module, 'edit' | 'remove' | 'read' | 'order'> & { read?: Module['read']; order?: [string, boolean]; edit?: boolean; remove?: boolean };
const mod = (s: Spec): Module => ({ read: [s.write], order: ['created_at', false], edit: true, remove: true, ...s });

export const GROUPS = ['People', 'Operations', 'Money and buying', 'Strategy and records', 'Growth'] as const;

export const MODULES: Module[] = [
  // ---- People ----
  mod({ key: 'employees', table: 'employees', title: 'People records', icon: 'users', group: 'People', desc: 'Your staff list', write: 'hr', read: ['hr', 'payroll'], order: ['full_name', true], heading: 'full_name', lines: ['job_title', 'status'],
    fields: [f('full_name', 'Full name', { req: true }), f('job_title', 'Job title'), f('work_email', 'Work email'), f('phone', 'Phone'), r('department_id', 'Department', 'departments', 'name'), emp(false, 'manager_id', 'Manager'),
      c('employment_type', 'Type', ['full_time', 'part_time', 'contract', 'intern']), c('status', 'Status', ['active', 'on_leave', 'exited']), d('joined_on', 'Joined on'), d('exit_on', 'Left on'), f('location', 'Location'), n('leave_allowance', 'Leave days a year'), m('note', 'Note')] }),
  mod({ key: 'departments', table: 'departments', title: 'Departments', icon: 'building', group: 'People', desc: 'Teams in the company', write: 'hr', read: ['hr', 'ops'], order: ['name', true], heading: 'name', lines: ['note'], fields: [f('name', 'Name', { req: true }), f('note', 'Note')] }),
  mod({ key: 'leave', table: 'leave_requests', title: 'Leave', icon: 'cal', group: 'People', desc: 'Ask for and decide leave', write: 'member', read: ['member'], heading: 'kind', lines: ['starts_on', 'ends_on', 'days'], status: 'status', edit: false, remove: false,
    fields: [c('kind', 'Kind', ['annual', 'sick', 'casual', 'unpaid', 'other']), d('starts_on', 'From', { req: true }), d('ends_on', 'To', { req: true }), n('days', 'Number of days', { req: true }), m('reason', 'Reason')] }),
  mod({ key: 'attendance', table: 'attendance', title: 'Attendance', icon: 'list', group: 'People', desc: 'Who was in', write: 'hr', order: ['on_date', false], heading: 'employee_id', lines: ['on_date', 'status', 'hours'],
    fields: [emp(), d('on_date', 'Date', { req: true }), c('status', 'Status', ['present', 'absent', 'half_day', 'remote', 'leave', 'holiday']), n('hours', 'Hours'), f('note', 'Note')] }),
  mod({ key: 'checklists', table: 'employee_checks', title: 'Joining and leaving', icon: 'shield', group: 'People', desc: 'Onboarding checklists', write: 'hr', heading: 'item', lines: ['employee_id', 'phase', 'done'],
    fields: [emp(), c('phase', 'Stage', ['onboarding', 'offboarding']), f('item', 'What to do', { req: true }), f('done', 'Done', { t: 'bool' })] }),
  mod({ key: 'reviews', table: 'reviews', title: 'Reviews', icon: 'trend', group: 'People', desc: 'Performance reviews', write: 'hr', heading: 'employee_id', lines: ['period', 'rating'],
    fields: [emp(), f('period', 'Period', { req: true, hint: 'For example 2026 H2' }), c('rating', 'Rating out of 5', ['3', '1', '2', '4', '5']), m('summary', 'Summary'), m('goals', 'Goals'), d('reviewed_on', 'Reviewed on')] }),
  mod({ key: 'training', table: 'trainings', title: 'Training', icon: 'doc', group: 'People', desc: 'Courses and certificates', write: 'hr', heading: 'title', lines: ['employee_id', 'status', 'due_on'],
    fields: [emp(), f('title', 'Course', { req: true }), f('provider', 'Provider'), c('status', 'Status', ['planned', 'done']), d('due_on', 'Due'), d('completed_on', 'Completed'), d('certificate_expires_on', 'Certificate expires')] }),
  mod({ key: 'hr-notes', table: 'employee_notes', title: 'HR notes', icon: 'lock', group: 'People', desc: 'Private to HR', write: 'hr', heading: 'body', lines: ['employee_id', 'kind'],
    fields: [emp(), c('kind', 'Kind', ['note', 'praise', 'warning', 'other']), m('body', 'Note', { req: true })] }),
  mod({ key: 'salaries', table: 'compensation', title: 'Salaries', icon: 'wallet', group: 'People', desc: 'Monthly amounts', write: 'payroll', heading: 'employee_id', lines: ['effective_from'], money: 'monthly_rupees',
    fields: [emp(), d('effective_from', 'From date', { req: true }), n('monthly_rupees', 'Monthly pay (₹)', { req: true }), n('allowances_rupees', 'Allowances (₹)', { def: '0' }), n('deductions_rupees', 'Deductions (₹)', { def: '0' }), f('note', 'Note')] }),

  // ---- Operations ----
  mod({ key: 'approvals', table: 'approval_requests', title: 'Approvals', icon: 'shield', group: 'Operations', desc: 'Ask and decide', write: 'member', read: ['member'], heading: 'title', lines: ['kind'], money: 'amount_rupees', status: 'status', edit: false, remove: false,
    fields: [c('kind', 'Kind', ['expense', 'purchase', 'invoice', 'document', 'hiring', 'other']), f('title', 'What needs approval', { req: true }), m('detail', 'Details'), n('amount_rupees', 'Amount (₹)', { def: '0' })] }),
  mod({ key: 'announcements', table: 'announcements', title: 'Announcements', icon: 'mail', group: 'Operations', desc: 'Tell the team', write: 'ops', read: ['member'], heading: 'title', lines: ['body'], fields: [f('title', 'Title', { req: true }), m('body', 'Message'), f('pinned', 'Pinned', { t: 'bool' })] }),
  mod({ key: 'meetings', table: 'meetings', title: 'Meetings', icon: 'cal', group: 'Operations', desc: 'Agenda and minutes', write: 'ops', order: ['starts_at', false], heading: 'title', lines: ['starts_at', 'location'],
    fields: [f('title', 'Title', { req: true }), f('starts_at', 'Starts', { t: 'datetime', req: true }), f('location', 'Where'), f('attendees', 'Who'), m('agenda', 'Agenda'), m('minutes', 'Minutes')] }),
  mod({ key: 'actions', table: 'meeting_actions', title: 'Meeting actions', icon: 'target', group: 'Operations', desc: 'Follow-ups', write: 'ops', heading: 'title', lines: ['meeting_id', 'owner_note', 'due_on', 'done'],
    fields: [r('meeting_id', 'Meeting', 'meetings', 'title', { req: true }), f('title', 'Action', { req: true }), f('owner_note', 'Who'), d('due_on', 'Due'), f('done', 'Done', { t: 'bool' })] }),
  mod({ key: 'support', table: 'support_cases', title: 'Customer support', icon: 'chat', group: 'Operations', desc: 'Customer cases', write: 'ops', heading: 'title', lines: ['customer_name', 'priority'], status: 'status',
    fields: [f('title', 'Problem', { req: true }), f('customer_name', 'Customer'), f('customer_contact', 'Contact'), c('channel', 'Came by', ['email', 'phone', 'chat', 'in_person', 'other']), c('priority', 'Priority', ['normal', 'low', 'high', 'urgent']), c('status', 'Status', ['open', 'in_progress', 'waiting', 'resolved', 'closed']), emp(false, 'assignee_id', 'Given to'), d('resolved_on', 'Solved on'), m('resolution', 'How it was solved')] }),
  mod({ key: 'case-notes', table: 'case_notes', title: 'Case notes', icon: 'doc', group: 'Operations', desc: 'History of a case', write: 'ops', heading: 'body', lines: ['case_id'], fields: [r('case_id', 'Case', 'support_cases', 'title', { req: true }), m('body', 'Note', { req: true })] }),
  mod({ key: 'inventory', table: 'inventory_items', title: 'Stock', icon: 'folder', group: 'Operations', desc: 'Items and levels', write: 'ops', order: ['name', true], heading: 'name', lines: ['sku', 'qty', 'unit', 'reorder_level'],
    fields: [f('name', 'Item', { req: true }), f('sku', 'Code'), f('unit', 'Unit', { def: 'pcs' }), n('qty', 'Quantity now', { def: '0', createOnly: true, hint: 'After this, change it with a stock movement.' }), n('reorder_level', 'Reorder when at', { def: '0' }), n('unit_cost_rupees', 'Cost each (₹)', { def: '0' }), f('location', 'Where'), r('vendor_id', 'Vendor', 'vendors', 'name'), f('note', 'Note')] }),
  mod({ key: 'stock-moves', table: 'stock_moves', title: 'Stock movements', icon: 'list', group: 'Operations', desc: 'In and out', write: 'ops', heading: 'item_id', lines: ['kind', 'change', 'on_date'], edit: false, remove: false,
    fields: [r('item_id', 'Item', 'inventory_items', 'name', { req: true }), c('kind', 'Movement', ['in', 'out', 'adjust']), n('change', 'Quantity', { req: true, hint: 'For an adjustment, write a minus sign to lower it.' }), f('note', 'Note'), d('on_date', 'Date')] }),
  mod({ key: 'assets', table: 'assets', title: 'Assets', icon: 'brief', group: 'Operations', desc: 'Equipment and who has it', write: 'ops', heading: 'name', lines: ['tag', 'assigned_employee_id', 'status'],
    fields: [f('name', 'Asset', { req: true }), f('tag', 'Tag'), f('category', 'Category'), f('serial', 'Serial number'), d('purchased_on', 'Bought on'), n('cost_rupees', 'Cost (₹)', { def: '0' }), emp(false, 'assigned_employee_id', 'Given to'), c('status', 'Status', ['in_use', 'in_store', 'repair', 'retired']), d('warranty_until', 'Warranty until'), f('note', 'Note')] }),
  mod({ key: 'asset-history', table: 'asset_logs', title: 'Asset history', icon: 'doc', group: 'Operations', desc: 'Moves and repairs', write: 'ops', heading: 'asset_id', lines: ['event', 'on_date', 'note'],
    fields: [r('asset_id', 'Asset', 'assets', 'name', { req: true }), c('event', 'What happened', ['assigned', 'returned', 'repair', 'note']), f('note', 'Note'), d('on_date', 'Date')] }),
  mod({ key: 'automations', table: 'automations', title: 'Automations', icon: 'spark', group: 'Operations', desc: 'Reminders you switch on', write: 'admin', read: ['admin'], heading: 'name', lines: ['trigger_kind', 'enabled'],
    fields: [f('name', 'Name', { req: true }), c('trigger_kind', 'When', ['task_overdue', 'invoice_due', 'compliance_due', 'contract_renewal', 'leave_pending', 'approval_pending', 'stock_low']), c('action_kind', 'Then', ['notify_owner', 'create_task']), n('days', 'Days', { def: '0' })] }),
  mod({ key: 'task-links', table: 'task_deps', title: 'Task order', icon: 'list', group: 'Operations', desc: 'One task waits for another', write: 'projects', heading: 'task_id', lines: ['depends_on_id'], edit: false,
    fields: [r('task_id', 'This task', 'tasks', 'title', { req: true }), r('depends_on_id', 'Waits for', 'tasks', 'title', { req: true })] }),
  mod({ key: 'task-comments', table: 'task_comments', title: 'Task comments', icon: 'chat', group: 'Operations', desc: 'Talk about a task', write: 'projects', heading: 'body', lines: ['task_id'], edit: false,
    fields: [r('task_id', 'Task', 'tasks', 'title', { req: true }), m('body', 'Comment', { req: true })] }),

  // ---- Money and buying ----
  mod({ key: 'budgets', table: 'budgets', title: 'Budgets', icon: 'pie', group: 'Money and buying', desc: 'Plan by month', write: 'finance', order: ['period', false], heading: 'category', lines: ['period', 'kind'], money: 'amount_rupees',
    fields: [f('period', 'Month', { req: true, hint: 'Like 2026-12' }), c('kind', 'Kind', ['expense', 'income']), f('category', 'Category', { req: true }), n('amount_rupees', 'Amount (₹)', { req: true })] }),
  mod({ key: 'accounts', table: 'accounts', title: 'Account heads', icon: 'list', group: 'Money and buying', desc: 'Chart of accounts', write: 'finance', order: ['code', true], heading: 'name', lines: ['code', 'type'],
    fields: [f('code', 'Code', { req: true }), f('name', 'Name', { req: true }), c('type', 'Type', ['expense', 'income', 'asset', 'liability', 'equity'])] }),
  mod({ key: 'reconcile', table: 'reconciliations', title: 'Bank check', icon: 'scale', group: 'Money and buying', desc: 'Statement against books', write: 'finance', order: ['statement_on', false], heading: 'label', lines: ['statement_on', 'difference_rupees'], money: 'statement_balance_rupees', edit: false,
    fields: [f('label', 'Account', { def: 'Bank' }), d('statement_on', 'Statement date'), n('statement_balance_rupees', 'Statement balance (₹)', { req: true }), n('books_balance_rupees', 'Your books balance (₹)', { req: true }), f('note', 'Note')] }),
  mod({ key: 'vendors', table: 'vendors', title: 'Vendors', icon: 'handshake', group: 'Money and buying', desc: 'Who you buy from', write: 'procurement', read: ['procurement', 'finance'], order: ['name', true], heading: 'name', lines: ['category', 'contact'], status: 'status',
    fields: [f('name', 'Name', { req: true }), f('contact', 'Contact person'), f('email', 'Email'), f('phone', 'Phone'), f('category', 'Category'), n('payment_terms_days', 'Days to pay', { def: '30' }), c('status', 'Status', ['active', 'inactive', 'blocked']), m('note', 'Note')] }),
  mod({ key: 'bills', table: 'bills', title: 'Bills to pay', icon: 'doc', group: 'Money and buying', desc: 'Records only, no payment', write: 'finance', order: ['due_on', true], heading: 'description', lines: ['number', 'due_on'], money: 'amount_rupees', status: 'status',
    fields: [r('vendor_id', 'Vendor', 'vendors', 'name'), f('number', 'Bill number'), f('description', 'What for', { req: true }), n('amount_rupees', 'Amount (₹)', { req: true }), d('issued_on', 'Bill date'), d('due_on', 'Due date')] }),
  mod({ key: 'orders', table: 'purchase_orders', title: 'Purchase orders', icon: 'brief', group: 'Money and buying', desc: 'Approval before ordering', write: 'procurement', heading: 'title', lines: ['seq', 'expected_on'], money: 'amount_rupees', status: 'status',
    fields: [r('vendor_id', 'Vendor', 'vendors', 'name'), f('title', 'What to order', { req: true }), n('amount_rupees', 'Amount (₹)', { def: '0' }), d('expected_on', 'Expected on'), f('note', 'Note')] }),

  // ---- Strategy and records ----
  mod({ key: 'strategy', table: 'strategy_docs', title: 'Strategy notes', icon: 'doc', group: 'Strategy and records', desc: 'Model, plan, positioning', write: 'strategy', heading: 'title', lines: ['kind'],
    fields: [c('kind', 'Kind', ['model', 'products', 'revenue', 'customers', 'positioning', 'competitors', 'plan', 'growth', 'expansion', 'brand']), f('title', 'Title', { req: true }), m('body', 'Text')] }),
  mod({ key: 'objectives', table: 'objectives', title: 'Objectives', icon: 'target', group: 'Strategy and records', desc: 'Goals and state', write: 'strategy', heading: 'title', lines: ['period', 'owner_note'], status: 'status',
    fields: [f('title', 'Objective', { req: true }), f('period', 'Period'), f('owner_note', 'Who'), c('status', 'Status', ['on_track', 'at_risk', 'off_track', 'done']), d('due_on', 'Due')] }),
  mod({ key: 'key-results', table: 'key_results', title: 'Key results', icon: 'trend', group: 'Strategy and records', desc: 'Measures of a goal', write: 'strategy', heading: 'title', lines: ['objective_id', 'current', 'target', 'unit'],
    fields: [r('objective_id', 'Objective', 'objectives', 'title', { req: true }), f('title', 'Measure', { req: true }), n('target', 'Target', { req: true }), n('current', 'Now', { def: '0' }), f('unit', 'Unit')] }),
  mod({ key: 'risks', table: 'risks', title: 'Risks', icon: 'eye', group: 'Strategy and records', desc: 'What could go wrong', write: 'strategy', order: ['score', false], heading: 'title', lines: ['category', 'score'], status: 'status',
    fields: [f('title', 'Risk', { req: true }), c('category', 'Area', ['other', 'market', 'financial', 'operational', 'legal', 'people', 'technology']), c('likelihood', 'How likely (1 to 5)', ['3', '1', '2', '4', '5']), c('impact', 'How bad (1 to 5)', ['3', '1', '2', '4', '5']), m('mitigation', 'What you will do'), f('owner_note', 'Who'), c('status', 'Status', ['open', 'mitigating', 'accepted', 'closed'])] }),
  mod({ key: 'expansion', table: 'expansion_items', title: 'Expansion', icon: 'rocket', group: 'Strategy and records', desc: 'Markets and places', write: 'strategy', heading: 'title', lines: ['kind', 'target_on'], status: 'status',
    fields: [c('kind', 'Kind', ['market', 'location', 'partnership', 'acquisition', 'other']), f('title', 'Plan', { req: true }), c('status', 'Status', ['idea', 'researching', 'planning', 'launched', 'dropped']), d('target_on', 'Target date'), n('budget_rupees', 'Budget (₹)', { def: '0' }), m('note', 'Note')] }),
  mod({ key: 'governance', table: 'governance_records', title: 'Board and policies', icon: 'scale', group: 'Strategy and records', desc: 'Minutes and resolutions', write: 'governance', heading: 'title', lines: ['kind', 'held_on'], status: 'status',
    fields: [c('kind', 'Kind', ['board_meeting', 'resolution', 'director', 'approval', 'policy', 'decision']), f('title', 'Title', { req: true }), d('held_on', 'Date'), m('body', 'Text'), c('status', 'Status', ['draft', 'recorded'])] }),
  mod({ key: 'equity', table: 'equity_events', title: 'Share history', icon: 'pie', group: 'Strategy and records', desc: 'Records, not legal filings', write: 'governance', order: ['on_date', false], heading: 'holder_name', lines: ['kind', 'shares', 'on_date'],
    fields: [c('kind', 'Kind', ['issue', 'transfer', 'option_grant', 'buyback', 'conversion', 'note']), f('holder_name', 'Holder', { req: true }), n('shares', 'Shares', { def: '0' }), n('price_rupees', 'Price each (₹)'), d('on_date', 'Date'), f('note', 'Note')] }),
  mod({ key: 'compliance', table: 'compliance_items', title: 'Compliance reminders', icon: 'shield', group: 'Strategy and records', desc: 'Dates to remember', write: 'legal', order: ['due_on', true], heading: 'title', lines: ['category', 'due_on', 'repeat'], status: 'status',
    fields: [f('title', 'What is due', { req: true }), c('category', 'Kind', ['other', 'tax', 'gst', 'licence', 'registration', 'labour', 'data_privacy']), d('due_on', 'Due date', { req: true }), c('repeat', 'Repeats', ['none', 'monthly', 'quarterly', 'yearly']), c('status', 'Status', ['open', 'done']), d('done_on', 'Done on'), m('note', 'Note')] }),

  // ---- Growth ----
  mod({ key: 'campaigns', table: 'marketing_campaigns', title: 'Marketing', icon: 'spark', group: 'Growth', desc: 'Campaigns and spend', write: 'sales', heading: 'name', lines: ['channel', 'leads'], money: 'spent_rupees', status: 'status',
    fields: [f('name', 'Campaign', { req: true }), c('channel', 'Channel', ['social', 'email', 'ads', 'events', 'content', 'other']), c('status', 'Status', ['planned', 'running', 'paused', 'done']), n('budget_rupees', 'Budget (₹)', { def: '0' }), n('spent_rupees', 'Spent (₹)', { def: '0' }), n('leads', 'Leads', { def: '0' }), d('starts_on', 'Starts'), d('ends_on', 'Ends'), m('note', 'Note')] }),
  mod({ key: 'products', table: 'products', title: 'Products', icon: 'folder', group: 'Growth', desc: 'What you sell', write: 'sales', order: ['name', true], heading: 'name', lines: ['kind'], money: 'price_rupees', status: 'status',
    fields: [f('name', 'Name', { req: true }), c('kind', 'Kind', ['product', 'service']), c('status', 'Status', ['idea', 'development', 'live', 'retired']), n('price_rupees', 'Price (₹)', { def: '0' }), n('cost_rupees', 'Cost (₹)', { def: '0' }), d('launched_on', 'Launched'), m('description', 'Description')] }),
  mod({ key: 'feedback', table: 'product_feedback', title: 'Product feedback', icon: 'chat', group: 'Growth', desc: 'What customers say', write: 'sales', heading: 'body', lines: ['product_id', 'rating', 'source'],
    fields: [r('product_id', 'Product', 'products', 'name', { req: true }), c('rating', 'Rating out of 5', ['3', '1', '2', '4', '5']), f('source', 'Where it came from'), m('body', 'Feedback', { req: true })] }),
  mod({ key: 'customer-log', table: 'crm_activities', title: 'Customer history', icon: 'handshake', group: 'Growth', desc: 'Calls and meetings', write: 'sales', order: ['on_date', false], heading: 'body', lines: ['contact_id', 'kind', 'on_date'],
    fields: [r('contact_id', 'Customer', 'crm_contacts', 'name', { req: true }), c('kind', 'Kind', ['call', 'email', 'meeting', 'note']), m('body', 'What happened', { req: true }), d('on_date', 'Date')] }),
];

export const moduleByKey = (k: string) => MODULES.find((x) => x.key === k) ?? null;

/** Words for stored values: "full_time" → "Full time". */
export const words = (v: string) => (v ? v.charAt(0).toUpperCase() + v.slice(1).replace(/_/g, ' ') : '');

const isDay = (s: string) => /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(Date.parse(s)) && new Date(`${s}T00:00:00Z`).toISOString().slice(0, 10) === s;

/**
 * Turns what was typed into the row to save, or says what is wrong. Blank optional boxes are left out when adding (so the
 * database's own defaults apply) and cleared when editing.
 */
export function toRow(mo: Module, v: Record<string, string>, editing: boolean): { row?: Record<string, unknown>; error?: string } {
  const row: Record<string, unknown> = {};
  for (const x of mo.fields) {
    if (editing && x.createOnly) continue;
    const raw = (v[x.k] ?? '').trim();
    if (x.t === 'bool') { row[x.k] = raw === 'yes'; continue; }
    if (!raw) {
      if (x.req) return { error: `Fill in "${x.l}".` };
      if (editing) {
        if (x.t === 'date' || x.t === 'ref') row[x.k] = null;
        else if (x.t === 'text' || x.t === 'multi') row[x.k] = '';
        else if (x.t === 'num' && x.k === 'price_rupees' && mo.table === 'equity_events') row[x.k] = null;
      }
      continue;
    }
    if (x.t === 'num') { const num = Number(raw.replace(/[,\s₹]/g, '')); if (!Number.isFinite(num)) return { error: `"${x.l}" must be a number.` }; row[x.k] = num; continue; }
    if (x.t === 'date' && !isDay(raw)) return { error: `Write "${x.l}" like 2026-06-30.` };
    if (x.t === 'datetime') {
      const when = /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}$/.test(raw) ? new Date(raw.replace(' ', 'T')) : null;
      if (!when || Number.isNaN(when.getTime())) return { error: `Write "${x.l}" like 2026-06-30 14:00.` };
      row[x.k] = when.toISOString(); continue;
    }
    row[x.k] = x.t === 'choice' && /^\d+$/.test(raw) ? Number(raw) : raw;
  }
  const before = (a: string, b: string) => (v[a] ?? '').trim() !== '' && (v[b] ?? '').trim() !== '' && v[b].trim() < v[a].trim();
  if (mo.table === 'employees' && before('joined_on', 'exit_on')) return { error: 'The leaving date is before the joining date.' };
  if (mo.table === 'leave_requests') {
    if (before('starts_on', 'ends_on')) return { error: '"To" is before "From".' };
    if (Number(row.days) > (Date.parse(String(row.ends_on)) - Date.parse(String(row.starts_on))) / 86400000 + 1) return { error: 'That is more days than the dates cover.' };
  }
  if (mo.table === 'marketing_campaigns' && before('starts_on', 'ends_on')) return { error: 'The end date is before the start date.' };
  if (mo.table === 'bills' && !editing && row.due_on && String(row.due_on) < String(row.issued_on ?? new Date().toISOString().slice(0, 10))) return { error: 'The due date is before the bill date. For an old bill, fill in the bill date too.' };
  // a stock movement going out is typed as a plain quantity
  if (mo.table === 'stock_moves' && row.kind === 'out') row.change = -Math.abs(Number(row.change));
  if (mo.table === 'stock_moves' && row.kind === 'in') row.change = Math.abs(Number(row.change));
  return { row };
}

/** A stored value back into the text of its box. */
export function toText(x: Field, v: unknown): string {
  if (v === null || v === undefined) return '';
  if (x.t === 'bool') return v ? 'yes' : '';
  if (x.t === 'datetime') { const t = new Date(String(v)); const p = (n: number) => String(n).padStart(2, '0'); return `${t.getFullYear()}-${p(t.getMonth() + 1)}-${p(t.getDate())} ${p(t.getHours())}:${p(t.getMinutes())}`; }
  return String(v);
}

/** Text boxes where the AI may offer a first draft. People, pay and HR records are left out on purpose. */
export const AI_DRAFT: Record<string, string> = { announcements: 'body', meetings: 'agenda', strategy: 'body', governance: 'body', risks: 'mitigation', expansion: 'note', campaigns: 'note', products: 'description' };
/** Only what was just typed in the headline box is sent: no records from the company. */
export const draftPrompt = (mo: Module, label: string, headline: string) =>
  `Write a short first draft for the "${label}" box of a company's ${mo.title.toLowerCase()} record titled "${headline.slice(0, 200)}". Reply with the draft only, in plain text. Do not invent names, dates or figures: leave [blanks] for them.`;
/** The assistant ends chat answers with a follow-up suggestion, which does not belong in a record. */
export const cleanDraft = (text: string) => text.replace(/\n*\**Next you could ask\**:[\s\S]*$/i, '').replace(/\*\*/g, '').trim();
