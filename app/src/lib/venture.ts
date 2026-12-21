import AsyncStorage from '@react-native-async-storage/async-storage';
import { useSyncExternalStore } from 'react';
import { useAuth } from './auth';
import { supabase } from './supabase';
import { rows, useLoad } from './useLoad';

export * from './ventureCore';
import type { MyCo, Summary } from './ventureCore';

type Raw = Partial<MyCo> & { id: string; name: string };
const norm = (x: Raw): MyCo => ({
  tagline: '', industry: '', city: '', country: '', logo_path: null, status: 'approved', verified: false, archived_at: null, parent_company_id: null, relation: null,
  role: 'owner', title: '', is_owner: true, pinned: false, last_opened_at: null, areas: [], ...x, ownership_pct: x.ownership_pct == null ? null : Number(x.ownership_pct),
});

/** Every company you own or work in, with your role. Falls back to your own companies if the database update has not been run yet. */
export function useCompanies() {
  const { uid } = useAuth();
  return useLoad(async () => {
    if (!uid) return [] as MyCo[];
    const res = await supabase.rpc('my_companies');
    if (!res.error && Array.isArray(res.data)) return (res.data as Raw[]).map(norm);
    const old = rows(await supabase.from('companies').select('id,name,tagline,industry,city,logo_path,status,verified').eq('owner_id', uid).order('created_at')) as Raw[];
    return old.map(norm);
  }, [uid]);
}

// ---- Which company is open. One choice shared by every founder screen, remembered on this device. ----
const KEY = 'dedro.company';
let selected: string | null = null;
let consolidated = false;
const subs = new Set<() => void>();
let snap: { selected: string | null; consolidated: boolean } = { selected, consolidated };
const emit = () => { snap = { selected, consolidated }; subs.forEach((f) => f()); };
AsyncStorage.getItem(KEY).then((v) => { try { const j = JSON.parse(v ?? '{}'); selected = typeof j.id === 'string' ? j.id : null; consolidated = j.all === true; emit(); } catch { /* ignore */ } }).catch(() => {});
const save = () => AsyncStorage.setItem(KEY, JSON.stringify({ id: selected, all: consolidated })).catch(() => {});
/** Open one company everywhere (ends the all-companies view). */
export function selectCompany(id: string | null) { selected = id; consolidated = false; emit(); save(); }
/** Show every company together on PULSE. */
export function selectAll() { consolidated = true; emit(); save(); }
export const useSelection = () => useSyncExternalStore((f) => { subs.add(f); return () => { subs.delete(f); }; }, () => snap, () => snap);

/** Remember that you opened a company (recents), or pin it. Own rows only; the database checks you belong to the company. */
export async function touchCompany(uid: string, id: string, pinned?: boolean) {
  await supabase.from('company_prefs').upsert({ user_id: uid, company_id: id, last_opened_at: new Date().toISOString(), ...(pinned === undefined ? {} : { pinned }) }, { onConflict: 'user_id,company_id' });
}

// ---- Numbers ----
const num = (v: unknown) => (v == null ? null : Number(v));
export async function loadSummary(from?: string, to?: string): Promise<Summary[]> {
  const { data, error } = await supabase.rpc('venture_summary', { p_from: from ?? null, p_to: to ?? null });
  if (error) throw error;
  return (Array.isArray(data) ? (data as Record<string, unknown>[]) : []).map((r) => ({
    company_id: r.company_id as string, income: num(r.income), expense: num(r.expense), receivable: num(r.receivable), pipeline: num(r.pipeline),
    projects_active: num(r.projects_active), tasks_open: num(r.tasks_open), tasks_overdue: num(r.tasks_overdue), team: Number(r.team ?? 0),
  }));
}
