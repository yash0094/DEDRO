import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { ScrollView, Text, View } from 'react-native';
import { Header } from '../../src/components/Header';
import { Avatar } from '../../src/components/kit';
import { PostCard, POST_SELECT, type FeedPost } from '../../src/components/PostCard';
import { Badge, Button, Card, Chip, Empty, ErrorText, ListRow, PageTitle, Screen, Segmented, Shimmer } from '../../src/components/ui';
import { useAuth } from '../../src/lib/auth';
import { errorText, supabase } from '../../src/lib/supabase';
import { rows, useLoad } from '../../src/lib/useLoad';
import { c, sp } from '../../src/theme';

type Tab = 'discuss' | 'people' | 'business' | 'events';
type P = { id: string; full_name: string; headline: string; avatar_path: string | null };
type Con = { id: string; requester_id: string; addressee_id: string; status: string };

/** What each discussion filter shows. Every filter reads real posts: nothing is made up. */
const TOPICS: [string, string, (p: FeedPost) => boolean][] = [
  ['all', 'All', () => true],
  ['discussion', 'Discussions', (p) => p.format === 'discussion' || p.format === 'poll' || p.format === 'compare'],
  ['updates', 'Founder & investor updates', (p) => p.format === 'update' || p.format === 'story'],
  ['announce', 'Announcements', (p) => !!p.company_id || p.format === 'showcase'],
  ['industry', 'Industry', (p) => p.format === 'intel' || p.format === 'article' || p.format === 'knowledge'],
  ['partner', 'Partnerships', (p) => p.format === 'opportunity' || p.topic === 'opportunity'],
  ['wins', 'Achievements', (p) => /\b(milestone|launched|raised|won|achiev|crossed|hired|funded)\w*/i.test(`${p.title} ${p.body}`)],
];
const when = (iso: string) => new Date(iso).toLocaleString('en-IN', { weekday: 'short', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' });

/** CIRCLE: the professional community. Discussions, people, businesses and events in one place. */
export default function Circle() {
  const { uid } = useAuth();
  const [tab, setTab] = useState<Tab>('discuss');
  const [topic, setTopic] = useState('all');
  const [hidden, setHidden] = useState<string[]>([]);
  const [err, setErr] = useState<string | null>(null);

  const [take, setTake] = useState(80);
  const feed = useLoad(async () => {
    const [ps, bm, hp] = await Promise.all([
      supabase.from('posts').select(POST_SELECT).order('created_at', { ascending: false }).limit(take),
      supabase.from('bookmarks').select('post_id').eq('user_id', uid),
      supabase.from('hidden_posts').select('post_id').eq('user_id', uid),
    ]);
    return { posts: rows(ps) as unknown as FeedPost[], bookmarks: new Set(rows(bm).map((x) => x.post_id as string)), hidden: new Set(rows(hp).map((x) => x.post_id as string)), take };
  }, [uid, take]);

  const people = useLoad(async () => {
    const cons = rows(await supabase.from('connections').select('id,requester_id,addressee_id,status')) as Con[];
    const ids = [...new Set(cons.flatMap((x) => [x.requester_id, x.addressee_id]))];
    const [mine, sug] = await Promise.all([
      ids.length ? supabase.from('profiles').select('id,full_name,headline,avatar_path').in('id', ids.filter((x) => x !== uid)) : Promise.resolve({ data: [], error: null }),
      supabase.from('profiles').select('id,full_name,headline,avatar_path').neq('id', uid).neq('full_name', '').order('created_at', { ascending: false }).limit(20),
    ]);
    const by = Object.fromEntries((rows(mine) as P[]).map((p) => [p.id, p]));
    const who = (x: Con) => by[x.requester_id === uid ? x.addressee_id : x.requester_id];
    return {
      incoming: cons.filter((x) => x.status === 'pending' && x.addressee_id === uid).map((x) => ({ con: x, p: who(x) })).filter((x) => x.p),
      connected: cons.filter((x) => x.status === 'accepted').length,
      suggestions: (rows(sug) as P[]).filter((p) => !ids.includes(p.id)).slice(0, 8),
    };
  }, [uid]);

  const biz = useLoad(async () => {
    const [cos, fo] = await Promise.all([
      supabase.from('companies').select('id,name,tagline,verified,logo_path').eq('status', 'approved').order('created_at', { ascending: false }).limit(12),
      supabase.from('follows').select('company_id').eq('user_id', uid),
    ]);
    return { cos: rows(cos) as { id: string; name: string; tagline: string; verified: boolean; logo_path: string | null }[], follows: new Set(rows(fo).map((x) => x.company_id as string)) };
  }, [uid]);

  const ev = useLoad(async () => rows(await supabase.from('events').select('id,title,starts_at,venue,online').gte('starts_at', new Date().toISOString()).order('starts_at').limit(5)) as { id: string; title: string; starts_at: string; venue: string; online: boolean }[], []);

  const shown = useMemo(() => {
    const f = feed.data; if (!f) return null;
    const test = TOPICS.find((t) => t[0] === topic)![2];
    return f.posts.filter((p) => !f.hidden.has(p.id) && !hidden.includes(p.id) && test(p));
  }, [feed.data, topic, hidden]);

  const act = async (fn: () => PromiseLike<{ error: unknown }>, done: () => void) => { const { error } = await fn(); if (error) setErr(errorText(error)); else done(); };
  const follow = (id: string, on: boolean) => act(() => (on ? supabase.from('follows').delete().eq('company_id', id).eq('user_id', uid) : supabase.from('follows').insert({ company_id: id })), biz.reload);

  return (
    <Screen header={<Header />}>
      <PageTitle title="CIRCLE" icon="users" subtitle="Your professional community: talk, connect, follow businesses and meet people." />
      <Segmented value={tab} onChange={setTab} options={[['discuss', 'Discuss'], ['people', 'People'], ['business', 'Business'], ['events', 'Events']]} />
      <ErrorText text={err || feed.err} />

      {tab === 'discuss' ? (<>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: sp.sm }}>
          {TOPICS.map(([k, l]) => <Chip key={k} label={l} active={topic === k} onPress={() => setTopic(k)} />)}
        </ScrollView>
        <View style={{ flexDirection: 'row', gap: sp.sm }}>
          <Button title="Start a discussion" size="sm" onPress={() => router.push('/compose?format=discussion')} style={{ flex: 1 }} />
          <Button title="Communities" size="sm" kind="secondary" onPress={() => router.push('/communities')} style={{ flex: 1 }} />
          <Button title="Saved" size="sm" kind="secondary" onPress={() => router.push('/saved')} style={{ flex: 1 }} />
        </View>
        {shown === null ? <Shimmer width="100%" height={160} radius={12} />
          : shown.length === 0 ? <Empty title="Nothing here yet" body="Be the first to start this conversation." action={<Button title="Start a discussion" size="sm" onPress={() => router.push('/compose?format=discussion')} />} />
          : shown.map((p) => <PostCard key={p.id} post={p} bookmarked={!!feed.data?.bookmarks.has(p.id)} onChanged={feed.reload} onHide={(id) => setHidden((h) => [...h, id])} />)}
        {feed.data && feed.data.posts.length >= feed.data.take && take < 640 ? <Button title="Show more" kind="secondary" busy={feed.data.take < take} onPress={() => setTake(take + 80)} /> : null}
      </>) : null}

      {tab === 'people' ? (<>
        {people.data && people.data.incoming.length > 0 ? (
          <Card style={{ gap: 0, paddingVertical: sp.sm }}>
            <Text style={{ color: c.faint, fontSize: 12, fontWeight: '800', letterSpacing: 1, paddingVertical: sp.sm }}>REQUESTS FOR YOU</Text>
            {people.data.incoming.map(({ con, p }, i) => (
              <ListRow key={con.id} first={i === 0} lead={p.full_name} title={p.full_name || 'Member'} subtitle={p.headline || undefined} onPress={() => router.push(`/person/${p.id}`)}
                right={<View style={{ flexDirection: 'row', gap: 6 }}>
                  <Button title="Accept" size="sm" onPress={() => act(() => supabase.from('connections').update({ status: 'accepted' }).eq('id', con.id), people.reload)} />
                  <Button title="Decline" size="sm" kind="secondary" onPress={() => act(() => supabase.from('connections').update({ status: 'declined' }).eq('id', con.id), people.reload)} />
                </View>} />
            ))}
          </Card>
        ) : null}
        <View style={{ flexDirection: 'row', gap: sp.sm }}>
          <Button title={`Manage connections${people.data ? ` (${people.data.connected})` : ''}`} size="sm" kind="secondary" onPress={() => router.push('/network')} style={{ flex: 1 }} />
          <Button title="Messages" size="sm" kind="secondary" onPress={() => router.push('/messages')} style={{ flex: 1 }} />
        </View>
        <Text style={{ color: c.faint, fontSize: 12, fontWeight: '800', letterSpacing: 1 }}>PEOPLE YOU MAY KNOW</Text>
        {!people.data ? <Shimmer width="100%" height={120} radius={12} /> : people.data.suggestions.length === 0 ? <Empty title="No suggestions" body="As more people join, suggestions appear here." /> : (
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: sp.md }}>
            {people.data.suggestions.map((p) => (
              <Card key={p.id} style={{ flexBasis: 150, flexGrow: 1, alignItems: 'center', gap: sp.sm }}>
                <Avatar name={p.full_name} path={p.avatar_path} size={52} />
                <Text style={{ color: c.ink, fontWeight: '700', textAlign: 'center' }} numberOfLines={1} onPress={() => router.push(`/person/${p.id}`)}>{p.full_name}</Text>
                <Text style={{ color: c.faint, fontSize: 12, textAlign: 'center' }} numberOfLines={2}>{p.headline || 'DEDRO member'}</Text>
                <Button title="Connect" size="sm" onPress={() => act(() => supabase.from('connections').insert({ addressee_id: p.id }), people.reload)} style={{ alignSelf: 'stretch' }} />
              </Card>
            ))}
          </View>
        )}
      </>) : null}

      {tab === 'business' ? (<>
        <View style={{ flexDirection: 'row', gap: sp.sm }}>
          <Button title="Discover companies" size="sm" kind="secondary" onPress={() => router.push('/businesses')} style={{ flex: 1 }} />
          <Button title="Partnerships" size="sm" kind="secondary" onPress={() => router.push('/partnerships')} style={{ flex: 1 }} />
        </View>
        {!biz.data ? <Shimmer width="100%" height={160} radius={12} /> : biz.data.cos.length === 0 ? <Empty title="No businesses yet" body="Approved companies appear here." /> : (
          <Card style={{ gap: 0, paddingVertical: sp.sm }}>
            {biz.data.cos.map((co, i) => {
              const on = biz.data!.follows.has(co.id);
              return <ListRow key={co.id} first={i === 0} lead={co.name} title={co.name} subtitle={co.tagline || undefined} onPress={() => router.push(`/company/${co.id}`)}
                right={<View style={{ flexDirection: 'row', gap: 6, alignItems: 'center' }}>{co.verified ? <Badge label="Verified" tone="blue" /> : null}<Button title={on ? 'Following' : 'Follow'} size="sm" kind={on ? 'secondary' : 'primary'} onPress={() => follow(co.id, on)} /></View>} />;
            })}
          </Card>
        )}
      </>) : null}

      {tab === 'events' ? (<>
        <View style={{ flexDirection: 'row', gap: sp.sm, flexWrap: 'wrap' }}>
          <Button title="All events" size="sm" kind="secondary" onPress={() => router.push('/events')} />
          <Button title="Meetups" size="sm" kind="secondary" onPress={() => router.push('/meetups')} />
          <Button title="Opportunities" size="sm" kind="secondary" onPress={() => router.push('/opportunities')} />
          <Button title="Ideas" size="sm" kind="secondary" onPress={() => router.push('/ideas')} />
        </View>
        {!ev.data ? <Shimmer width="100%" height={120} radius={12} /> : ev.data.length === 0 ? <Empty title="No upcoming events" body="Host one from Events." action={<Button title="Open events" size="sm" onPress={() => router.push('/events')} />} /> : (
          <Card style={{ gap: 0, paddingVertical: sp.sm }}>
            {ev.data.map((e, i) => <ListRow key={e.id} first={i === 0} lead={String(new Date(e.starts_at).getDate())} title={e.title} subtitle={`${when(e.starts_at)}${e.online ? ' · Online' : e.venue ? ' · ' + e.venue : ''}`} onPress={() => router.push(`/event/${e.id}`)} />)}
          </Card>
        )}
      </>) : null}
    </Screen>
  );
}
