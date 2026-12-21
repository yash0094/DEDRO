import { supabase } from './supabase';
import { rows } from './useLoad';

export type Campaign = { id: string; title: string; summary: string; target_rupees: number; min_ticket: number; closes_on: string; status: string; company_id: string;
  company: { name: string; stage: string; industry: string; team_size: number | null; city?: string; verified?: boolean } | null; raised: number; investors: number };

/** Campaigns with their progress numbers (totals only; who pledged stays private). */
export async function loadCampaigns(filter: { status?: string; id?: string; company?: string } = {}): Promise<Campaign[]> {
  let q = supabase.from('campaigns').select('*, company:companies(name,stage,industry,team_size,city,verified)').order('closes_on');
  if (filter.status) q = q.eq('status', filter.status);
  if (filter.id) q = q.eq('id', filter.id);
  if (filter.company) q = q.eq('company_id', filter.company);
  const list = rows(await q) as unknown as Campaign[];
  const prog = await Promise.all(list.map((x) => supabase.rpc('campaign_progress', { p: x.id })));
  return list.map((x, i) => {
    const p = (prog[i].data as { interested: number; investors: number }[] | null)?.[0];
    return { ...x, target_rupees: Number(x.target_rupees), min_ticket: Number(x.min_ticket), raised: Number(p?.interested ?? 0), investors: Number(p?.investors ?? 0) };
  });
}
