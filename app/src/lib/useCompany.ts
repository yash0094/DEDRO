import { useState } from 'react';
export { parseAmount, parseDate } from './parse';
import { useAuth } from './auth';
import { supabase } from './supabase';
import { rows, useLoad } from './useLoad';

export type MyCo = { id: string; name: string; status: string };

/** The companies you own, and which one is selected on a founder screen. */
export function useMyCompanies(preselect?: string) {
  const { uid } = useAuth();
  const [pick, setPick] = useState<string | null>(preselect ?? null);
  const q = useLoad(async () => rows(await supabase.from('companies').select('id,name,status').eq('owner_id', uid).order('created_at')) as MyCo[], [uid]);
  const list = q.data;
  const current = list ? (list.find((x) => x.id === pick) ?? list[0] ?? null) : null;
  return { list, current, setPick, err: q.err };
}
