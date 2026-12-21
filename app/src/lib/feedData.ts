import { supabase } from './supabase';
import { rank, topicWeights, type Signals } from './feed';
import { POST_SELECT, type FeedPost } from '../components/PostCard';

export const motionUrl = (path?: string | null) => (path ? supabase.storage.from('motion-media').getPublicUrl(path).data.publicUrl : undefined);

/** What the person chose: who they follow, what they liked or saved, what they hid. Watch history is used ONLY when they opted in. */
export async function loadSignals(uid: string, personalise: boolean): Promise<Signals> {
  const [fol, likes, saves, hid, seen] = await Promise.all([
    supabase.from('creator_follows').select('creator_id').eq('follower_id', uid).limit(500),
    supabase.from('reactions').select('post:posts(topic,tags)').eq('user_id', uid).order('created_at', { ascending: false }).limit(100),
    supabase.from('bookmarks').select('post:posts(topic,tags)').eq('user_id', uid).limit(100),
    supabase.from('hidden_posts').select('post_id').eq('user_id', uid).limit(500),
    personalise ? supabase.from('post_views').select('post_id').eq('user_id', uid).order('day', { ascending: false }).limit(300) : Promise.resolve({ data: [] as { post_id: string }[] }),
  ]);
  type L = { post: { topic: string; tags: string[] } | null };
  const liked = [...((likes.data ?? []) as unknown as L[]), ...((saves.data ?? []) as unknown as L[])].map((x) => x.post).filter((x): x is { topic: string; tags: string[] } => !!x);
  return {
    now: Date.now(),
    followed: new Set(((fol.data ?? []) as { creator_id: string }[]).map((x) => x.creator_id)),
    topics: topicWeights(liked),
    seen: new Set(((seen.data ?? []) as { post_id: string }[]).map((x) => x.post_id)),
    hidden: new Set(((hid.data ?? []) as { post_id: string }[]).map((x) => x.post_id)),
  };
}

export const asRankable = (p: FeedPost) => ({ id: p.id, author_id: p.author_id, format: p.format, topic: p.topic, created_at: p.created_at, held: p.held, likes: p.reactions.length, comments: p.comments?.[0]?.count ?? 0, tags: p.tags ?? [] });

/** Recent posts of one kind, ranked. The database already hides held posts and connections-only posts you may not see. */
export async function loadRanked(uid: string, personalise: boolean, filter: { format?: string; formats?: string[]; topic?: string }, limit = 40): Promise<FeedPost[]> {
  let q = supabase.from('posts').select(POST_SELECT).order('created_at', { ascending: false }).limit(limit);
  if (filter.format) q = q.eq('format', filter.format);
  if (filter.formats) q = q.in('format', filter.formats);
  if (filter.topic) q = q.eq('topic', filter.topic);
  const [res, sig] = await Promise.all([q, loadSignals(uid, personalise)]);
  if (res.error) throw res.error;
  const list = (res.data ?? []) as unknown as FeedPost[];
  const byId = new Map(list.map((p) => [p.id, p]));
  return rank(list.map(asRankable), sig).map((x) => byId.get(x.id)!);
}
