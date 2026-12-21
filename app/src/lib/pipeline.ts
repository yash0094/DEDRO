import { STARTER } from './dealstages';
import { supabase } from './supabase';

/**
 * Put a company (and optionally one of its funding rounds) into the person's private deal pipeline.
 * `ready` is whether the investor update (step 10) has been run: before that, the link columns and check categories do not exist, so they are left out.
 * A company already in the pipeline is not added twice.
 */
export async function addToPipeline(a: { name: string; sector: string; ticket?: number; companyId?: string | null; campaignId?: string | null; ready: boolean }): Promise<{ id: string | null; duplicate: boolean; error: unknown }> {
  const dup = a.ready && a.companyId
    ? await supabase.from('deals').select('id').eq('company_id', a.companyId).limit(1)
    : await supabase.from('deals').select('id').eq('name', a.name).limit(1);
  if (dup.error) return { id: null, duplicate: false, error: dup.error };
  const found = (dup.data as { id: string }[] | null)?.[0];
  if (found) return { id: found.id, duplicate: true, error: null };
  const row = { name: a.name.slice(0, 120), sector: a.sector.slice(0, 60), stage: 'sourced', ticket_rupees: a.ticket ?? 0, ...(a.ready ? { company_id: a.companyId ?? null, campaign_id: a.campaignId ?? null } : {}) };
  const ins = await supabase.from('deals').insert(row).select('id').single();
  if (ins.error) return { id: null, duplicate: false, error: ins.error };
  const id = (ins.data as { id: string }).id;
  const checks = await supabase.from('deal_checks').insert(STARTER.map((s) => (a.ready ? { deal_id: id, label: s.label, category: s.category } : { deal_id: id, label: s.label })));
  return { id, duplicate: false, error: checks.error };
}
