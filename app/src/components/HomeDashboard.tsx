import { router, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import { useUserId } from '../lib/auth';
import { portfolioSeries, portfolioTotals, type InvestmentRecord } from '../lib/calc';
import { inrShort } from '../lib/format';
import { supabase } from '../lib/supabase';
import { c, r, sp } from '../theme';
import { HomePrimary } from './HomePrimary';
import { LineChart } from './LineChart';
import { Ticker } from './Ticker';
import { Badge, Button, Card, ListRow, Panel, SectionHeader, StatTile } from './ui';

type Job = { id: string; title: string; work_mode: string; location: string | null; company: { name: string } | null };
type Ev = { id: string; title: string; starts_at: string; venue: string | null };
type Co = { id: string; name: string; short_description: string | null; verified: boolean };
type Note = { id: string; title: string; body: string | null; created_at: string; read_at: string | null };
type Data = {
  name: string; wallet: number | null; inv: InvestmentRecord[]; unread: number; applications: number;
  jobs: Job[]; events: Ev[]; companies: Co[]; notes: Note[];
};

const CHIPS = ['Summarise my portfolio', 'Find companies near me', 'Explain startup valuation', 'Draft an investor update'];
const ACTIONS: [string, string][] = [['Record investment', '/portfolio-record'], ['Post an update', '/company/post'], ['Register company', '/company/register'], ['Post a job', '/company/job'], ['Create event', '/event/new'], ['Pitch a startup', '/pitch']];

function greeting(d = new Date()) {
  const h = d.getHours();
  return h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening';
}
const when = (iso: string) => new Date(iso).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });
let cache: { uid: string; d: Data } | null = null;

/** Home dashboard. Every number comes from the database; only the market strip is simulated (and says so). */
export function HomeDashboard() {
  const uid = useUserId();
  const [d, setD] = useState<Data | null>(cache && cache.uid === uid ? cache.d : null);
  const [q, setQ] = useState('');

  useFocusEffect(useCallback(() => {
    (async () => {
      const [prof, wal, inv, unread, apps, jobs, evs, cos, notes] = await Promise.all([
        supabase.from('profiles').select('full_name').eq('id', uid).maybeSingle(),
        supabase.rpc('wallet_status'),
        supabase.from('investments').select('id,company_id,amount_invested,invested_on,valuations:investment_valuations(valued_on,value)').eq('user_id', uid),
        supabase.from('notifications').select('id', { count: 'exact', head: true }).eq('recipient_id', uid).is('read_at', null),
        supabase.from('job_applications').select('id', { count: 'exact', head: true }).eq('applicant_id', uid).in('status', ['submitted', 'shortlisted']),
        supabase.from('jobs').select('id,title,work_mode,location,company:companies(name)').eq('is_open', true).order('created_at', { ascending: false }).limit(3),
        supabase.from('events').select('id,title,starts_at,venue').gte('starts_at', new Date().toISOString()).order('starts_at').limit(3),
        supabase.from('companies').select('id,name,short_description,verified').eq('status', 'approved').order('created_at', { ascending: false }).limit(4),
        supabase.from('notifications').select('id,title,body,created_at,read_at').eq('recipient_id', uid).order('created_at', { ascending: false }).limit(4),
      ]);
      const w = wal.data as { balance?: number } | null;
      const next: Data = {
        name: ((prof.data?.full_name as string) || '').split(' ')[0],
        wallet: w && typeof w.balance === 'number' ? w.balance / 100 : null,
        inv: ((inv.data ?? []) as unknown as InvestmentRecord[]).map((x) => ({ ...x, amount_invested: Number(x.amount_invested), valuations: (x.valuations ?? []).map((v) => ({ ...v, value: Number(v.value) })) })),
        unread: unread.count ?? 0, applications: apps.count ?? 0,
        jobs: (jobs.data ?? []) as unknown as Job[], events: (evs.data ?? []) as Ev[], companies: (cos.data ?? []) as Co[], notes: (notes.data ?? []) as Note[],
      };
      cache = { uid, d: next };
      setD(next);
    })();
  }, [uid]));

  const t = portfolioTotals(d?.inv ?? []);
  const series = portfolioSeries(d?.inv ?? []).slice(-13);
  const cash = d?.wallet ?? 0;
  const net = t.current + cash;
  const today = new Date().toLocaleDateString('en-IN', { weekday: 'long', day: 'numeric', month: 'long' });
  const ask = (text?: string) => router.push(text ? { pathname: '/ai', params: { q: text } } : '/ai');
  const attention = [
    d?.unread ? `${d.unread} unread notification${d.unread === 1 ? '' : 's'}` : null,
    d?.applications ? `${d.applications} application${d.applications === 1 ? '' : 's'} in progress` : null,
  ].filter(Boolean);

  return (
    <View style={{ gap: sp.lg }}>
      {/* Four primary options: always the first row */}
      <HomePrimary />

      {/* Welcome and ask */}
      <Card style={{ gap: sp.md, backgroundColor: c.surface2, borderColor: c.line }}>
        <View style={{ gap: 4 }}>
          <Text style={{ color: c.faint, fontSize: 12.5, fontWeight: '600' }}>{today}</Text>
          <Text style={{ color: c.ink, fontSize: 25, fontWeight: '800', letterSpacing: -0.4 }}>{greeting()}{d?.name ? `, ${d.name}` : ''}</Text>
          <Text style={{ color: c.muted, fontSize: 13.5, lineHeight: 19 }}>
            {d === null ? 'Loading your summary…' : attention.length ? `You have ${attention.join(' and ')}.` : 'You are all caught up.'}
          </Text>
        </View>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: sp.sm, borderRadius: r.sm + 2, borderWidth: 1, borderColor: c.line, backgroundColor: c.input, paddingLeft: sp.md }}>
          <Text style={{ color: c.amethystBright, fontSize: 15 }}>✦</Text>
          <TextInput value={q} onChangeText={setQ} onSubmitEditing={() => ask(q.trim() || undefined)} returnKeyType="send"
            placeholder="Ask, search or act across DEDRO" placeholderTextColor={c.faint} accessibilityLabel="Ask DEDRO AI"
            style={{ flex: 1, minHeight: 46, color: c.ink, fontSize: 14.5 }} />
        </View>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: sp.sm }}>
          {CHIPS.map((x) => (
            <Pressable key={x} onPress={() => ask(x)} style={{ borderRadius: r.sm, borderWidth: 1, borderColor: c.line, paddingHorizontal: 11, paddingVertical: 7 }}>
              <Text style={{ color: c.muted, fontSize: 12.5, fontWeight: '600' }}>{x}  →</Text>
            </Pressable>
          ))}
        </ScrollView>
      </Card>

      {/* Four tiles */}
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: sp.md }}>
        <StatTile label="Net worth" loading={!d} count={net} format={inrShort} value={d ? inrShort(net) : '—'} sub={t.invested ? `${t.amount >= 0 ? '↗ +' : '↘ '}${inrShort(Math.abs(t.amount))} (${t.pct}%)` : 'Wallet and holdings'} tone={t.invested ? (t.isProfit ? 'gain' : 'loss') : undefined} onPress={() => router.push('/portfolio')} />
        <StatTile label="Cash available" loading={!d} count={d && d.wallet !== null ? cash : undefined} format={inrShort} value={d ? (d.wallet === null ? 'Set up' : inrShort(cash)) : '—'} sub="Demo wallet" onPress={() => router.push('/portfolio')} />
        <StatTile label="Inbox" loading={!d} count={d?.unread} format={(n) => String(Math.round(n))} value={d ? String(d.unread) : '—'} sub="Unread notifications" onPress={() => router.push('/notifications')} />
        <StatTile label="In progress" loading={!d} count={d?.applications} format={(n) => String(Math.round(n))} value={d ? String(d.applications) : '—'} sub="Applications" onPress={() => router.push('/my-work')} />
      </View>

      <Ticker />

      {/* Portfolio overview */}
      <Card>
        <SectionHeader title="Portfolio overview" caption="From investments you recorded" action="Details" onAction={() => router.push('/portfolio')} />
        <View style={{ flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between', gap: sp.md }}>
          <View style={{ gap: 2 }}>
            <Text style={{ color: c.faint, fontSize: 12 }}>Holdings value</Text>
            <Text style={{ color: c.ink, fontSize: 26, fontWeight: '800', letterSpacing: -0.5 }}>{inrShort(t.current)}</Text>
            <Text style={{ color: t.isProfit ? c.gain : c.loss, fontSize: 12.5 }}>{t.invested ? `${t.amount >= 0 ? '+' : '−'}${inrShort(Math.abs(t.amount))} all time` : 'Nothing recorded yet'}</Text>
          </View>
          <View style={{ flex: 1, maxWidth: 180 }}>{series.length > 1 ? <LineChart points={series} height={64} compact /> : null}</View>
        </View>
        <View style={{ flexDirection: 'row', gap: sp.sm }}>
          <Button title="Add funds" size="sm" onPress={() => router.push({ pathname: '/portfolio', params: { view: 'wallet' } })} style={{ flex: 1 }} />
          <Button title="Transfer" size="sm" kind="secondary" onPress={() => router.push({ pathname: '/portfolio', params: { view: 'wallet' } })} style={{ flex: 1 }} />
          <Button title="Record" size="sm" kind="secondary" onPress={() => router.push('/portfolio-record')} style={{ flex: 1 }} />
        </View>
      </Card>

      {/* Opportunities: real jobs and events */}
      <Panel id="home.opps" title="Opportunities" caption="Open roles and upcoming events" action="All" onAction={() => router.push('/discover')}>
        {d && !d.jobs.length && !d.events.length ? <Text style={{ color: c.faint, paddingVertical: sp.md }}>No open roles or upcoming events yet.</Text> : null}
        {d?.jobs.map((j, i) => (
          <ListRow key={j.id} first={i === 0} lead={j.company?.name ?? 'J'} title={j.title} subtitle={`${j.company?.name ?? 'Company'} · ${j.work_mode}${j.location ? ' · ' + j.location : ''}`} right={<Badge label="Role" tone="blue" />} onPress={() => router.push(`/apply/${j.id}`)} />
        ))}
        {d?.events.map((e, i) => (
          <ListRow key={e.id} first={!d.jobs.length && i === 0} lead={when(e.starts_at).split(' ')[0]} title={e.title} subtitle={`${when(e.starts_at)}${e.venue ? ' · ' + e.venue : ''}`} right={<Badge label="Event" />} onPress={() => router.push(`/event/${e.id}`)} />
        ))}
      </Panel>

      {/* Trending businesses: newest approved companies */}
      <Panel id="home.new" title="New on DEDRO" caption="Recently approved businesses" action="Directory" onAction={() => router.push('/discover/businesses')}>
        {d && !d.companies.length ? <Text style={{ color: c.faint, paddingVertical: sp.md }}>No approved companies yet.</Text> : null}
        {d?.companies.map((co, i) => (
          <ListRow key={co.id} first={i === 0} lead={co.name} title={co.name} subtitle={co.short_description || undefined} right={co.verified ? <Badge label="Verified" tone="blue" /> : undefined} onPress={() => router.push(`/company/${co.id}`)} />
        ))}
      </Panel>

      {/* Recent activity */}
      <Panel id="home.activity" title="Recent activity" action="Inbox" onAction={() => router.push('/notifications')}>
        {d && !d.notes.length ? <Text style={{ color: c.faint, paddingVertical: sp.md }}>Nothing yet. Follows, applications and approvals show up here.</Text> : null}
        {d?.notes.map((n, i) => (
          <ListRow key={n.id} first={i === 0} title={n.title} subtitle={`${n.body ? n.body + ' · ' : ''}${when(n.created_at)}`} right={!n.read_at ? <View style={{ width: 7, height: 7, borderRadius: 4, backgroundColor: c.amethystBright }} /> : undefined} />
        ))}
      </Panel>

      {/* Quick actions */}
      <Panel id="home.actions" title="Quick actions" startFolded>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: sp.sm }}>
          {ACTIONS.map(([l, h]) => (
            <Pressable key={l} onPress={() => router.push(h as never)} style={({ pressed }) => ({ flexGrow: 1, flexBasis: '30%', minHeight: 44, borderRadius: r.sm + 2, borderWidth: 1, borderColor: c.line, backgroundColor: pressed ? c.elevated : c.input, alignItems: 'center', justifyContent: 'center', paddingHorizontal: sp.sm })}>
              <Text style={{ color: c.ink, fontSize: 12.5, fontWeight: '700', textAlign: 'center' }}>{l}</Text>
            </Pressable>
          ))}
        </View>
      </Panel>
    </View>
  );
}
