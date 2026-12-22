import { MODULES, type Module } from '../lib/ops';
import { canDo, type MyCo } from '../lib/venture';
import type { HubGroup } from './Hub';

const may = (co: MyCo, a: Module['read'][number]) => a === 'member' || (a === 'admin' ? co.is_owner || co.role === 'director' || co.role === 'admin' : canDo(co, a, 'r'));
/** Tiles for the Founder tools of one or more groups. A tool your role cannot open is shown greyed with the reason. */
export function opsGroups(co: MyCo, names: readonly string[]): HubGroup[] {
  return names.map((name) => ({
    title: name === 'People' ? 'People records' : name,
    tiles: [
      ...MODULES.filter((m) => m.group === name).map((m) => ({ label: m.title, desc: m.desc, href: `/ws/${m.key}` as const, icon: m.icon, locked: m.read.some((a) => may(co, a)) ? undefined : 'Not in your role' })),
      ...(name === 'People' ? [{ label: 'Payroll', desc: 'Prepare, approve, close', href: '/ws/payroll' as const, icon: 'wallet', locked: canDo(co, 'payroll', 'r') ? undefined : 'Not in your role' }] : []),
    ],
  }));
}
