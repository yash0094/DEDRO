// Pure rules for companies, roles and numbers. No screen or network code here, so tests can run it.

/** Who can do what inside a company. The database enforces this; the app mirrors it only to hide buttons that would be refused. */
export type Area = 'finance' | 'sales' | 'projects' | 'governance' | 'legal' | 'updates' | 'members' | 'hr' | 'payroll' | 'ops' | 'procurement' | 'strategy';
/** Areas added by database update 19. Offered for custom roles only once that update has been run. */
export const OPS_AREAS: [Area, string][] = [['hr', 'People and HR'], ['payroll', 'Payroll records'], ['ops', 'Operations'], ['procurement', 'Buying'], ['strategy', 'Strategy']];
export const AREAS: [Area, string][] = [
  ['finance', 'Finance'], ['sales', 'Customers and sales'], ['projects', 'Projects and tasks'], ['governance', 'Ownership (cap table)'],
  ['legal', 'Legal'], ['updates', 'Investor updates'], ['members', 'Team and access'],
];
export const ROLES: [string, string, string][] = [
  ['owner', 'Owner', 'Full control of the company.'],
  ['director', 'Director', 'Full access. Only the owner can appoint.'],
  ['admin', 'Administrator', 'Full access. Only the owner can appoint.'],
  ['finance', 'Finance manager', 'Runs the books and invoices; reads sales and projects.'],
  ['hr', 'HR manager', 'Reads projects. People tools come in a later release.'],
  ['dept_head', 'Department head', 'Runs projects and customers.'],
  ['employee', 'Employee', 'Reads projects.'],
  ['accountant', 'External accountant', 'Reads the books only.'],
  ['consultant', 'External consultant', 'Reads projects only.'],
  ['custom', 'Custom role', 'You choose exactly what they can see or change.'],
];
export const roleLabel = (r: string) => ROLES.find((x) => x[0] === r)?.[1] ?? r;
/** Roles an owner can hand out, and the working roles a person may ask for. */
export const GRANTABLE = ROLES.filter((x) => x[0] !== 'owner').map((x) => x[0]);
export const REQUESTABLE = ['employee', 'consultant', 'accountant', 'dept_head', 'finance', 'hr'];

/** Same table as the database function role_allows(). Keep the two in step; a test checks the examples. */
export function roleAllows(role: string, areas: string[], area: Area, lvl: 'r' | 'rw'): boolean {
  switch (role) {
    case 'owner': case 'director': case 'admin': return true;
    case 'finance': return area === 'finance' || area === 'procurement' || (lvl === 'r' && (area === 'sales' || area === 'projects' || area === 'payroll'));
    case 'dept_head': return area === 'projects' || area === 'sales' || area === 'ops' || (lvl === 'r' && (area === 'procurement' || area === 'strategy'));
    case 'hr': return area === 'hr' || area === 'payroll' || (lvl === 'r' && (area === 'projects' || area === 'ops'));
    case 'employee': return lvl === 'r' && (area === 'projects' || area === 'ops');
    case 'consultant': return area === 'projects' && lvl === 'r';
    case 'accountant': return (area === 'finance' || area === 'procurement') && lvl === 'r';
    case 'custom': return areas.includes(`${area}:rw`) || (lvl === 'r' && areas.includes(`${area}:r`));
    default: return false;
  }
}

export type MyCo = {
  id: string; name: string; tagline: string; industry: string; city: string; country: string; logo_path: string | null; status: string; verified: boolean;
  archived_at: string | null; parent_company_id: string | null; relation: string | null; role: string; title: string; ownership_pct: number | null; is_owner: boolean;
  pinned: boolean; last_opened_at: string | null; areas: string[];
};
export const canDo = (co: Pick<MyCo, 'role' | 'areas' | 'is_owner'> | null | undefined, area: Area, lvl: 'r' | 'rw' = 'r') => !!co && (co.is_owner || roleAllows(co.role, co.areas, area, lvl));


export type Summary = { company_id: string; income: number | null; expense: number | null; receivable: number | null; pipeline: number | null; projects_active: number | null; tasks_open: number | null; tasks_overdue: number | null; team: number };

/** Add up the companies. A company whose figure you may not see is left out of that total and counted in `hidden`, never guessed. */
export function groupTotals(list: Summary[]) {
  const t = { income: 0, expense: 0, receivable: 0, pipeline: 0, projects: 0, tasksOpen: 0, overdue: 0, team: 0, hidden: { finance: 0, sales: 0, projects: 0 }, companies: list.length };
  for (const s of list) {
    if (s.income == null) t.hidden.finance++; else { t.income += s.income; t.expense += s.expense ?? 0; t.receivable += s.receivable ?? 0; }
    if (s.pipeline == null) t.hidden.sales++; else t.pipeline += s.pipeline;
    if (s.projects_active == null) t.hidden.projects++; else { t.projects += s.projects_active; t.tasksOpen += s.tasks_open ?? 0; t.overdue += s.tasks_overdue ?? 0; }
    t.team += s.team;
  }
  return { ...t, profit: t.income - t.expense };
}
/** Short, plain alerts for one company. Only things the numbers actually show. */
export function alertsFor(co: Pick<MyCo, 'status' | 'archived_at'>, s: Summary | undefined): string[] {
  const a: string[] = [];
  if (co.status === 'pending') a.push('Waiting for DEDRO approval');
  if (co.status === 'rejected') a.push('Not approved. Edit and resubmit');
  if (s?.tasks_overdue) a.push(`${s.tasks_overdue} overdue task${s.tasks_overdue > 1 ? 's' : ''}`);
  if (s?.receivable) a.push('Invoices waiting for payment');
  return a;
}

/** Parents first, each followed by its own subsidiaries. A company whose parent you cannot open is shown at the top level. */
export function buildTree<T extends { id: string; parent_company_id: string | null }>(list: T[]): (T & { depth: number })[] {
  const ids = new Set(list.map((x) => x.id));
  const out: (T & { depth: number })[] = [];
  const seen = new Set<string>();
  const walk = (parent: string | null, depth: number) => {
    for (const x of list) {
      const root = parent === null && (x.parent_company_id === null || !ids.has(x.parent_company_id));
      if ((root || (parent !== null && x.parent_company_id === parent)) && !seen.has(x.id)) { seen.add(x.id); out.push({ ...x, depth }); walk(x.id, depth + 1); }
    }
  };
  walk(null, 0);
  return out;
}

export const RELATIONS: [string, string][] = [['subsidiary', 'Subsidiary'], ['branch', 'Branch'], ['unit', 'Business unit'], ['sister', 'Sister company'], ['associated', 'Associated company']];
export const relationLabel = (r: string | null) => RELATIONS.find((x) => x[0] === r)?.[1] ?? '';

/** Plain-words label for a line in the activity log. The raw action stays in the database for auditors. */
export function auditLabel(action: string, subject = ''): string {
  const t: Record<string, string> = {
    'company.create': 'Created the company', 'company.archive': 'Archived the company', 'company.restore': 'Restored the company',
    'company.structure': 'Changed the group structure', 'company.details': 'Edited company details',
    'member.request': 'Asked to join', 'member.invite': 'Invited a person', 'member.accept': 'Accepted an invitation', 'member.decline': 'Declined an invitation',
    'member.approve': 'Approved a request', 'member.reject': 'Declined a request', 'member.leave': 'Left the team', 'member.remove': 'Removed a person', 'member.role': 'Changed a role',
  };
  if (t[action]) return subject && action.startsWith('member.') && ROLES.some((x) => x[0] === subject) ? `${t[action]} (${roleLabel(subject)})` : t[action];
  const [table, op] = action.split('.');
  const what: Record<string, string> = { ledger: 'a money entry', invoices: 'an invoice', cap_holders: 'a shareholder record', legal_items: 'a legal item', documents: 'a document' };
  const verb: Record<string, string> = { insert: 'Added', update: 'Changed', delete: 'Deleted' };
  return what[table] && verb[op] ? `${verb[op]} ${what[table]}` : action;
}
