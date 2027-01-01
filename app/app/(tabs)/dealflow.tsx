import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { Text, View } from 'react-native';
import { Header } from '../../src/components/Header';
import { EcosystemStart } from '../../src/components/EcosystemStart';
import { HubGrid, type HubGroup } from '../../src/components/Hub';
import { Progress } from '../../src/components/kit';
import { Badge, Button, Card, Chip, Empty, ErrorText, Field, Notice, PageTitle, Panel, Screen, SectionHeader, Segmented, Shimmer, StatTile } from '../../src/components/ui';
import { useAuth } from '../../src/lib/auth';
import { loadCampaigns } from '../../src/lib/campaigns';
import { pipelineSummary } from '../../src/lib/dealstages';
import { active, daysLeft, facets, filterRounds, NO_FILTER, rupees, share, sortRounds, type Filter, type Round, type SortKey } from '../../src/lib/discovery';
import { inrShort } from '../../src/lib/format';
import { addToPipeline } from '../../src/lib/pipeline';
import { useWorkspaceReady } from '../../src/lib/ready';
import { errorText, supabase } from '../../src/lib/supabase';
import { rows, useLoad } from '../../src/lib/useLoad';
import { c, sp } from '../../src/theme';

const TOOLS: HubGroup[] = [
  { title: 'Work a deal', tiles: [
    { label: 'Pipeline', desc: 'Stages, checks, notes, decision', href: '/deals', icon: 'target' },
    { label: 'Deal calculators', desc: 'DCF, dilution, returns, comps, memo', href: '/deal-tools', icon: 'scale' },
    { label: 'Fundraising', desc: 'All open rounds', href: '/capital', icon: 'coins' },
    { label: 'Research Centre', desc: 'Notes and theses', href: '/research', icon: 'doc' },
  ] },
  { title: 'Diligence and people', tiles: [
    { label: 'Document analysis', desc: 'Paste text, get key points', href: '/ai?ws=documents', icon: 'doc' },
    { label: 'Company updates', desc: 'From companies you follow', href: '/updates', icon: 'mail' },
    { label: 'Messages', desc: 'Chats with founders', href: '/messages', icon: 'chat' },
    { label: 'Investors', desc: 'Co-investors', href: '/investors', icon: 'users' },
  ] },
];
const SORTS: [SortKey, string][] = [['closing', 'Closing soon'], ['progress', 'Most funded'], ['target', 'Biggest target']];
const label = (s: string) => s.replace(/-/g, ' ').replace(/^./, (x) => x.toUpperCase());

/** DEALS (investor): find rounds that are open, filter them, look into the company, and add the ones you like to your private pipeline. */
export default function DealFlow() {
  const { uid } = useAuth();
  const ready = useWorkspaceReady();
  const [f, setF] = useState<Filter>(NO_FILTER);
  const [budget, setBudget] = useState('');
  const [sort, setSort] = useState<SortKey>('closing');
  const [err, setErr] = useState<string | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);

  const d = useLoad(async () => {
    if (ready === null) return null;
    const [rounds, dl] = await Promise.all([
      loadCampaigns({ status: 'open' }),
      supabase.from('deals').select(ready ? 'id,name,stage,ticket_rupees,company_id' : 'id,name,stage,ticket_rupees').eq('user_id', uid).limit(300),
    ]);
    const deals = (rows(dl) as unknown as { id: string; name: string; stage: string; ticket_rupees: number; company_id?: string | null }[]).map((x) => ({ ...x, ticket_rupees: Number(x.ticket_rupees) }));
    return { rounds: rounds as Round[], deals };
  }, [uid, ready]);

  const all = d.data?.rounds ?? [];
  const fx = useMemo(() => facets(all), [all]);
  const bn = rupees(budget);
  const filter: Filter = { ...f, budget: bn !== null && !Number.isNaN(bn) ? bn : null };
  const shown = useMemo(() => sortRounds(filterRounds(all, filter), sort), [all, filter, sort]);
  const sum = pipelineSummary(d.data?.deals ?? []);
  const inPipe = (r: Round) => (d.data?.deals ?? []).some((x) => (x.company_id ? x.company_id === r.company_id : x.name === r.company?.name));
  const set = (k: keyof Filter, v: string) => setF((p) => ({ ...p, [k]: p[k] === v ? '' : v }));

  async function add(r: Round) {
    setErr(null); setMsg(null); setBusy(r.id);
    const res = await addToPipeline({ name: r.company?.name ?? r.title, sector: r.company?.industry ?? '', ticket: r.min_ticket, companyId: r.company_id, campaignId: r.id, ready: ready === true });
    setBusy(null);
    if (res.error) return setErr(errorText(res.error));
    setMsg(res.duplicate ? `${r.company?.name ?? 'This company'} is already in your pipeline.` : `${r.company?.name ?? 'Company'} added to your pipeline as Discovered.`);
    d.reload();
  }

  return (
    <Screen header={<Header />}>
      <EcosystemStart role="investor" />
      <PageTitle title="DEALS" icon="handshake" subtitle="Find companies raising, look into them, and keep your own pipeline." />
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: sp.md }}>
        <StatTile label="Active deals" count={sum.live} format={(n) => String(Math.round(n))} value="" loading={!d.data} onPress={() => router.push('/deals')} />
        <StatTile label="Ticket in play" count={sum.inPlay} format={inrShort} value="" loading={!d.data} onPress={() => router.push('/deals')} />
        <StatTile label="Closed" count={sum.closed} format={(n) => String(Math.round(n))} value="" tone="gain" loading={!d.data} sub={sum.closeRate === null ? 'No decisions yet' : `${sum.closeRate}% of decided deals`} onPress={() => router.push('/deals')} />
      </View>
      <ErrorText text={err ?? d.err} />
      {msg ? <Text style={{ color: c.gain }}>{msg}</Text> : null}

      <Panel id="deal-filters" title="Find rounds" caption={active(filter) ? `${active(filter)} filter${active(filter) === 1 ? '' : 's'} on` : 'Filter the rounds open right now'}>
        <View style={{ gap: sp.md }}>
          <Field label="Search" value={f.text} onChangeText={(x) => setF({ ...f, text: x })} placeholder="Company, round or industry" maxLength={60} />
          {fx.industries.length ? <View style={{ gap: 6 }}><Text style={{ color: c.faint, fontSize: 12, fontWeight: '800', letterSpacing: 1 }}>INDUSTRY</Text><View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: sp.sm }}>{fx.industries.map((x) => <Chip key={x} label={x} active={f.industry === x} onPress={() => set('industry', x)} />)}</View></View> : null}
          {fx.stages.length ? <View style={{ gap: 6 }}><Text style={{ color: c.faint, fontSize: 12, fontWeight: '800', letterSpacing: 1 }}>STAGE</Text><View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: sp.sm }}>{fx.stages.map((x) => <Chip key={x} label={label(x)} active={f.stage === x} onPress={() => set('stage', x)} />)}</View></View> : null}
          {fx.cities.length ? <View style={{ gap: 6 }}><Text style={{ color: c.faint, fontSize: 12, fontWeight: '800', letterSpacing: 1 }}>LOCATION</Text><View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: sp.sm }}>{fx.cities.map((x) => <Chip key={x} label={x} active={f.city === x} onPress={() => set('city', x)} />)}</View></View> : null}
          <Field label="My budget per deal (₹)" hint="Hides rounds whose smallest ticket is above this." value={budget} onChangeText={setBudget} keyboardType="decimal-pad" />
          {bn !== null && Number.isNaN(bn) ? <Text style={{ color: c.loss, fontSize: 12.5 }}>Enter the budget as a number, zero or more.</Text> : null}
          <View style={{ flexDirection: 'row', gap: sp.sm, flexWrap: 'wrap' }}>
            <Chip label="Verified companies only" active={f.verifiedOnly} onPress={() => setF({ ...f, verifiedOnly: !f.verifiedOnly })} />
            {active(filter) ? <Button title="Clear filters" size="sm" kind="secondary" onPress={() => { setF(NO_FILTER); setBudget(''); }} /> : null}
          </View>
        </View>
      </Panel>

      <View style={{ gap: sp.sm }}>
        <SectionHeader title="Open rounds" caption={d.data ? `${shown.length} of ${all.length}` : undefined} />
        <Segmented value={sort} onChange={setSort} options={SORTS} />
      </View>
      {!d.data ? <Shimmer width="100%" height={140} radius={12} /> : all.length === 0 ? <Empty title="No rounds are open" body="When companies open a fundraising round, it appears here." /> : shown.length === 0 ? <Empty title="No round matches" body="Loosen a filter or clear them all." /> : shown.map((r) => {
        const left = daysLeft(r.closes_on);
        return (
          <Card key={r.id} style={{ gap: sp.sm }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: sp.sm, flexWrap: 'wrap' }}>
              <Text style={{ color: c.ink, fontWeight: '800', fontSize: 16, flexShrink: 1 }}>{r.company?.name ?? r.title}</Text>
              {r.company?.verified ? <Badge label="Verified" tone="blue" /> : null}
              {inPipe(r) ? <Badge label="In your pipeline" tone="gain" /> : null}
            </View>
            <Text style={{ color: c.faint, fontSize: 12.5 }}>{[r.title, r.company?.industry, r.company ? label(r.company.stage) : '', r.company?.city].filter(Boolean).join(' · ')}</Text>
            <Progress value={share(r) / 100} label={`${inrShort(r.raised)} interest · ${r.investors} ${r.investors === 1 ? 'investor' : 'investors'}`} right={`of ${inrShort(r.target_rupees)}`} />
            <Text style={{ color: c.muted, fontSize: 12.5 }}>Smallest ticket {inrShort(r.min_ticket)} · {left < 0 ? 'closed' : left === 0 ? 'closes today' : `${left} day${left === 1 ? '' : 's'} left`}</Text>
            <View style={{ flexDirection: 'row', gap: sp.sm, flexWrap: 'wrap' }}>
              <Button title="Company intel" size="sm" kind="secondary" style={{ flexGrow: 1 }} onPress={() => router.push(`/company-intel/${r.company_id}`)} />
              <Button title="View round" size="sm" kind="secondary" style={{ flexGrow: 1 }} onPress={() => router.push(`/campaign/${r.id}`)} />
              <Button title={inPipe(r) ? 'In pipeline' : 'Add to pipeline'} size="sm" disabled={inPipe(r)} busy={busy === r.id} style={{ flexGrow: 1 }} onPress={() => add(r)} />
            </View>
          </Card>
        );
      })}
      <Notice text="DEDRO checks that companies exist, not that their plans will work. Interest in a round is shown to the founder only as totals. Nothing here is investment advice." />
      <HubGrid groups={TOOLS} />
    </Screen>
  );
}
