import { canDo, roleLabel, type Area, type MyCo } from '../lib/venture';
import { Notice } from './ui';

/** A short note on a founder screen when your role can look at this area but not change it. The database enforces this either way. */
export function ReadOnly({ co, area }: { co: MyCo | null | undefined; area: Area }) {
  if (!co || canDo(co, area, 'rw')) return null;
  return <Notice text={`Your role (${roleLabel(co.role)}) can view this area but not change it. Ask the owner or an administrator for more access.`} />;
}
