import AsyncStorage from '@react-native-async-storage/async-storage';
import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { Pressable, Text, TextInput, View } from 'react-native';
import { Header } from '../src/components/Header';
import { Badge, Card, Chip, ListRow, Loading, Screen } from '../src/components/ui';
import { useUserId } from '../src/lib/auth';
import { supabase } from '../src/lib/supabase';
import { c, r, sp } from '../src/theme';

/** One search for people, businesses, jobs, events and campaigns. Every query runs under the normal database rules. */
type Kind = 'people' | 'businesses' | 'jobs' | 'events' | 'campaigns';
type Hit = { id: string; kind: Kind; title: string; sub?: string; href: string };
const KINDS: [Kind | 'all', string][] = [['all', 'All'], ['people', 'People'], ['businesses', 'Businesses'], ['jobs', 'Jobs'], ['events', 'Events'], ['campaigns', 'Campaigns']];
const LABEL: Record<Kind, string> = { people: 'Person', businesses: 'Business', jobs: 'Job', events: 'Event', campaigns: 'Campaign' };
const ACTIONS: [string, string][] = [['Ask DEDRO AI', '/ai'], ['Add funds', '/portfolio?view=wallet'], ['Record an investment', '/portfolio-record'], ['Post a job', '/company/job'], ['Host an event', '/event/new'], ['Start a campaign', '/fundraise']];
const TRENDING = ['Seed investors', 'Climate tech', 'Fintech', 'Product designer', 'Series A', 'Bengaluru', 'Remote', 'Angel'];
const RECENT = 'dedro.recentSearches';

export default function Search() {
  const uid = useUserId();
  const [q, setQ] = useState('');
  const [kind, setKind] = useState<Kind | 'all'>('all');
  const [hits, setHits] = useState<Hit[] | null>(null);
  const [recent, setRecent] = useState<string[]>([]);
  useEffect(() => { AsyncStorage.getItem(RECENT).then((v) => setRecent(v ? JSON.parse(v) : [])).catch(() => {}); }, []);

  function remember(term: string) {
    const next = [term, ...recent.filter((x) => x.toLowerCase() !== term.toLowerCase())].slice(0, 6);
    setRecent(next); AsyncStorage.setItem(RECENT, JSON.stringify(next)).catch(() => {});
  }

  useEffect(() => {
    const term = q.trim().replace(/[%,()]/g, '');
    if (term.length < 2) { setHits(null); return; }
    setHits(null);
    const t = setTimeout(async () => {
      const like = `%${term}%`;
      const [pe, co, jo, ev, ca] = await Promise.all([
        supabase.from('profiles').select('id,full_name,headline').or(`full_name.ilike.${like},username.ilike.${like}`).neq('id', uid).limit(8),
        supabase.from('companies').select('id,name,tagline').eq('status', 'approved').or(`name.ilike.${like},tagline.ilike.${like}`).limit(8),
        supabase.from('jobs').select('id,title,work_mode,company:companies(name)').eq('is_open', true).ilike('title', like).limit(8),
        supabase.from('events').select('id,title,starts_at').ilike('title', like).limit(8),
        supabase.from('campaigns').select('id,title,target_rupees').eq('status', 'open').ilike('title', like).limit(8),
      ]);
      const out: Hit[] = [
        ...(pe.data ?? []).map((x) => ({ id: x.id, kind: 'people' as const, title: x.full_name || 'Member', sub: x.headline || undefined, href: '/connections' })),
        ...(co.data ?? []).map((x) => ({ id: x.id, kind: 'businesses' as const, title: x.name, sub: x.tagline || undefined, href: `/company/${x.id}` })),
        ...((jo.data ?? []) as unknown as { id: string; title: string; work_mode: string; company: { name: string } | null }[]).map((x) => ({ id: x.id, kind: 'jobs' as const, title: x.title, sub: [x.company?.name, x.work_mode].filter(Boolean).join(' · '), href: `/apply/${x.id}` })),
        ...(ev.data ?? []).map((x) => ({ id: x.id, kind: 'events' as const, title: x.title, sub: new Date(x.starts_at).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' }), href: `/event/${x.id}` })),
        ...(ca.data ?? []).map((x) => ({ id: x.id, kind: 'campaigns' as const, title: x.title, sub: `Target ₹${Number(x.target_rupees).toLocaleString('en-IN')}`, href: '/fundraise' })),
      ];
      setHits(out);
    }, 300);
    return () => clearTimeout(t);
  }, [q, uid]);

  const term = q.trim();
  const shown = (hits ?? []).filter((h) => kind === 'all' || h.kind === kind);
  const count = (k: Kind) => (hits ?? []).filter((h) => h.kind === k).length;
  const open = (h: Hit) => { remember(term); router.push(h.href as never); };

  return (
    <Screen header={<Header variant="inner" />} withNav={false}>
      <TextInput value={q} onChangeText={setQ} autoFocus placeholder="Search people, businesses, jobs, events" placeholderTextColor={c.faint}
        returnKeyType="search" onSubmitEditing={() => term.length >= 2 && remember(term)} accessibilityLabel="Search DEDRO"
        style={{ minHeight: 50, borderRadius: r.md, borderWidth: 1, borderColor: c.amethyst, backgroundColor: c.input, color: c.ink, paddingHorizontal: 16, fontSize: 16 }} />

      {term.length >= 2 ? (
        <>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: sp.sm }}>
            {KINDS.map(([k, l]) => <Chip key={k} label={k === 'all' || !hits ? l : `${l} ${count(k)}`} active={kind === k} onPress={() => setKind(k)} />)}
          </View>
          <Card style={{ gap: 0, paddingVertical: sp.sm }}>
            <ListRow first title={`Ask DEDRO AI about “${term}”`} subtitle="Live AI answer" onPress={() => { remember(term); router.push({ pathname: '/ai', params: { q: term } }); }} right={<Badge label="AI" tone="blue" />} />
            {hits === null ? <Loading /> : shown.length === 0 ? <Text style={{ color: c.faint, paddingVertical: sp.md }}>No matches{kind !== 'all' ? ' in this category' : ''}.</Text> : null}
            {shown.map((h) => <ListRow key={h.kind + h.id} lead={h.title} title={h.title} subtitle={h.sub} onPress={() => open(h)} right={<Badge label={LABEL[h.kind]} />} />)}
          </Card>
        </>
      ) : (
        <View style={{ gap: sp.lg }}>
          {recent.length ? (
            <View style={{ gap: sp.sm }}>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
                <Text style={{ color: c.faint, fontSize: 12, fontWeight: '800', letterSpacing: 1 }}>RECENT</Text>
                <Text onPress={() => { setRecent([]); AsyncStorage.removeItem(RECENT).catch(() => {}); }} style={{ color: c.amethystBright, fontSize: 12.5, fontWeight: '600' }}>Clear</Text>
              </View>
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: sp.sm }}>{recent.map((t) => <Chip key={t} label={t} onPress={() => setQ(t)} />)}</View>
            </View>
          ) : null}
          <View style={{ gap: sp.sm }}>
            <Text style={{ color: c.faint, fontSize: 12, fontWeight: '800', letterSpacing: 1 }}>TRENDING</Text>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: sp.sm }}>{TRENDING.map((t) => <Chip key={t} label={t} onPress={() => setQ(t)} />)}</View>
          </View>
          <View style={{ gap: sp.sm }}>
            <Text style={{ color: c.faint, fontSize: 12, fontWeight: '800', letterSpacing: 1 }}>QUICK ACTIONS</Text>
            <Card style={{ gap: 0, paddingVertical: sp.sm }}>
              {ACTIONS.map(([l, h], i) => (
                <Pressable key={l} onPress={() => router.push(h as never)} accessibilityRole="button" style={({ pressed }) => ({ flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 13, borderTopWidth: i === 0 ? 0 : 1, borderTopColor: c.lineSubtle, opacity: pressed ? 0.7 : 1 })}>
                  <Text style={{ color: c.ink, fontWeight: '600' }}>{l}</Text><Text style={{ color: c.faint }}>→</Text>
                </Pressable>
              ))}
            </Card>
          </View>
        </View>
      )}
    </Screen>
  );
}
