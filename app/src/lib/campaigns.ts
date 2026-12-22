import { supabase } from './supabase';
import { rows } from './useLoad';

export type Review = 'draft' | 'submitted' | 'under_review' | 'more_info' | 'approved' | 'rejected';
export type Campaign = { id: string; title: string; summary: string; target_rupees: number; min_ticket: number; closes_on: string; status: string; company_id: string; created_at: string;
  review_status?: Review; use_of_funds?: string; business_model?: string; risks?: string; doc_ids?: string[]; reviewed_at?: string | null;
  company: { name: string; stage: string; industry: string; team_size: number | null; city?: string; verified?: boolean; owner_id?: string } | null; raised: number; investors: number };
export const REVIEW: Record<Review, [string, 'neutral' | 'blue' | 'gain' | 'loss' | 'caution']> = { draft: ['Draft', 'neutral'], submitted: ['Sent for review', 'blue'], under_review: ['Being read', 'blue'], more_info: ['More information needed', 'caution'], approved: ['Reviewed', 'gain'], rejected: ['Not approved', 'loss'] };
/** Rounds that others may see. Before database update 0015 there is no review, and every round counts. */
export const isLive = (x: { review_status?: string }) => (x.review_status ?? 'approved') === 'approved';

/** Rounds with their progress numbers (totals only; who pledged stays private). Lists hold only reviewed rounds; asking for one by `id` also shows an owner or admin their unreviewed one. */
export async function loadCampaigns(filter: { status?: string; id?: string; company?: string } = {}, from = 0, to = 99): Promise<Campaign[]> {
  const ask = (reviewed: boolean) => {
    let q = supabase.from('campaigns').select('*, company:companies(name,stage,industry,team_size,city,verified,owner_id)').order('closes_on', { ascending: filter.status !== 'closed' }).order('id').range(from, to);
    if (reviewed) q = q.eq('review_status', 'approved');
    if (filter.status) q = q.eq('status', filter.status);
    if (filter.id) q = q.eq('id', filter.id);
    if (filter.company) q = q.eq('company_id', filter.company);
    return q;
  };
  let res = await ask(!filter.id);
  if (res.error?.code === '42703') res = await ask(false);          // before database update 0015 there is no review
  const list = rows(res) as unknown as Campaign[];
  const sum = new Map<string, { interested: number; investors: number }>();
  if (list.length) {
    const many = await supabase.rpc('campaigns_progress', { p_ids: list.map((x) => x.id) });
    if (!many.error) for (const p of (many.data ?? []) as { campaign_id: string; interested: number; investors: number }[]) sum.set(p.campaign_id, p);
    else { const one = await Promise.all(list.map((x) => supabase.rpc('campaign_progress', { p: x.id }))); list.forEach((x, i) => { const p = (one[i].data as { interested: number; investors: number }[] | null)?.[0]; if (p) sum.set(x.id, p); }); }
  }
  return list.map((x) => ({ ...x, target_rupees: Number(x.target_rupees), min_ticket: Number(x.min_ticket), raised: Number(sum.get(x.id)?.interested ?? 0), investors: Number(sum.get(x.id)?.investors ?? 0) }));
}
