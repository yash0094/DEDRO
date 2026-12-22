import AsyncStorage from '@react-native-async-storage/async-storage';
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { Text, TextInput, View } from 'react-native';
import { Header } from '../src/components/Header';
import { Badge, Card, Chip, ErrorText, ListRow, Loading, PageTitle, Screen } from '../src/components/ui';
import { useAuth } from '../src/lib/auth';
import { ASSETS } from '../src/lib/market';
import { NAV } from '../src/lib/nav';
import { errorText, supabase } from '../src/lib/supabase';
import { plain } from '../src/lib/usePages';
import { useMyCompanies } from '../src/lib/useCompany';
import { canDo } from '../src/lib/venture';
import { c, r, sp } from '../src/theme';

/** Discover: one search over people, companies, jobs, events, campaigns, posts, markets and pages. */
type Kind = 'people' | 'companies' | 'jobs' | 'events' | 'campaigns' | 'posts' | 'communities' | 'assets' | 'pages' | 'chats' | 'documents' | 'projects' | 'tasks';
type Hit = { id: string; kind: Kind; title: string; sub?: string; href: string };
const KINDS: [Kind | 'all', string][] = [['all', 'All'], ['people', 'People'], ['companies', 'Companies'], ['jobs', 'Jobs'], ['events', 'Events'], ['campaigns', 'Capital'], ['posts', 'Posts'], ['communities', 'Communities'], ['chats', 'Messages'], ['documents', 'Documents'], ['projects', 'Projects'], ['tasks', 'Tasks'], ['assets', 'Markets'], ['pages', 'Pages']];
const LABEL: Record<Kind, string> = { people: 'Person', companies: 'Company', jobs: 'Job', events: 'Event', campaigns: 'Raising', posts: 'Post', communities: 'Community', assets: 'Simulated', pages: 'Page', chats: 'Message', documents: 'Document', projects: 'Project', tasks: 'Task' };
const TRENDING = ['Seed', 'Fintech', 'Climate', 'Bengaluru', 'Remote', 'Angel', 'Hiring', 'Series A'];
const ACTIONS: [string, string][] = [['Ask DEDRO AI', '/ai'], ['Create a post', '/compose'], ['Add funds', '/portfolio?view=wallet&do=add'], ['Transfer money', '/portfolio?view=wallet&do=send'], ['Set a price alert', '/watchlist'], ['Post a job', '/companies'], ['New financial goal', '/goals']];
const KEY = 'dedro.recentSearches';
/** Your own things. The database's rules decide what comes back: your conversations, and the documents, projects and tasks you may already open. */
async function mine(term: string, like: string, n: number) {
  const [ms, dc, pj, tk] = await Promise.all([
    supabase.rpc('search_my_messages', { p_q: term, p_limit: n }),
    supabase.from('documents').select('id,title,kind,company_id,company:companies(name,owner_id)').ilike('title', like).order('created_at', { ascending: false }).limit(n),
    supabase.from('projects').select('id,name,status,company_id,company:companies(name)').ilike('name', like).order('created_at', { ascending: false }).limit(n),
    supabase.from('tasks').select('id,title,status,company_id,company:companies(name)').ilike('title', like).order('created_at', { ascending: false }).limit(n),
  ]);
  return { ms: (ms.data ?? []) as unknown as Msg[], dc: (dc.data ?? []) as unknown as Doc[], pj: (pj.data ?? []) as unknown as Work[], tk: (tk.data ?? []) as unknown as Work[] };   // a part that is not there yet simply finds nothing
}
type Msg = { kind: 'person' | 'group'; chat_id: string; chat_title: string; message_id: string; body: string; sender: string };
type Doc = { id: string; title: string; kind: string; company_id: string; company: { name: string; owner_id: string } | null };
type Work = { id: string; name?: string; title?: string; status: string; company_id: string; company: { name: string } | null };

export default function Search() {
  const { uid } = useAuth();
  const params = useLocalSearchParams<{ q?: string }>();
  const [q, setQ] = useState(typeof params.q === 'string' ? params.q : '');
  const [kind, setKind] = useState<Kind | 'all'>('all');
  const [hits, setHits] = useState<Hit[] | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [recent, setRecent] = useState<string[]>([]);
  useEffect(() => { AsyncStorage.getItem(KEY).then((v) => v && setRecent(JSON.parse(v))).catch(() => {}); }, []);
  const remember = (t: string) => { const n = [t, ...recent.filter((x) => x.toLowerCase() !== t.toLowerCase())].slice(0, 8); setRecent(n); AsyncStorage.setItem(KEY, JSON.stringify(n)).catch(() => {}); };

  useEffect(() => {
    const term = plain(q);
    if (term.length < 2) { setHits(null); return; }
    setHits(null); setErr(null); let live = true;             // an old, slow answer never replaces a newer one
    const t = setTimeout(async () => {
      const n = kind === 'all' ? 8 : 40, like = `%${term}%`, low = term.toLowerCase();
      const own = mine(term, like, n);
      const [pe, co, jo, ev, ca, po, cm] = await Promise.all([
        supabase.from('profiles').select('id,full_name,headline').or(`full_name.ilike.${like},username.ilike.${like},headline.ilike.${like}`).neq('id', uid).limit(n),
        supabase.from('companies').select('id,name,tagline,industry').eq('status', 'approved').or(`name.ilike.${like},tagline.ilike.${like},industry.ilike.${like}`).limit(n),
        supabase.from('jobs').select('id,title,work_mode,company:companies(name)').eq('is_open', true).ilike('title', like).limit(n),
        supabase.from('events').select('id,title,starts_at').ilike('title', like).limit(n),
        supabase.from('campaigns').select('id,title,target_rupees').eq('status', 'open').ilike('title', like).limit(n),
        supabase.rpc('search_posts', { p_q: term, p_limit: n }).then((r) => (r.error && /PGRST202|schema cache/i.test(`${r.error.code} ${r.error.message}`) ? supabase.from('posts').select('id,body').ilike('body', like).order('created_at', { ascending: false }).limit(n) : r)),      // quick search comes with update 0015
        supabase.from('communities').select('id,name,description').or(`name.ilike.${like},description.ilike.${like}`).limit(n),
      ]);
      const me = await own;
      if (!live) return;
      const bad = [pe, co, jo, ev, ca, po, cm].find((x) => x.error); if (bad) setErr(errorText(bad.error));
      setHits([
        ...(pe.data ?? []).map((x) => ({ id: x.id, kind: 'people' as const, title: x.full_name || 'Member', sub: x.headline || undefined, href: `/person/${x.id}` })),
        ...(co.data ?? []).map((x) => ({ id: x.id, kind: 'companies' as const, title: x.name, sub: [x.industry, x.tagline].filter(Boolean).join(' · '), href: `/company/${x.id}` })),
        ...((jo.data ?? []) as unknown as { id: string; title: string; work_mode: string; company: { name: string } | null }[]).map((x) => ({ id: x.id, kind: 'jobs' as const, title: x.title, sub: `${x.company?.name ?? ''} · ${x.work_mode}`, href: `/job/${x.id}` })),
        ...(ev.data ?? []).map((x) => ({ id: x.id, kind: 'events' as const, title: x.title, sub: new Date(x.starts_at).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' }), href: `/event/${x.id}` })),
        ...(ca.data ?? []).map((x) => ({ id: x.id, kind: 'campaigns' as const, title: x.title, sub: `Target ₹${Number(x.target_rupees).toLocaleString('en-IN')}`, href: `/campaign/${x.id}` })),
        ...((po.data ?? []) as { id: string; body: string }[]).map((x) => ({ id: x.id, kind: 'posts' as const, title: String(x.body).slice(0, 80), href: `/post/${x.id}` })),
        ...(cm.data ?? []).map((x) => ({ id: x.id, kind: 'communities' as const, title: x.name, sub: x.description || undefined, href: `/community/${x.id}` })),
        ...me.ms.map((x) => ({ id: x.message_id, kind: 'chats' as const, title: x.chat_title || 'Conversation', sub: `${x.sender}: ${x.body}`.slice(0, 100), href: x.kind === 'group' ? `/messages/group/${x.chat_id}` : `/messages/${x.chat_id}` })),
        // the owner opens the document centre; an investor the file was shared with opens the company
        ...me.dc.map((x) => ({ id: x.id, kind: 'documents' as const, title: x.title, sub: x.company?.name, href: x.company?.owner_id === uid ? `/documents?company=${x.company_id}` : `/company/${x.company_id}` })),
        ...me.pj.map((x) => ({ id: x.id, kind: 'projects' as const, title: x.name ?? '', sub: `${x.company?.name ?? ''} · ${x.status}`, href: `/work?company=${x.company_id}` })),
        ...me.tk.map((x) => ({ id: x.id, kind: 'tasks' as const, title: x.title ?? '', sub: `${x.company?.name ?? ''} · ${x.status === 'todo' ? 'to do' : x.status}`, href: `/work?company=${x.company_id}` })),
        ...ASSETS.filter((a) => a.symbol.toLowerCase().includes(low) || a.name.toLowerCase().includes(low)).map((a) => ({ id: a.symbol, kind: 'assets' as const, title: `${a.symbol} · ${a.name}`, sub: a.sector, href: `/markets?s=${a.symbol}` })),
        ...NAV.flatMap((g) => g.items.map((i) => ({ g, i }))).filter(({ i }) => `${i.label} ${i.desc}`.toLowerCase().includes(low)).map(({ g, i }) => ({ id: String(i.href), kind: 'pages' as const, title: i.label, sub: `${g.title} · ${i.desc}`, href: String(i.href) })),
      ]);
    }, 280);
    return () => { live = false; clearTimeout(t); };
  }, [q, uid, kind]);

  // Things a company member can start from here; each line shows only with the right role in at least one company.
  const companies = useMyCompanies().list ?? [];
  const start: [string, string][] = [
    ...(companies.some((x) => canDo(x, 'finance', 'rw')) ? [['New invoice or ledger entry', '/books'] as [string, string]] : []),
    ...(companies.some((x) => canDo(x, 'projects', 'rw')) ? [['New task or project', '/work'] as [string, string]] : []),
    ...(companies.some((x) => x.is_owner) ? [['Add a company document', '/documents'] as [string, string]] : []),
  ];
  const term = q.trim();
  const shown = (hits ?? []).filter((h) => kind === 'all' || h.kind === kind);
  const count = (k: Kind) => (hits ?? []).filter((h) => h.kind === k).length;
  return (
    <Screen header={<Header variant="inner" />} withNav={false}>
      <PageTitle title="DEDRO ONE" subtitle="Search, ask and start from one place." />
      <TextInput value={q} onChangeText={setQ} autoFocus placeholder="Search DEDRO or ask AI" placeholderTextColor={c.faint} returnKeyType="search"
        onSubmitEditing={() => term.length >= 2 && remember(term)} accessibilityLabel="Search DEDRO"
        style={{ minHeight: 50, borderRadius: r.md, borderWidth: 0, borderColor: c.amethyst, backgroundColor: c.input, color: c.ink, paddingHorizontal: 16, fontSize: 16 }} />
      {term.length >= 2 ? (
        <>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: sp.sm }}>
            {KINDS.map(([k, l]) => (k === 'all' || !hits || count(k) ? <Chip key={k} label={k === 'all' || !hits ? l : `${l} ${count(k)}`} active={kind === k} onPress={() => setKind(k)} /> : null))}
          </View>
          <ErrorText text={err} />
          <Card style={{ gap: 0, paddingVertical: sp.sm }}>
            <ListRow first title={`Ask DEDRO AI about “${term}”`} subtitle="Live AI answer" right={<Badge label="AI" tone="blue" />} onPress={() => { remember(term); router.push({ pathname: '/ai', params: { q: term } }); }} />
            {hits === null ? <Loading /> : shown.length === 0 ? <Text style={{ color: c.faint, paddingVertical: sp.md }}>No matches.</Text> : null}
            {shown.map((h) => <ListRow key={h.kind + h.id} lead={h.kind === 'pages' ? '→' : h.title} title={h.title} subtitle={h.sub} right={<Badge label={LABEL[h.kind]} />} onPress={() => { remember(term); router.push(h.href as never); }} />)}
          </Card>
        </>
      ) : (
        <View style={{ gap: sp.lg }}>
          <Card style={{ gap: 0, paddingVertical: sp.sm }}>
            <Text style={{ color: c.faint, fontSize: 12, fontWeight: '800', letterSpacing: 1, paddingVertical: sp.sm }}>QUICK ACTIONS</Text>
            {ACTIONS.map(([l, h], i) => <ListRow key={l} first={i === 0} title={l} onPress={() => router.push(h as never)} />)}
          </Card>
          {start.length ? (
            <Card style={{ gap: 0, paddingVertical: sp.sm }}>
              <Text style={{ color: c.faint, fontSize: 12, fontWeight: '800', letterSpacing: 1, paddingVertical: sp.sm }}>START FOR YOUR COMPANY</Text>
              {start.map(([l, h], i) => <ListRow key={l} first={i === 0} title={l} onPress={() => router.push(h as never)} />)}
            </Card>
          ) : null}
          {recent.length ? (
            <View style={{ gap: sp.sm }}>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
                <Text style={{ color: c.faint, fontSize: 12, fontWeight: '800', letterSpacing: 1 }}>RECENT SEARCHES</Text>
                <Text onPress={() => { setRecent([]); AsyncStorage.removeItem(KEY).catch(() => {}); }} style={{ color: c.amethystBright, fontWeight: '600', fontSize: 12.5 }}>Clear</Text>
              </View>
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: sp.sm }}>{recent.map((t) => <Chip key={t} label={t} onPress={() => setQ(t)} />)}</View>
            </View>
          ) : null}
          <View style={{ gap: sp.sm }}>
            <Text style={{ color: c.faint, fontSize: 12, fontWeight: '800', letterSpacing: 1 }}>TRENDING SEARCHES</Text>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: sp.sm }}>{TRENDING.map((t) => <Chip key={t} label={t} onPress={() => setQ(t)} />)}</View>
          </View>
          <Text style={{ color: c.faint, fontSize: 12 }}>Tip: on a computer, press Ctrl+K or / from anywhere to search.</Text>
        </View>
      )}
    </Screen>
  );
}
