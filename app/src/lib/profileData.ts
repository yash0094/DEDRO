import type { Profile } from './auth';
import type { Experience, ProfileStats } from '../components/ProfileView';
import { parseCounts } from './credo';
import { supabase } from './supabase';
import { rows } from './useLoad';

/** Everything a profile page needs. Counts come from the database (profile_counts) so they are exact, not capped by a page of posts. */
export async function loadProfile(id: string) {
  const [p, exp, counts, inv, reacts] = await Promise.all([
    supabase.from('profiles').select('*').eq('id', id).maybeSingle(),
    supabase.from('experiences').select('*').eq('user_id', id).order('created_at', { ascending: false }),
    supabase.rpc('profile_counts', { p_user: id }),
    supabase.rpc('investor_count', { p_user: id }),   // a number for the owner, or when the owner made it public; otherwise null
    supabase.from('posts').select('reactions(user_id)').eq('author_id', id).limit(100),
  ]);
  if (p.error) throw p.error;
  const n = parseCounts(counts.data);
  const reactions = (rows(reacts) as unknown as { reactions: unknown[] }[]).reduce((s, x) => s + x.reactions.length, 0);
  const stats: ProfileStats = { posts: n.posts, network: n.network, connected: n.connected, reputation: n.posts * 10 + n.connected * 5 + reactions * 2, investors: typeof inv.data === 'number' ? inv.data : null };
  return { profile: p.data as Profile | null, exp: rows(exp) as Experience[], stats };
}
