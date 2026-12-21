import AsyncStorage from '@react-native-async-storage/async-storage';
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { Image, Pressable, ScrollView, Text, View } from 'react-native';
import { FounderDash, FounderHero, useFounderData } from '../../src/components/FounderDash';
import { Priorities, SupportTile } from '../../src/components/Priorities';
import { WelcomeTour } from '../../src/components/WelcomeTour';
import { Glyph } from '../../src/components/icons';
import { Header } from '../../src/components/Header';
import { useMode } from '../../src/lib/mode';
import { ago, Avatar, Sheet } from '../../src/components/kit';
import { LineChart } from '../../src/components/LineChart';
import { PulseLanes } from '../../src/components/PulseLanes';
import { ModeSwitch } from '../../src/components/ModeSwitch';
import { CATEGORIES, inCategory, modeBoost, type Category } from '../../src/lib/core';
import { asRankable, loadSignals } from '../../src/lib/feedData';
import { rank, type Signals } from '../../src/lib/feed';
import { PostCard, POST_SELECT, type FeedPost } from '../../src/components/PostCard';
import { Badge, Button, Chip, Empty, ErrorText, Field, ListRow, Panel, Screen, Segmented, Shimmer, StatTile } from '../../src/components/ui';
import { useAuth } from '../../src/lib/auth';
import { series, totals, type Investment } from '../../src/lib/calc';
import { inrShort } from '../../src/lib/format';
import { history, quote } from '../../src/lib/market';
import { errorText, mediaUrl, supabase } from '../../src/lib/supabase';
import { rows, useLoad } from '../../src/lib/useLoad';
import { pickImage } from '../../src/lib/upload';
import { c, r, sp } from '../../src/theme';

const WIDGETS: [string, string][] = [['overview', 'Financial overview'], ['markets', 'Markets'], ['opportunities', 'Opportunities'], ['events', 'Events'], ['trending', 'Trending'], ['people', 'People you may know'], ['business', 'New businesses']];
const WKEY = 'dedro.homeWidgets';

type Story = { id: string; user_id: string; caption: string; image_path: string | null; created_at: string; author: { full_name: string; avatar_path: string | null } | null };
type Dash = {
  wallet: number | null; inv: Investment[]; unread: number; requests: number; messages: number; inProgress: number;
  jobs: { id: string; title: string; work_mode: string; company: { name: string } | null }[];
  events: { id: string; title: string; starts_at: string; venue: string }[];
  companies: { id: string; name: string; tagline: string; verified: boolean; logo_path: string | null }[];
  people: { id: string; full_name: string; headline: string; avatar_path: string | null }[];
  tags: [string, number][];
};


export default function Home() {
  const { uid, profile } = useAuth();
  const mode = useMode();
  const founder = mode === 'founder';
  const fq = useFounderData(founder);
  const params = useLocalSearchParams<{ tab?: string }>();
  const [tab, setTab] = useState<'dashboard' | 'feed'>(params.tab === 'dashboard' ? 'dashboard' : 'feed');
  useEffect(() => { if (params.tab === 'feed' || params.tab === 'dashboard') setTab(params.tab); }, [params.tab]);
  const [filter, setFilter] = useState<Category>('foryou');
  const [hidden, setHidden] = useState<string[]>([]);
  const [order, setOrder] = useState<string[]>(WIDGETS.map((w) => w[0]));
  const [off, setOff] = useState<string[]>([]);
  const [custom, setCustom] = useState(false);
  const [story, setStory] = useState<Story | null>(null);
  const [newStory, setNewStory] = useState(false);
  const [caption, setCaption] = useState('');
  const [storyImg, setStoryImg] = useState<string | null>(null);
  const [seen, setSeen] = useState<string[]>([]);
  const [err, setErr] = useState<string | null>(null);

  useEffect(() => { AsyncStorage.getItem(WKEY).then((v) => { if (v) { const j = JSON.parse(v); setOrder(j.order ?? order); setOff(j.off ?? []); } }).catch(() => {}); AsyncStorage.getItem('dedro.seenStories').then((v) => v && setSeen(JSON.parse(v))).catch(() => {}); }, []);
  const saveWidgets = (o: string[], f: string[]) => { setOrder(o); setOff(f); AsyncStorage.setItem(WKEY, JSON.stringify({ order: o, off: f })).catch(() => {}); };

  const dash = useLoad<Dash>(async () => {
    const [w, inv, un, rq, ms, ap, jobs, evs, cos, posts, ppl, cons] = await Promise.all([
      supabase.rpc('wallet_status'),
      supabase.from('investments').select('*, valuations(valued_on,value)').eq('user_id', uid),
      supabase.from('notifications').select('id', { count: 'exact', head: true }).eq('user_id', uid).is('read_at', null),
      supabase.from('connections').select('id', { count: 'exact', head: true }).eq('addressee_id', uid).eq('status', 'pending'),
      supabase.from('messages').select('id', { count: 'exact', head: true }).eq('recipient_id', uid).is('read_at', null),
      supabase.from('applications').select('id', { count: 'exact', head: true }).eq('applicant_id', uid).not('status', 'in', '(hired,rejected)'),
      supabase.from('jobs').select('id,title,work_mode,company:companies(name)').eq('is_open', true).order('created_at', { ascending: false }).limit(3),
      supabase.from('events').select('id,title,starts_at,venue').gte('starts_at', new Date().toISOString()).order('starts_at').limit(3),
      supabase.from('companies').select('id,name,tagline,verified,logo_path').eq('status', 'approved').order('created_at', { ascending: false }).limit(4),
      supabase.from('posts').select('body').order('created_at', { ascending: false }).limit(200),
      supabase.from('profiles').select('id,full_name,headline,avatar_path').neq('id', uid).neq('full_name', '').order('created_at', { ascending: false }).limit(12),
      supabase.from('connections').select('requester_id,addressee_id'),
    ]);
    const wal = w.data as { open?: boolean; balance?: number } | null;
    const tagCount = new Map<string, number>();
    for (const p of rows(posts)) for (const t of (p.body as string).match(/#[\w]+/g) ?? []) tagCount.set(t.toLowerCase(), (tagCount.get(t.toLowerCase()) ?? 0) + 1);
    const linked = new Set(rows(cons).flatMap((x) => [x.requester_id, x.addressee_id]));
    return {
      wallet: wal?.open ? (wal.balance ?? 0) / 100 : null,
      inv: rows(inv).map((x) => ({ ...x, amount: Number(x.amount), valuations: (x.valuations ?? []).map((v: { valued_on: string; value: number }) => ({ ...v, value: Number(v.value) })) })) as Investment[],
      unread: un.count ?? 0, requests: rq.count ?? 0, messages: ms.count ?? 0, inProgress: ap.count ?? 0,
      jobs: rows(jobs) as unknown as Dash['jobs'], events: rows(evs) as Dash['events'], companies: rows(cos) as Dash['companies'],
      people: (rows(ppl) as Dash['people']).filter((p) => !linked.has(p.id)).slice(0, 4),
      tags: [...tagCount.entries()].sort((a, b) => b[1] - a[1]).slice(0, 5),
    };
  }, [uid]);

  const feed = useLoad(async () => {
    const [sig, ps, fo, bm, hp, st, cn] = await Promise.all([
      loadSignals(uid, !!profile?.feed_personalise),
      supabase.from('posts').select(POST_SELECT).order('created_at', { ascending: false }).limit(60),
      supabase.from('follows').select('company_id').eq('user_id', uid),
      supabase.from('bookmarks').select('post_id').eq('user_id', uid),
      supabase.from('hidden_posts').select('post_id').eq('user_id', uid),
      supabase.from('stories').select('*, author:profiles(full_name,avatar_path)').order('created_at', { ascending: false }).limit(40),
      supabase.from('connections').select('requester_id,addressee_id').eq('status', 'accepted'),
    ]);
    return {
      connected: new Set(rows(cn).flatMap((x) => [x.requester_id as string, x.addressee_id as string]).filter((x) => x !== uid)),
      posts: rows(ps) as unknown as FeedPost[], follows: new Set(rows(fo).map((x) => x.company_id as string)),
      bookmarks: new Set(rows(bm).map((x) => x.post_id as string)), hidden: new Set(rows(hp).map((x) => x.post_id as string)),
      stories: rows(st) as unknown as Story[], sig,
    };
  }, [uid]);

  const d = dash.data;
  const t = totals(d?.inv ?? []);
  const cash = d?.wallet ?? 0;
  const net = t.current + cash;
  const spark = series(d?.inv ?? []).slice(-12);

  const posts = useMemo(() => {
    const f = feed.data; if (!f) return null;
    const shown = f.posts.filter((p) => !f.hidden.has(p.id) && !hidden.includes(p.id));
    const ctx = { connected: f.connected, followedCompanies: f.follows, followedPeople: f.sig.followed };
    const inCat = shown.filter((p) => inCategory(p, filter, ctx));
    if (filter === 'foryou') {       // Ranked by what you follow, like and save, plus freshness, then nudged by your view. Nothing hidden, nothing paid.
      const sig: Signals = { ...f.sig, hidden: new Set([...f.sig.hidden, ...hidden]) };
      const by = new Map(inCat.map((p) => [p.id, p]));
      return modeBoost(rank(inCat.map(asRankable), sig).map((x) => by.get(x.id)!), mode);
    }
    return inCat;
  }, [feed.data, filter, hidden, mode]);

  // Stories: one per author, unseen first, then newest.
  const storyList = useMemo(() => {
    const byAuthor = new Map<string, Story>();
    for (const s of feed.data?.stories ?? []) if (!byAuthor.has(s.user_id)) byAuthor.set(s.user_id, s);
    return [...byAuthor.values()].filter((s) => s.user_id !== uid).sort((a, b) => Number(seen.includes(a.id)) - Number(seen.includes(b.id)));
  }, [feed.data, seen, uid]);
  const myStory = feed.data?.stories.find((s) => s.user_id === uid) ?? null;
  const openStory = (s: Story) => { setStory(s); const n = [...new Set([...seen, s.id])].slice(-200); setSeen(n); AsyncStorage.setItem('dedro.seenStories', JSON.stringify(n)).catch(() => {}); };
  async function postStory() {
    const { error } = await supabase.from('stories').insert({ caption: caption.trim(), image_path: storyImg });
    if (error) return setErr(errorText(error));
    setNewStory(false); setCaption(''); setStoryImg(null); feed.reload();
  }

  const widget = (k: string) => {
    if (!d) return null;
    switch (k) {
      case 'overview': return (
        <Panel id="w.overview" key={k} title="Financial overview" caption="Holdings you recorded plus your demo wallet" action="Portfolio" onAction={() => router.push('/portfolio')}>
          <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: sp.md }}>
            <View style={{ flex: 1, gap: 2 }}>
              <Text style={{ color: c.faint, fontSize: 12 }}>Total value</Text>
              <Text style={{ color: c.ink, fontSize: 26, fontWeight: '800', letterSpacing: -0.5, fontVariant: ['tabular-nums'] }}>{inrShort(net)}</Text>
              <Text style={{ color: t.up ? c.gain : c.loss, fontSize: 12.5 }}>{t.invested ? `${t.up ? '↗ +' : '↘ −'}${inrShort(Math.abs(t.gain))} (${t.pct}%) on holdings` : 'No holdings recorded yet'}</Text>
            </View>
            <View style={{ width: 150 }}>{spark.length > 1 ? <LineChart points={spark} height={60} compact /> : null}</View>
          </View>
          <View style={{ flexDirection: 'row', gap: sp.sm, marginTop: sp.md }}>
            <StatTile label="Cash" value={d.wallet === null ? 'Not open' : inrShort(cash)} style={{ minWidth: 0 }} />
            <StatTile label="Invested" value={inrShort(t.invested)} style={{ minWidth: 0 }} />
            <StatTile label="Returns" value={`${t.up ? '+' : '−'}${inrShort(Math.abs(t.gain))}`} tone={t.up ? 'gain' : 'loss'} style={{ minWidth: 0 }} />
          </View>
          <View style={{ flexDirection: 'row', gap: sp.sm, marginTop: sp.md }}>
            <Button title="Add" size="sm" onPress={() => router.push('/portfolio?view=wallet&do=add')} style={{ flex: 1 }} />
            <Button title="Transfer" size="sm" kind="secondary" onPress={() => router.push('/portfolio?view=wallet&do=send')} style={{ flex: 1 }} />
            <Button title="Details" size="sm" kind="secondary" onPress={() => router.push('/analytics')} style={{ flex: 1 }} />
          </View>
        </Panel>);
      case 'markets': return (
        <Panel id="w.markets" key={k} title="Markets" caption="Simulated, not live" action="Open" onAction={() => router.push('/markets')}>
          {['DL50', 'DCLX', 'DVI', 'DGTX'].map((s, i) => {
            const q = quote(s); const h = history(s, 30).map((p, j) => ({ month: String(j), value: p.v }));
            return <ListRow key={s} first={i === 0} title={s} subtitle={q.price.toLocaleString('en-IN')} onPress={() => router.push({ pathname: '/markets', params: { s } })}
              right={<View style={{ flexDirection: 'row', alignItems: 'center', gap: sp.md }}><View style={{ width: 70 }}><LineChart points={h} height={28} compact /></View><Text style={{ color: q.change >= 0 ? c.gain : c.loss, fontWeight: '700', width: 60, textAlign: 'right' }}>{q.change >= 0 ? '+' : ''}{q.pct.toFixed(2)}%</Text></View>} />;
          })}
        </Panel>);
      case 'opportunities': return (
        <Panel id="w.opps" key={k} title="Opportunities" caption="Open roles" action="All" onAction={() => router.push('/opportunities')}>
          {d.jobs.length === 0 ? <Text style={{ color: c.faint }}>No open roles yet.</Text> : d.jobs.map((j, i) => (
            <ListRow key={j.id} first={i === 0} lead={j.company?.name ?? 'J'} title={j.title} subtitle={`${j.company?.name ?? ''} · ${j.work_mode}`} onPress={() => router.push(`/job/${j.id}`)} />))}
        </Panel>);
      case 'events': return (
        <Panel id="w.events" key={k} title="Events" caption="Coming up" action="All" onAction={() => router.push('/events')}>
          {d.events.length === 0 ? <Text style={{ color: c.faint }}>No upcoming events. Host one from Events.</Text> : d.events.map((e, i) => (
            <ListRow key={e.id} first={i === 0} lead={String(new Date(e.starts_at).getDate())} title={e.title} subtitle={`${new Date(e.starts_at).toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' })}${e.venue ? ' · ' + e.venue : ''}`} onPress={() => router.push(`/event/${e.id}`)} />))}
        </Panel>);
      case 'trending': return (
        <Panel id="w.trending" key={k} title="Trending" caption="Most used hashtags in posts">
          {d.tags.length === 0 ? <Text style={{ color: c.faint }}>No hashtags yet. Add #tags to your posts.</Text> : d.tags.map(([tag, n], i) => (
            <ListRow key={tag} first={i === 0} title={tag} value={`${n} post${n === 1 ? '' : 's'}`} onPress={() => router.push({ pathname: '/search', params: { q: tag.slice(1) } })} />))}
        </Panel>);
      case 'people': return (
        <Panel id="w.people" key={k} title="People you may know" action="Network" onAction={() => router.push('/network')}>
          {d.people.length === 0 ? <Text style={{ color: c.faint }}>No suggestions right now.</Text> : d.people.map((p, i) => (
            <ListRow key={p.id} first={i === 0} lead={p.full_name} title={p.full_name} subtitle={p.headline || undefined} onPress={() => router.push(`/person/${p.id}`)} />))}
        </Panel>);
      case 'business': return (
        <Panel id="w.business" key={k} title="New businesses" caption="Recently approved" action="Directory" onAction={() => router.push('/businesses')}>
          {d.companies.length === 0 ? <Text style={{ color: c.faint }}>No approved companies yet.</Text> : d.companies.map((co, i) => (
            <ListRow key={co.id} first={i === 0} lead={co.name} title={co.name} subtitle={co.tagline || undefined} right={co.verified ? <Badge label="Verified" tone="blue" /> : undefined} onPress={() => router.push(`/company/${co.id}`)} />))}
        </Panel>);
    }
    return null;
  };

  return (
    <Screen header={<Header />}>
      {tab === 'feed' ? <WelcomeTour /> : null}

      {/* Stories */}
      {tab === 'feed' ? <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: sp.md }}><ModeSwitch /></View> : null}
      {tab === 'feed' ? <Text style={{ color: c.faint, fontSize: 11.5, fontWeight: '800', letterSpacing: 1.4, marginBottom: -sp.sm }}>PULSE</Text> : null}
      {tab === 'feed' ? <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: sp.lg, paddingVertical: 2 }}>
        <Pressable onPress={() => (myStory ? openStory(myStory) : setNewStory(true))} style={{ width: 66, alignItems: 'center', gap: 6 }} accessibilityLabel="Your story">
          <View style={{ padding: 2, borderRadius: 22, backgroundColor: myStory ? c.amethyst : 'transparent' }}><Avatar name={profile?.full_name ?? 'Me'} path={profile?.avatar_path} size={56} /></View>
          <Text style={{ color: c.muted, fontSize: 11.5 }} numberOfLines={1}>{myStory ? 'Your story' : '+ Add story'}</Text>
        </Pressable>
        {storyList.map((s) => (
          <Pressable key={s.id} onPress={() => openStory(s)} style={{ width: 66, alignItems: 'center', gap: 6 }} accessibilityLabel={`Story by ${s.author?.full_name}`}>
            <View style={{ padding: 2, borderRadius: 22, backgroundColor: seen.includes(s.id) ? 'transparent' : c.amethystBright }}><Avatar name={s.author?.full_name ?? '?'} path={s.author?.avatar_path} size={56} /></View>
            <Text style={{ color: c.muted, fontSize: 11.5 }} numberOfLines={1}>{s.author?.full_name?.split(' ')[0] ?? 'Member'}</Text>
          </Pressable>
        ))}
        {(d?.companies ?? []).slice(0, 4).map((co) => (
          <Pressable key={'co' + co.id} onPress={() => router.push(`/company/${co.id}`)} style={{ width: 66, alignItems: 'center', gap: 6 }} accessibilityLabel={`Business ${co.name}`}>
            <View style={{ padding: 2, borderRadius: 16, borderWidth: 1.5, borderColor: c.line }}><Avatar name={co.name} path={co.logo_path} size={52} /></View>
            <Text style={{ color: c.muted, fontSize: 11.5 }} numberOfLines={1}>{co.name}</Text>
          </Pressable>
        ))}
        {(d?.events ?? []).slice(0, 3).map((e) => (
          <Pressable key={'ev' + e.id} onPress={() => router.push(`/event/${e.id}`)} style={{ width: 66, alignItems: 'center', gap: 6 }} accessibilityLabel={`Event ${e.title}`}>
            <View style={{ width: 56, height: 56, borderRadius: 16, backgroundColor: c.active, alignItems: 'center', justifyContent: 'center' }}><Glyph name="cal" size={22} color={c.amethystBright} /></View>
            <Text style={{ color: c.muted, fontSize: 11.5 }} numberOfLines={1}>{e.title}</Text>
          </Pressable>
        ))}
      </ScrollView> : null}

      {tab === 'dashboard' ? (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: sp.md }}>
          <Text accessibilityRole="header" style={{ color: c.ink, fontSize: 20, fontWeight: '800', flex: 1 }}>{founder ? 'My business' : 'My dashboard'}</Text>
          {!founder ? <Text onPress={() => setCustom(true)} style={{ color: c.amethystBright, fontWeight: '600', fontSize: 13 }}>Customise</Text> : null}
          <Text onPress={() => { setTab('feed'); router.setParams({ tab: '' }); }} style={{ color: c.amethystBright, fontWeight: '700', fontSize: 13 }}>Feed</Text>
        </View>
      ) : null}
      <ErrorText text={err || dash.err || feed.err} />

      {tab === 'dashboard' ? (<>
        <Priorities />

        <Text accessibilityRole="header" style={{ color: c.ink, fontSize: 16.5, fontWeight: '800', marginTop: sp.sm }}>Portfolio</Text>
        {(
          <View style={{ backgroundColor: c.surface, borderRadius: r.md, padding: sp.lg, gap: sp.md }}>
            <Pressable onPress={() => router.push('/portfolio')} accessibilityRole="button" accessibilityLabel="Net worth, open portfolio" style={{ gap: 2 }}>
              <Text style={{ color: c.faint, fontSize: 12, fontWeight: '700', letterSpacing: 1.2 }}>NET WORTH · DEMO</Text>
              {!d ? <Shimmer width={160} height={30} /> : <Text style={{ color: c.ink, fontSize: 30, fontWeight: '800', letterSpacing: -0.6, fontVariant: ['tabular-nums'] }}>{inrShort(net)}</Text>}
              <Text style={{ color: t.invested ? (t.up ? c.gain : c.loss) : c.faint, fontSize: 12.5 }}>{t.invested ? `${t.up ? '↗ +' : '↘ −'}${inrShort(Math.abs(t.gain))} (${t.pct}%) on holdings` : 'Holdings plus demo wallet'}</Text>
            </Pressable>
            <View style={{ flexDirection: 'row', gap: sp.sm }}>
              {([['Cash', d ? (d.wallet === null ? 'Open' : inrShort(cash)) : '…', '/portfolio?view=wallet'], ['Inbox', d ? String(d.unread) : '…', '/notifications'], ['Applied', d ? String(d.inProgress) : '…', '/applications']] as const).map(([l, v, h]) => (
                <Pressable key={l} onPress={() => router.push(h as never)} accessibilityRole="button" accessibilityLabel={`${l}: ${v}`}
                  style={({ pressed }) => ({ flex: 1, borderRadius: r.sm + 2, backgroundColor: pressed ? c.elevated : c.input, paddingVertical: 10, paddingHorizontal: 12, gap: 2 })}>
                  <Text style={{ color: c.faint, fontSize: 11 }}>{l}</Text>
                  <Text style={{ color: c.ink, fontSize: 15, fontWeight: '800', fontVariant: ['tabular-nums'] }} numberOfLines={1}>{v}</Text>
                </Pressable>
              ))}
            </View>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
              {([['Add', 'plus', '/portfolio?view=wallet&do=add'], ['Transfer', 'swap', '/portfolio?view=wallet&do=send'], ['Wallet', 'wallet', '/portfolio?view=wallet'], ['Investments', 'pie', '/portfolio?view=investments']] as const).map(([l, ic, h]) => (
                <Pressable key={l} onPress={() => router.push(h as never)} accessibilityRole="button" accessibilityLabel={l} style={{ alignItems: 'center', gap: 6, width: 68 }}>
                  {({ pressed }) => (<>
                    <View style={{ width: 46, height: 46, borderRadius: 23, backgroundColor: pressed ? c.elevated : c.active, alignItems: 'center', justifyContent: 'center' }}><Glyph name={ic} size={20} color={c.amethystBright} /></View>
                    <Text style={{ color: c.muted, fontSize: 11.5, fontWeight: '600' }}>{l}</Text>
                  </>)}
                </Pressable>
              ))}
            </View>
          </View>
        )}
        {founder ? <Text accessibilityRole="header" style={{ color: c.ink, fontSize: 16.5, fontWeight: '800', marginTop: sp.sm }}>Your business</Text> : null}
        {founder ? <FounderHero q={fq} /> : null}
        <SupportTile />
        {founder ? <FounderDash q={fq} /> : order.filter((k) => !off.includes(k)).map(widget)}
      </>) : (
        <>
          <View style={{ flexDirection: 'row', gap: sp.sm }}>
            <Pressable onPress={() => router.push('/compose')} accessibilityRole="button" accessibilityLabel="Write a post" style={{ flex: 1, flexDirection: 'row', alignItems: 'center', gap: sp.md, backgroundColor: c.surface, borderRadius: r.md, borderWidth: 0, borderColor: c.lineSubtle, padding: sp.md }}>
              <Avatar name={profile?.full_name ?? 'Me'} path={profile?.avatar_path} size={36} />
              <Text style={{ color: c.faint, flex: 1 }}>Share an update, result or opportunity…</Text>
            </Pressable>
            <Pressable onPress={() => router.push('/idea/new')} accessibilityRole="button" accessibilityLabel="Pitch your idea"
              style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: sp.md, borderRadius: r.md, backgroundColor: pressed ? c.elevated : c.active })}>
              <Glyph name="bulb" size={18} color={c.amethystBright} />
              <Text style={{ color: c.ink, fontWeight: '700', fontSize: 13 }}>Pitch idea</Text>
            </Pressable>
            <Pressable onPress={() => router.push('/compose?format=video')} accessibilityRole="button" accessibilityLabel="Create a Motion video"
              style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: sp.md, borderRadius: r.md, backgroundColor: pressed ? c.elevated : c.active })}>
              <Text style={{ color: c.amethystBright, fontSize: 15 }}>▶</Text>
              <Text style={{ color: c.ink, fontWeight: '700', fontSize: 13 }}>Motion</Text>
            </Pressable>
          </View>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: sp.sm }}>
            {CATEGORIES.map(([k, l]) => <Chip key={k} label={l} active={filter === k} onPress={() => setFilter(k)} />)}
          </ScrollView>
          {filter === 'foryou' ? <PulseLanes /> : null}
          {filter === 'tasks' ? <Priorities /> : null}
          {filter === 'finance' ? (
            <Pressable onPress={() => router.push('/portfolio')} accessibilityRole="button" accessibilityLabel="Open VAULT" style={{ backgroundColor: c.surface, borderRadius: r.md, padding: sp.lg, flexDirection: 'row', alignItems: 'center', gap: sp.md }}>
              <Glyph name="wallet" size={22} color={c.amethystBright} />
              <View style={{ flex: 1 }}><Text style={{ color: c.ink, fontWeight: '800' }}>Your VAULT</Text><Text style={{ color: c.faint, fontSize: 12.5 }}>{d ? `Net worth ${inrShort(net)} (demo)` : 'Wallet, investments and SIP'}</Text></View>
              <Text style={{ color: c.amethystBright, fontWeight: '700' }}>Open</Text>
            </Pressable>
          ) : null}
          {posts === null ? <><Shimmer width="100%" height={160} radius={12} /><Shimmer width="100%" height={160} radius={12} /></>
            : posts.length === 0 ? <Empty title="Nothing here yet" body={filter === 'connected' ? 'Connect with people and follow companies to see their posts here.' : 'Be the first to post.'} action={<Button title="Write a post" size="sm" onPress={() => router.push('/compose')} />} />
            : posts.map((p) => <PostCard key={p.id} post={p} bookmarked={!!feed.data?.bookmarks.has(p.id)} onChanged={feed.reload} onHide={(id) => setHidden((h) => [...h, id])} />)}
        </>
      )}

      <Sheet open={custom} onClose={() => setCustom(false)} title="Customise Home" subtitle="Reorder or hide dashboard widgets. Saved on this device.">
        {order.map((k, i) => (
          <View key={k} style={{ flexDirection: 'row', alignItems: 'center', gap: sp.sm, paddingVertical: 6 }}>
            <Text style={{ color: off.includes(k) ? c.faint : c.ink, flex: 1, fontWeight: '600' }}>{WIDGETS.find((w) => w[0] === k)?.[1]}</Text>
            <Text onPress={() => i > 0 && saveWidgets(order.map((x, j) => (j === i - 1 ? k : j === i ? order[i - 1] : x)), off)} style={{ color: i > 0 ? c.muted : c.line, fontSize: 16, padding: 6 }} accessibilityLabel="Move up">↑</Text>
            <Text onPress={() => i < order.length - 1 && saveWidgets(order.map((x, j) => (j === i + 1 ? k : j === i ? order[i + 1] : x)), off)} style={{ color: i < order.length - 1 ? c.muted : c.line, fontSize: 16, padding: 6 }} accessibilityLabel="Move down">↓</Text>
            <Text onPress={() => saveWidgets(order, off.includes(k) ? off.filter((x) => x !== k) : [...off, k])} style={{ color: c.amethystBright, fontWeight: '700', width: 46, textAlign: 'right' }}>{off.includes(k) ? 'Show' : 'Hide'}</Text>
          </View>
        ))}
      </Sheet>

      <Sheet open={!!story} onClose={() => setStory(null)} title={story?.author?.full_name ?? 'Story'} subtitle={story ? ago(story.created_at) : ''}>
        {story?.image_path ? <Image source={{ uri: mediaUrl(story.image_path) }} style={{ width: '100%', aspectRatio: 4 / 5, borderRadius: r.md, backgroundColor: c.surface2 }} /> : null}
        {story?.caption ? <Text style={{ color: c.ink, fontSize: 16, lineHeight: 23 }}>{story.caption}</Text> : null}
        {story?.user_id === uid ? <Button title="Delete story" kind="danger" onPress={async () => { await supabase.from('stories').delete().eq('id', story.id); setStory(null); feed.reload(); }} /> : null}
        {story?.user_id === uid ? <Button title="Post a new story" kind="secondary" onPress={() => { setStory(null); setNewStory(true); }} /> : null}
      </Sheet>
      <Sheet open={newStory} onClose={() => setNewStory(false)} title="Your story" subtitle="Visible for 24 hours">
        <Field label="Caption" value={caption} onChangeText={setCaption} maxLength={200} multiline />
        {storyImg ? <Image source={{ uri: mediaUrl(storyImg) }} style={{ width: '100%', aspectRatio: 4 / 5, borderRadius: r.md }} /> : null}
        <Button title={storyImg ? 'Change photo' : 'Add a photo'} kind="secondary" onPress={async () => { try { const p = await pickImage(uid, [4, 5]); if (p) setStoryImg(p); } catch (e) { setErr(errorText(e)); } }} />
        <Button title="Post story" disabled={!caption.trim() && !storyImg} onPress={postStory} />
      </Sheet>
    </Screen>
  );
}
