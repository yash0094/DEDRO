import { router } from 'expo-router';
import { Text, View } from 'react-native';
import { Header } from '../src/components/Header';
import { FORMAT_LABEL, compact } from '../src/lib/feed';
import { ago } from '../src/components/kit';
import { Button, Card, Empty, ErrorText, PageTitle, Screen, Shimmer, StatTile } from '../src/components/ui';
import { useAuth } from '../src/lib/auth';
import { supabase } from '../src/lib/supabase';
import { rows, useLoad } from '../src/lib/useLoad';
import { c, sp } from '../src/theme';

type Stat = { post_id: string; views: number; likes: number; comments: number; saves: number; votes: number; avg_watch_s: number | null; completions: number };
type Mine = { id: string; format: string; title: string; body: string; created_at: string; visibility: string; held: boolean };

/** Your own posts with real numbers: views, likes, comments, saves, votes, and for videos how long people watch (only from people who opted in). */
export default function Creator() {
  const { uid } = useAuth();
  const d = useLoad(async () => {
    const [st, ps, fc] = await Promise.all([
      supabase.rpc('my_post_stats'),
      supabase.from('posts').select('id,format,title,body,created_at,visibility,held').eq('author_id', uid).order('created_at', { ascending: false }).limit(100),
      supabase.rpc('creator_follower_count', { p_creator: uid }),
    ]);
    if (st.error) throw st.error;
    return { stats: new Map(((st.data ?? []) as Stat[]).map((x) => [x.post_id, x])), posts: rows(ps) as Mine[], followers: (fc.data as number) ?? 0 };
  }, [uid]);
  const tot = d.data ? [...d.data.stats.values()].reduce((a, x) => ({ v: a.v + x.views, l: a.l + x.likes, c: a.c + x.comments }), { v: 0, l: 0, c: 0 }) : null;
  return (
    <Screen header={<Header variant="inner" />} withNav={false}>
      <PageTitle title="My posts and analytics" subtitle="Real counts only. Your own views are never counted." />
      <ErrorText text={d.err} />
      {!d.data ? <Shimmer width="100%" height={120} radius={12} /> : (<>
        <View style={{ flexDirection: 'row', gap: sp.sm }}>
          <StatTile label="Followers" value={compact(d.data.followers)} style={{ minWidth: 0 }} />
          <StatTile label="Views" value={compact(tot!.v)} style={{ minWidth: 0 }} />
          <StatTile label="Appreciations" value={compact(tot!.l)} style={{ minWidth: 0 }} />
          <StatTile label="Discussions" value={compact(tot!.c)} style={{ minWidth: 0 }} />
        </View>
        {d.data.posts.length === 0 ? <Empty title="No posts yet" body="Publish your first post or Motion video." action={<Button title="Create" onPress={() => router.push('/compose')} />} /> : d.data.posts.map((p) => {
          const s = d.data!.stats.get(p.id);
          return (
            <Card key={p.id} style={{ gap: sp.sm }}>
              <Text style={{ color: c.faint, fontSize: 11.5, fontWeight: '800', letterSpacing: 1 }}>{(FORMAT_LABEL[p.format] ?? p.format).toUpperCase()} · {ago(p.created_at)}{p.visibility === 'connections' ? ' · CONNECTIONS ONLY' : ''}{p.held ? ' · HELD FOR REVIEW' : ''}</Text>
              <Text style={{ color: c.ink, fontWeight: '700' }} numberOfLines={2} onPress={() => router.push(p.format === 'video' ? `/motion?id=${p.id}` : `/post/${p.id}`)}>{p.title || p.body}</Text>
              <Text style={{ color: c.muted, fontSize: 13 }}>
                {compact(s?.views ?? 0)} views · {s?.likes ?? 0} appreciations · {s?.comments ?? 0} discussions · {s?.saves ?? 0} bookmarks{s?.votes ? ` · ${s.votes} votes` : ''}
                {p.format === 'video' ? ` · ${s?.avg_watch_s != null ? `${s.avg_watch_s}s average watch` : 'watch time appears when viewers opt in'}${s?.completions ? ` · ${s.completions} watched to the end` : ''}` : ''}
              </Text>
              <View style={{ flexDirection: 'row', gap: sp.sm }}>
                <Button title="Edit" size="sm" kind="secondary" onPress={() => router.push({ pathname: '/compose', params: { edit: p.id } })} />
              </View>
            </Card>
          );
        })}
      </>)}
    </Screen>
  );
}
