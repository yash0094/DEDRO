import { supabase } from './supabase';
import type { Investment } from './calc';
import { rows } from './useLoad';

/** The signed-in person's recorded investments with valuations, as numbers. */
export async function loadInvestments(uid: string): Promise<Investment[]> {
  const r = rows(await supabase.from('investments').select('*, valuations(valued_on,value)').eq('user_id', uid).order('invested_on', { ascending: false }));
  return r.map((x) => ({ ...x, amount: Number(x.amount), valuations: (x.valuations ?? []).map((v: { valued_on: string; value: number }) => ({ ...v, value: Number(v.value) })) })) as Investment[];
}
export type Entry = { id: number; kind: 'add' | 'send' | 'receive' | 'withdraw'; amount_paise: number; balance_after: number; counterparty: string; note: string; created_at: string };
export async function loadEntries(uid: string, limit = 1000): Promise<Entry[]> {
  return rows(await supabase.from('wallet_entries').select('*').eq('user_id', uid).order('created_at', { ascending: false }).limit(limit)) as Entry[];
}
