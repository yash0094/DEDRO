import { useEffect } from 'react';
export { parseAmount, parseDate } from './parse';
import { canDo, selectCompany, useCompanies, useSelection, type Area, type MyCo } from './venture';

export type { MyCo };

/**
 * The companies you can open on a founder screen, and which one is selected. The choice is shared, so switching a company on PULSE
 * changes it on Finance, Customers and every other founder screen. Pass an area to list only companies where your role lets you read it,
 * or 'owner' for screens that only the owner may use.
 */
export function useMyCompanies(preselect?: string, area?: Area | 'owner') {
  const q = useCompanies();
  const sel = useSelection();
  const all = (q.data ?? []).filter((x) => !x.archived_at && (!area || (area === 'owner' ? x.is_owner : canDo(x, area, 'r'))));
  const list = q.data ? all : null;
  // companies you belong to whose roles do not include this area (so an empty list can say "not in your role" instead of "no company")
  const hidden = q.data ? q.data.filter((x) => !x.archived_at).length - all.length : 0;
  const wanted = preselect ?? sel.selected;
  const current = list ? (list.find((x) => x.id === wanted) ?? list[0] ?? null) : null;
  // Opening a screen from a link to one company makes it the open company everywhere, so the next screen agrees.
  useEffect(() => { if (preselect && list?.some((x) => x.id === preselect) && sel.selected !== preselect) selectCompany(preselect); }, [preselect, list, sel.selected]);
  return { list, current, hidden, setPick: (id: string) => selectCompany(id), err: q.err, reload: q.reload };
}
