import type { Profile } from './auth';
import { POST_SELECT, type FeedPost } from '../components/PostCard';
import type { Experience, ProfileStats } from '../components/ProfileView';
import { supabase } from './supabase';
import { rows } from './useLoad';

/** Everything a profile page needs, in one round of requests. Reputation: 10 per post, 5 per connection, 2 per reaction received. */
export async function loadProfile(id: string) {
  const [p, exp, posts, cons] = await Promise.all([
    supabase.from('profiles').select('*').eq('id', id).maybeSingle(),
    supabase.from('experiences').select('*').eq('user_id', id).order('created_at', { ascending: false }),
    supabase.from('posts').select(POST_SELECT).eq('author_id', id).order('created_at', { ascending: false }).limit(30),
    supabase.from('connections').select('id', { count: 'exact', head: true }).eq('status', 'accepted').or(`requester_id.eq.${id},addressee_id.eq.${id}`),
  ]);
  if (p.error) throw p.error;
  const list = rows(posts) as unknown as FeedPost[];
  const reactions = list.reduce((s, x) => s + x.reactions.length, 0);
  // Followers: people following companies this person owns.
  const owned = await supabase.from('companies').select('id').eq('owner_id', id);
  const ids = rows(owned).map((x) => x.id as string);
  const fol = ids.length ? await supabase.from('follows').select('user_id', { count: 'exact', head: true }).in('company_id', ids) : { count: 0 };
  const inv = await supabase.rpc('investor_count', { p_user: id });  // a number for the owner, or when the owner made it public; otherwise null
  const connections = cons.count ?? 0;
  const stats: ProfileStats = { connections, followers: fol.count ?? 0, posts: list.length, reputation: list.length * 10 + connections * 5 + reactions * 2, investors: typeof inv.data === 'number' ? inv.data : null };
  return { profile: p.data as Profile | null, exp: rows(exp) as Experience[], posts: list, stats };
}
