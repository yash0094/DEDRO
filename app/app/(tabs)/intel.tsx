import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { Text, View } from 'react-native';
import { Donut } from '../../src/components/Donut';
import { Header } from '../../src/components/Header';
import { HubGrid, type HubGroup } from '../../src/components/Hub';
import { InvestorAttention } from '../../src/components/InvestorAttention';
import { ago } from '../../src/components/kit';
import { Badge, Button, Card, Empty, ErrorText, ListRow, Notice, PageTitle, Panel, Screen, SectionHeader, Shimmer, StatTile } from '../../src/components/ui';
import { useAuth } from '../../src/lib/auth';
import { loadCampaigns } from '../../src/lib/campaigns';
import { split, totals, type Investment } from '../../src/lib/calc';
import { daysLeft, share, type Round } from '../../src/lib/discovery';
import { inrShort, signed } from '../../src/lib/format';
import { triggered } from '../../src/lib/invest';
import { ASSETS, CALENDAR, NEWS, quote } from '../../src/lib/market';
import { kindLabel, type NoteKind } from '../../src/lib/notes';
import { useWorkspaceReady } from '../../src/lib/ready';
import { supabase } from '../../src/lib/supabase';
import { rows, useLoad } from '../../src/lib/useLoad';
import { c, sp } from '../../src/theme';

const TOOLS: HubGroup[] = [
  { title: 'Analyse', tiles: [
    { label: 'Technical analysis', desc: 'Candles, averages, RSI, MACD', href: '/analysis', icon: 'trend' },
    { label: 'Markets', desc: 'Simulated indices and movers', href: '/markets', icon: 'pie' },
    { label: 'Watchlist', desc: 'Lists and alerts', href: '/watchlist', icon: 'eye' },
    { label: 'Research Centre', desc: 'Notes, theses and reports', href: '/research', icon: 'doc' },
  ] },
  { title: 'Companies', tiles: [
    { label: 'Businesses', desc: 'Company directory', href: '/businesses', icon: 'building' },
    { label: 'Ventures', desc: 'Startups by stage', href: '/ventures', icon: 'rocket' },
    { label: 'Sourced records', desc: 'Bengaluru, with sources. Not live', href: '/archive', icon: 'folder' },
    { label: 'Company updates', desc: 'From companies you follow', href: '/updates', icon: 'mail' },
    { label: 'Investors', desc: 'Who else is investing', href: '/investors', icon: 'users' },
  ] },
  { title: 'AI helpers (draft and explain only)', tiles: [
    { label: 'AI research', desc: 'Briefs on a topic', href: '/ai?ws=research', icon: 'spark' },
    { label: 'AI finance', desc: 'Ratios and valuation', href: '/ai?ws=finance', icon: 'scale' },
    { label: 'Document analysis', desc: 'Paste text, get key points', href: '/ai?ws=documents', icon: 'doc' },
    { label: 'Assistant', desc: 'Chat with saved history', href: '/ai', icon: 'chat' },
  ] },
];

type W = { id: string; symbol: string; alert_above: number | null; alert_below: number | null };
type N = { id: string; title: string; kind: NoteKind; pinned: boolean; updated_at: string };

/** INTEL (investor): a dashboard of your own holdings, watchlist and research, with market tools. Market data here is simulated or historical, never live. */
export default function Intel() {
  const { uid } = useAuth();
  const ready = useWorkspaceReady();
  const [now, setNow] = useState(Date.now());
  useEffect(() => { const t = setInterval(() => setNow(Date.now()), 5000); return () => clearInterval(t); }, []);

  const d = useLoad(async () => {
    if (ready === null) return null;
    const [inv, wl, rounds, notes] = await Promise.all([
      supabase.from('investments').select('*, valuations(valued_on,value)').eq('user_id', uid).limit(300),
      supabase.from('watchlist').select('id,symbol,alert_above,alert_below').eq('user_id', uid).order('created_at').limit(60),
      loadCampaigns({ status: 'open' }),
      ready ? supabase.from('research_notes').select('id,title,kind,pinned,updated_at').eq('user_id', uid).order('pinned', { ascending: false }).order('updated_at', { ascending: false }).limit(4) : Promise.resolve({ data: [] as N[], error: null }),
    ]);
    return {
      inv: rows(inv).map((x) => ({ ...x, amount: Number(x.amount), valuations: (x.valuations ?? []).map((v: { valued_on: string; value: number }) => ({ ...v, value: Number(v.value) })) })) as Investment[],
      wl: rows(wl) as W[],
      rounds: (rounds as Round[]).slice(0, 50),
      notes: (rows(notes) as N[]),
    };
  }, [uid, ready]);

  const data = d.data;
  const t = data ? totals(data.inv) : null;
  const alloc = data ? split(data.inv, 'category') : [];
  const hits = data ? triggered(data.wl, (s) => (ASSETS.some((a) => a.symbol === s) ? quote(s, now).price : null)) : [];
  const closing = data ? [...data.rounds].sort((a, b) => daysLeft(a.closes_on) - daysLeft(b.closes_on)).filter((r) => daysLeft(r.closes_on) >= 0).slice(0, 3) : [];

  return (
    <Screen header={<Header />}>
      <PageTitle title="INTEL" icon="trend" subtitle="Your view of the market, your holdings and your research." />
      <Notice text="Prices and indices in DEDRO are simulated or historical, never live. AI only drafts and explains. Nothing here is investment advice." />
      <ErrorText text={d.err} />

      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: sp.md }}>
        <StatTile label="Portfolio value" count={t?.current ?? 0} format={inrShort} value="" loading={!t} onPress={() => router.push('/portfolio')} />
        <StatTile label="Gain or loss" count={Math.abs(t?.gain ?? 0)} format={(n) => signed(t?.up === false ? -n : n, inrShort)} value="" tone={t && t.gain < 0 ? 'loss' : 'gain'} loading={!t} sub={t && t.invested ? `${signed(t.pct, (n) => `${n.toFixed(1)}%`)} on ${inrShort(t.invested)} in` : undefined} onPress={() => router.push('/portfolio')} />
        <StatTile label="Open rounds" count={data?.rounds.length ?? 0} format={(n) => String(Math.round(n))} value="" loading={!data} onPress={() => router.push('/dealflow')} />
      </View>

      {hits.length ? (
        <Card style={{ gap: 6, borderColor: c.caution }}>
          <Text style={{ color: c.caution, fontWeight: '800' }}>Price alerts hit (simulated prices)</Text>
          {hits.map((h, i) => <Text key={i} style={{ color: c.ink, fontSize: 13.5 }}>{h.text}</Text>)}
        </Card>
      ) : null}

      <InvestorAttention />

      <Panel id="intel-alloc" title="How your money is spread" caption={alloc.length ? `${alloc.length} categor${alloc.length === 1 ? 'y' : 'ies'}` : undefined} action="Capital" onAction={() => router.push('/portfolio')}>
        {!data ? <Shimmer width="100%" height={120} radius={12} /> : alloc.length === 0 ? <Text style={{ color: c.muted }}>Nothing recorded yet. Add an investment in CAPITAL to see it here.</Text> : <Donut items={alloc} fmt={inrShort} />}
      </Panel>

      <Panel id="intel-watch" title="Watchlist" caption="Simulated prices" action="Open" onAction={() => router.push('/watchlist')}>
        {!data ? <Shimmer width="100%" height={80} radius={12} /> : data.wl.length === 0 ? <Empty title="Nothing watched" body="Add assets to follow them and set price alerts." action={<Button title="Open watchlist" size="sm" onPress={() => router.push('/watchlist')} />} /> : (
          <View>{data.wl.slice(0, 6).map((w, i) => {
            const known = ASSETS.some((a) => a.symbol === w.symbol);
            const q = known ? quote(w.symbol, now) : null;
            return <ListRow key={w.id} first={i === 0} title={w.symbol} subtitle={ASSETS.find((a) => a.symbol === w.symbol)?.name ?? ''} value={q ? q.price.toLocaleString('en-IN') : '–'}
              right={q ? <Badge label={`${q.pct >= 0 ? '+' : ''}${q.pct.toFixed(2)}%`} tone={q.pct >= 0 ? 'gain' : 'loss'} /> : undefined} onPress={() => router.push(`/analysis?s=${w.symbol}`)} />;
          })}</View>)}
      </Panel>

      <Panel id="intel-research" title="Recent research" action="Open" onAction={() => router.push('/research')}>
        {ready === false ? <Text style={{ color: c.muted }}>The Research Centre turns on after the latest database update is run.</Text> : !data ? <Shimmer width="100%" height={80} radius={12} /> : data.notes.length === 0 ? <Empty title="No notes yet" body="Keep your theses, reports and a trading journal in one place." action={<Button title="New note" size="sm" onPress={() => router.push('/research?new=1')} />} /> : (
          <View>{data.notes.map((n, i) => <ListRow key={n.id} first={i === 0} title={n.pinned ? `📌 ${n.title}` : n.title} subtitle={`${kindLabel(n.kind)} · ${ago(n.updated_at)}`} onPress={() => router.push('/research')} />)}</View>)}
      </Panel>

      <Panel id="intel-rounds" title="Rounds closing soon" action="All rounds" onAction={() => router.push('/dealflow')}>
        {!data ? <Shimmer width="100%" height={80} radius={12} /> : closing.length === 0 ? <Text style={{ color: c.muted }}>No open rounds right now.</Text> : (
          <View>{closing.map((r, i) => { const left = daysLeft(r.closes_on); return (
            <ListRow key={r.id} first={i === 0} title={r.company?.name ?? r.title} subtitle={`${share(r)}% of ${inrShort(r.target_rupees)} · ${left === 0 ? 'closes today' : `${left} day${left === 1 ? '' : 's'} left`}`} onPress={() => router.push(`/company-intel/${r.company_id}`)} />); })}</View>)}
      </Panel>

      <Panel id="intel-news" title="News and calendar" caption="Sample only" startFolded>
        <Text style={{ color: c.caution, fontSize: 12.5, marginBottom: 6 }}>These are sample lines to show the layout. Real headlines and an economic calendar need a verified data provider, which DEDRO does not have yet.</Text>
        {NEWS.map((n, i) => <ListRow key={i} first={i === 0} title={n.t} subtitle={`${n.s} · ${n.sector}`} />)}
        {CALENDAR.map((e, i) => <ListRow key={`c${i}`} title={e.t} subtitle={e.day} />)}
      </Panel>

      <SectionHeader title="Tools" />
      <HubGrid groups={TOOLS} />
    </Screen>
  );
}
