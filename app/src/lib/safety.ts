import { supabase } from './supabase';

export const REPORT_REASONS = ['Spam', 'Scam or fraud', 'Abusive or hateful', 'Misleading', 'Other'] as const;

/** Report content or a user. A person can report the same item only once. */
export async function reportItem(type: 'idea' | 'reply' | 'user' | 'post' | 'company', id: string, reason: string) {
  const { error } = await supabase.from('reports').insert({ target_type: type, target_id: id, reason: reason.slice(0, 500) });
  if (error && error.code !== '23505') throw error; // 23505 = already reported
}

export async function blockUser(blockedId: string) {
  const { error } = await supabase.from('blocks').insert({ blocked_id: blockedId });
  if (error && error.code !== '23505') throw error; // already blocked
}

/** Has the current user accepted the community terms? */
export async function hasAcceptedTerms(uid: string): Promise<boolean> {
  const { data } = await supabase.from('profiles').select('terms_accepted_at').eq('id', uid).single();
  return !!data?.terms_accepted_at;
}
