import { router } from 'expo-router';
import { Image, Pressable, ScrollView, Text, View } from 'react-native';
import { useAuth } from '../lib/auth';
import { compact } from '../lib/feed';
import { loadRanked } from '../lib/feedData';
import { mediaUrl, supabase } from '../lib/supabase';
import { rows, useLoad } from '../lib/useLoad';
import { c, r, sp } from '../theme';
import type { FeedPost } from './PostCard';

type Idea = { id: string; title: string; category: string; problem: string };
type Live = { posts: number; companies: number; jobs: number; events: number };

const Head = ({ title, sub, action, onAction }: { title: string; sub?: string; action?: string; onAction?: () => void }) => (
  <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: sp.md }}>
    <View style={{ flex: 1 }}>
      <Text accessibilityRole="header" style={{ color: c.ink, fontSize: 16.5, fontWeight: '800' }}>{title}</Text>
      {sub ? <Text style={{ color: c.faint, fontSize: 12 }}>{sub}</Text> : null}
    </View>
    {action ? <Text onPress={onAction} accessibilityRole="button" style={{ color: c.amethystBright, fontWeight: '700', fontSize: 13 }}>{action}</Text> : null}
  </View>
);
const rail = { gap: sp.md, paddingVertical: 2 } as const;
const snippet = (s: string, n = 110) => (s.length > n ? s.slice(0, n).trimEnd() + '…' : s);

/** Discovery lanes above the Pulse stream. A lane with nothing in it is left out: no placeholders, no invented numbers. */
export function PulseLanes() {
  const { uid, profile } = useAuth();
  const pers = !!profile?.feed_personalise;
  const d = useLoad(async () => {
    const since = new Date(Date.now() - 86400000).toISOString(), week = new Date(Date.now() - 7 * 86400000).toISOString();
    const [motion, opp, know, story, poll, ideas, np, nc, nj, ne] = await Promise.all([
      loadRanked(uid, pers, { format: 'video' }, 20), loadRanked(uid, pers, { format: 'opportunity' }, 20), loadRanked(uid, pers, { format: 'knowledge' }, 20),
      loadRanked(uid, pers, { format: 'story' }, 20), loadRanked(uid, pers, { formats: ['poll', 'compare'] }, 20),
      supabase.from('ideas').select('id,title,category,problem').order('created_at', { ascending: false }).limit(8),
      supabase.from('posts').select('id', { count: 'exact', head: true }).gte('created_at', since),
      supabase.from('companies').select('id', { count: 'exact', head: true }).eq('status', 'approved').gte('created_at', week),
      supabase.from('jobs').select('id', { count: 'exact', head: true }).eq('is_open', true),
      supabase.from('events').select('id', { count: 'exact', head: true }).gte('starts_at', new Date().toISOString()),
    ]);
    return {
      motion: motion.slice(0, 10), opp: opp.slice(0, 6), know: know.slice(0, 6), story: story.slice(0, 6), poll: poll.slice(0, 4),
      ideas: rows(ideas) as unknown as Idea[], live: { posts: np.count ?? 0, companies: nc.count ?? 0, jobs: nj.count ?? 0, events: ne.count ?? 0 } as Live,
    };
  }, [uid, pers]);
  const x = d.data;
  if (!x) return null;
  const card = (p: FeedPost, accent: string, tag: string) => (
    <Pressable key={p.id} onPress={() => router.push(`/post/${p.id}`)} accessibilityRole="button" accessibilityLabel={`${tag}: ${p.title || p.body.slice(0, 40)}`}
      style={({ pressed }) => ({ width: 240, backgroundColor: pressed ? c.elevated : c.surface, borderRadius: r.md, padding: sp.md, gap: 6, borderTopWidth: 2, borderTopColor: accent })}>
      <Text style={{ color: accent, fontSize: 10.5, fontWeight: '800', letterSpacing: 1.2 }}>{tag.toUpperCase()}</Text>
      <Text style={{ color: c.ink, fontWeight: '800', fontSize: 15 }} numberOfLines={2}>{p.title || snippet(p.body, 60)}</Text>
      <Text style={{ color: c.muted, fontSize: 13, lineHeight: 18 }} numberOfLines={3}>{snippet(p.body)}</Text>
      <Text style={{ color: c.faint, fontSize: 11.5 }} numberOfLines={1}>{p.company?.name ?? p.author?.full_name ?? 'Member'}</Text>
    </Pressable>
  );
  const live: [string, number][] = [['posts today', x.live.posts], ['new businesses this week', x.live.companies], ['open roles', x.live.jobs], ['upcoming events', x.live.events]];
  return (
    <View style={{ gap: sp.xl }}>
      <View style={{ gap: sp.sm }}>
        <Head title="DEDRO Motion" sub="Short videos. Tap to pause, swipe for the next." action={x.motion.length ? 'Watch all' : 'Create'} onAction={() => router.push(x.motion.length ? '/motion' : '/compose?format=video')} />
        {x.motion.length ? (
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={rail}>
            {x.motion.map((p) => (
              <Pressable key={p.id} onPress={() => router.push(`/motion?id=${p.id}`)} accessibilityRole="button" accessibilityLabel={`Play video: ${p.title || p.body.slice(0, 40)}`} style={{ width: 128 }}>
                <View style={{ width: 128, aspectRatio: 9 / 16, borderRadius: r.md, backgroundColor: c.surface2, overflow: 'hidden', alignItems: 'center', justifyContent: 'center' }}>
                  {p.cover_path ? <Image source={{ uri: mediaUrl(p.cover_path) }} style={{ position: 'absolute', width: '100%', height: '100%' }} resizeMode="cover" /> : null}
                  <Text style={{ color: '#fff', fontSize: 26 }}>▶</Text>
                  <Text style={{ position: 'absolute', left: 8, bottom: 6, color: '#fff', fontSize: 11.5, fontWeight: '700' }}>{compact(p.view_count)} view{p.view_count === 1 ? '' : 's'}</Text>
                </View>
                <Text style={{ color: c.muted, fontSize: 12.5, marginTop: 4 }} numberOfLines={2}>{p.title || p.body}</Text>
              </Pressable>
            ))}
          </ScrollView>
        ) : <Text style={{ color: c.faint, fontSize: 13 }}>No videos yet. Share the first one (up to 45 seconds).</Text>}
      </View>

      {x.opp.length ? <View style={{ gap: sp.sm }}><Head title="Opportunity Radar" sub="Roles, deals and partnerships" action="Roles" onAction={() => router.push('/opportunities')} /><ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={rail}>{x.opp.map((p) => card(p, c.gain, 'Opportunity'))}</ScrollView></View> : null}
      {x.know.length ? <View style={{ gap: sp.sm }}><Head title="Knowledge Drops" sub="One idea worth knowing" /><ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={rail}>{x.know.map((p) => card(p, c.gold, 'Knowledge drop'))}</ScrollView></View> : null}
      {x.ideas.length ? (
        <View style={{ gap: sp.sm }}><Head title="Idea Universe" sub="Fresh ideas from founders" action="All ideas" onAction={() => router.push('/ideas')} />
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={rail}>
            {x.ideas.map((i) => (
              <Pressable key={i.id} onPress={() => router.push(`/idea/${i.id}`)} accessibilityRole="button" style={({ pressed }) => ({ width: 240, backgroundColor: pressed ? c.elevated : c.surface, borderRadius: r.md, padding: sp.md, gap: 6, borderTopWidth: 2, borderTopColor: c.teal })}>
                <Text style={{ color: c.teal, fontSize: 10.5, fontWeight: '800', letterSpacing: 1.2 }}>{i.category.toUpperCase()}</Text>
                <Text style={{ color: c.ink, fontWeight: '800', fontSize: 15 }} numberOfLines={2}>{i.title}</Text>
                <Text style={{ color: c.muted, fontSize: 13, lineHeight: 18 }} numberOfLines={3}>{snippet(i.problem)}</Text>
              </Pressable>
            ))}
          </ScrollView>
        </View>
      ) : null}
      {x.story.length ? <View style={{ gap: sp.sm }}><Head title="Founder Stories" sub="Behind the company" /><ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={rail}>{x.story.map((p) => card(p, c.amethyst, 'Founder story'))}</ScrollView></View> : null}
      {x.poll.length ? <View style={{ gap: sp.sm }}><Head title="Ask the community" sub="Vote to see the results" /><ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={rail}>{x.poll.map((p) => card(p, c.blue, p.format === 'poll' ? 'Poll' : 'This or that'))}</ScrollView></View> : null}
      {live.some(([, n]) => n > 0) ? (
        <View style={{ gap: sp.sm }}>
          <Head title="Live Ecosystem" sub="Counted from real activity" />
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: sp.sm }}>
            {live.filter(([, n]) => n > 0).map(([l, n]) => (
              <View key={l} style={{ flexGrow: 1, flexBasis: '45%', backgroundColor: c.surface, borderRadius: r.md, padding: sp.md }}>
                <Text style={{ color: c.ink, fontSize: 22, fontWeight: '800', fontVariant: ['tabular-nums'] }}>{compact(n)}</Text>
                <Text style={{ color: c.faint, fontSize: 12 }}>{l}</Text>
              </View>
            ))}
          </View>
        </View>
      ) : null}
    </View>
  );
}
