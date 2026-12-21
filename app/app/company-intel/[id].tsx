import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Text, View } from 'react-native';
import { Header } from '../../src/components/Header';
import { Avatar, Progress, day } from '../../src/components/kit';
import { LineChart } from '../../src/components/LineChart';
import { Badge, Button, Card, Empty, ErrorText, ListRow, Notice, Screen, SectionHeader, Segmented, Shimmer, StatTile } from '../../src/components/ui';
import { change, summary } from '../../src/lib/analysis';
import { useAuth } from '../../src/lib/auth';
import { loadCampaigns } from '../../src/lib/campaigns';
import { enrich, lastFour, quarterLabel, type Quarter } from '../../src/lib/fundamentals';
import { inrShort } from '../../src/lib/format';
import { isMissing } from '../../src/lib/missing';
import { addToPipeline } from '../../src/lib/pipeline';
import { useWorkspaceReady } from '../../src/lib/ready';
import { errorText, supabase } from '../../src/lib/supabase';
import { useLoad } from '../../src/lib/useLoad';
import { c, num, sp } from '../../src/theme';

type Tab = 'overview' | 'financials' | 'price' | 'funding' | 'notes';
type Co = { id: string; name: string; tagline: string; description: string; industry: string; city: string; website: string; logo_path: string | null; stage: string; team_size: number | null; status: string; verified: boolean; owner_id: string };
/** Reads a list, treating "this table is not there yet" as empty so an older database still opens the page. */
const soft = <T,>(res: { data: T[] | null; error: unknown }): T[] => { if (res.error && !isMissing(res.error)) throw res.error; return res.data ?? []; };
const cr = (n: number | null) => (n === null ? '–' : `₹${n.toLocaleString('en-IN', { maximumFractionDigits: 1 })} cr`);

/** Company intelligence for an investor: facts, results, price history, funding rounds and your own notes, in one place. All figures are as entered by the company or demo data, and labelled. */
export default function CompanyIntel() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { uid } = useAuth();
  const ready = useWorkspaceReady();
  const [tab, setTab] = useState<Tab>('overview');
  const [err, setErr] = useState<string | null>(null);
  const [msg, setMsg] = useState<string | null>(null);

  const d = useLoad(async () => {
    const co = await supabase.from('companies').select('*').eq('id', id).maybeSingle();
    if (co.error) throw co.error;
    const c0 = co.data as Co | null;
    if (!c0) throw { message: 'not_found' };
    const [owner, rivals, ups, qr, px, camps, notes] = await Promise.all([
      supabase.from('profiles').select('id,full_name,headline').eq('id', c0.owner_id).maybeSingle(),
      supabase.from('companies').select('id,name,industry,stage,verified').eq('industry', c0.industry).eq('status', 'approved').neq('id', id).limit(6),
      supabase.from('company_updates').select('id,title,body,created_at').eq('company_id', id).order('created_at', { ascending: false }).limit(5),
      supabase.from('quarterly_results').select('quarter_end,revenue_cr,net_profit_cr,eps,is_demo').eq('company_id', id).order('quarter_end', { ascending: false }).limit(12),
      supabase.from('stock_prices').select('day,close,is_demo').eq('company_id', id).order('day', { ascending: false }).limit(400),
      loadCampaigns({ company: id }),
      supabase.from('research_notes').select('id,title,kind,updated_at').eq('company_id', id).eq('user_id', uid).order('updated_at', { ascending: false }).limit(10),
    ]);
    const quarters = soft(qr).map((x) => ({ ...(x as Quarter & { is_demo: boolean }), revenue_cr: x.revenue_cr === null ? null : Number(x.revenue_cr), net_profit_cr: x.net_profit_cr === null ? null : Number(x.net_profit_cr), eps: x.eps === null ? null : Number(x.eps) }));
    const prices = soft(px).reverse().map((x) => ({ day: x.day as string, close: Number(x.close), demo: !!x.is_demo }));
    return {
      co: c0, owner: owner.data as { id: string; full_name: string; headline: string } | null, rivals: soft(rivals) as { id: string; name: string; industry: string; stage: string; verified: boolean }[],
      ups: soft(ups) as { id: string; title: string; body: string; created_at: string }[], quarters, prices, camps, notes: soft(notes) as { id: string; title: string; kind: string; updated_at: string }[],
    };
  }, [id, uid]);

  async function pipeline() {
    if (!d.data) return;
    setErr(null); setMsg(null);
    const camp = d.data.camps.find((x) => x.status === 'open') ?? d.data.camps[0];
    const res = await addToPipeline({ name: d.data.co.name, sector: d.data.co.industry, companyId: d.data.co.id, campaignId: camp?.id ?? null, ticket: camp?.min_ticket, ready: ready === true });
    if (res.error) return setErr(errorText(res.error));
    setMsg(res.duplicate ? 'This company is already in your pipeline.' : 'Added to your pipeline as Discovered.');
  }

  if (!d.data) return <Screen header={<Header variant="inner" />} withNav={false}>{d.err ? <ErrorText text={d.err} /> : <Shimmer width="100%" height={240} radius={12} />}</Screen>;
  const { co } = d.data;
  const closes = d.data.prices.map((p) => p.close);
  const q = enrich(d.data.quarters);
  const ttm = lastFour(d.data.quarters);
  const demoPx = d.data.prices.some((p) => p.demo), demoQ = (d.data.quarters as unknown as { is_demo?: boolean }[]).some((x) => x.is_demo);
  const stat = summary(closes);
  const ch1m = change(closes, 21), ch1y = change(closes, 250);
  const owns = co.owner_id === uid;

  return (
    <Screen header={<Header variant="inner" />} withNav={false}>
      <Card style={{ gap: sp.md }}>
        <View style={{ flexDirection: 'row', gap: sp.md, alignItems: 'center' }}>
          <Avatar name={co.name} path={co.logo_path} size={60} />
          <View style={{ flex: 1, gap: 4 }}>
            <View style={{ flexDirection: 'row', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
              <Text accessibilityRole="header" style={{ color: c.ink, fontSize: 22, fontWeight: '800' }}>{co.name}</Text>
              {co.verified ? <Badge label="Verified" tone="blue" /> : <Badge label="Not verified" tone="caution" />}
            </View>
            <Text style={{ color: c.muted }}>{co.tagline}</Text>
            <Text style={{ color: c.faint, fontSize: 12.5 }}>{[co.industry, co.city, co.stage].filter(Boolean).join(' · ')}</Text>
          </View>
        </View>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: sp.sm }}>
          {!owns ? <Button title="Add to pipeline" size="sm" onPress={pipeline} style={{ flexGrow: 1 }} /> : null}
          {ready ? <Button title="New note" size="sm" kind="secondary" style={{ flexGrow: 1 }} onPress={() => router.push(`/research?new=1&company=${co.id}&name=${encodeURIComponent(co.name)}`)} /> : null}
          {closes.length > 1 ? <Button title="Technical analysis" size="sm" kind="secondary" style={{ flexGrow: 1 }} onPress={() => router.push(`/analysis?c=${co.id}`)} /> : null}
          <Button title="Company page" size="sm" kind="secondary" style={{ flexGrow: 1 }} onPress={() => router.push(`/company/${co.id}`)} />
        </View>
        <ErrorText text={err} />
        {msg ? <Text style={{ color: c.gain }}>{msg}</Text> : null}
      </Card>
      <Notice text="Company details are written by the company. DEDRO checks that a company exists, not how it performs. Results and prices marked Demo are made-up sample data." />
      <Segmented value={tab} onChange={setTab} options={[['overview', 'Overview'], ['financials', 'Results'], ['price', 'Price'], ['funding', `Funding ${d.data.camps.length}`], ['notes', 'My notes']]} />

      {tab === 'overview' ? (
        <>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: sp.sm }}>
            <StatTile label="Stage" value={co.stage} style={{ minWidth: 0 }} />
            <StatTile label="Team" value={co.team_size ? String(co.team_size) : '–'} style={{ minWidth: 0 }} />
            <StatTile label="Rounds" value={String(d.data.camps.length)} style={{ minWidth: 0 }} />
          </View>
          <Card style={{ gap: sp.sm }}>
            <SectionHeader title="About" />
            <Text style={{ color: c.muted, lineHeight: 21 }}>{co.description || 'No description yet.'}</Text>
          </Card>
          {d.data.owner ? (
            <Card style={{ gap: 0 }}>
              <SectionHeader title="Leadership" caption="The account that runs this company page" />
              <ListRow first lead={d.data.owner.full_name} title={d.data.owner.full_name} subtitle={d.data.owner.headline || 'Founder'} onPress={() => router.push(`/person/${d.data!.owner!.id}`)} />
            </Card>
          ) : null}
          <Card style={{ gap: 0 }}>
            <SectionHeader title="Latest updates" caption="Posted by the company" />
            {d.data.ups.length === 0 ? <Text style={{ color: c.faint, paddingVertical: sp.md }}>No updates posted.</Text> : d.data.ups.map((u, i) => <ListRow key={u.id} first={i === 0} title={u.title} subtitle={`${day(u.created_at)}${u.body ? ' · ' + u.body.slice(0, 90) : ''}`} />)}
          </Card>
          <Card style={{ gap: 0 }}>
            <SectionHeader title="Similar companies" caption={`More in ${co.industry}`} />
            {d.data.rivals.length === 0 ? <Text style={{ color: c.faint, paddingVertical: sp.md }}>None found.</Text> : d.data.rivals.map((r, i) => (
              <ListRow key={r.id} first={i === 0} lead={r.name} title={r.name} subtitle={r.stage} right={r.verified ? <Badge label="Verified" tone="blue" /> : undefined} onPress={() => router.push(`/company-intel/${r.id}`)} />
            ))}
          </Card>
        </>
      ) : null}

      {tab === 'financials' ? (q.length === 0 ? <Empty title="No results published" body="This company has not shared quarterly results." /> : (
        <>
          {demoQ ? <Notice tone="caution" text="Demo figures: made up for testing, not real company results." /> : null}
          {ttm ? (
            <View style={{ flexDirection: 'row', gap: sp.sm }}>
              <StatTile label="Revenue, last 4 quarters" value={cr(ttm.revenue)} style={{ minWidth: 0 }} />
              <StatTile label="Profit, last 4 quarters" value={cr(ttm.profit)} tone={ttm.profit >= 0 ? 'gain' : 'loss'} style={{ minWidth: 0 }} />
            </View>
          ) : null}
          <Card style={{ gap: 0 }}>
            <View style={{ flexDirection: 'row', paddingBottom: sp.sm }}>
              {['Quarter', 'Revenue', 'Profit', 'Margin', 'Growth'].map((h, i) => <Text key={h} style={{ flex: i === 0 ? 1.2 : 1, color: c.faint, fontSize: 11.5, fontWeight: '800', textAlign: i === 0 ? 'left' : 'right' }}>{h}</Text>)}
            </View>
            {q.map((x) => (
              <View key={x.quarter_end} style={{ flexDirection: 'row', paddingVertical: 8 }}>
                <Text style={{ flex: 1.2, color: c.ink, fontSize: 13 }}>{quarterLabel(x.quarter_end)}</Text>
                <Text style={[{ flex: 1, color: c.ink, fontSize: 13, textAlign: 'right' }, num]}>{x.revenue_cr === null ? '–' : x.revenue_cr.toLocaleString('en-IN')}</Text>
                <Text style={[{ flex: 1, color: (x.net_profit_cr ?? 0) < 0 ? c.loss : c.ink, fontSize: 13, textAlign: 'right' }, num]}>{x.net_profit_cr === null ? '–' : x.net_profit_cr.toLocaleString('en-IN')}</Text>
                <Text style={[{ flex: 1, color: c.muted, fontSize: 13, textAlign: 'right' }, num]}>{x.margin === null ? '–' : `${x.margin}%`}</Text>
                <Text style={[{ flex: 1, color: x.yoy === null ? c.faint : x.yoy >= 0 ? c.gain : c.loss, fontSize: 13, textAlign: 'right' }, num]}>{x.yoy === null ? '–' : `${x.yoy > 0 ? '+' : ''}${x.yoy}%`}</Text>
              </View>
            ))}
            <Text style={{ color: c.faint, fontSize: 11.5, marginTop: sp.sm }}>Amounts in crore rupees. Margin is profit as a share of revenue. Growth compares with the same quarter a year earlier.</Text>
          </Card>
        </>
      )) : null}

      {tab === 'price' ? (closes.length < 2 ? <Empty title="No price history" body="This company is not listed in the demo market, so there is no price to show." /> : (
        <>
          <Notice tone="caution" text={demoPx ? 'Demo prices: made up for testing, not a real market.' : 'Historical prices as recorded. Not live.'} />
          <Card style={{ gap: sp.sm }}>
            <Text style={{ color: c.faint, fontSize: 12.5 }}>Last close</Text>
            <Text style={[{ color: c.ink, fontSize: 28, fontWeight: '800' }, num]}>{closes[closes.length - 1].toLocaleString('en-IN', { maximumFractionDigits: 2 })}</Text>
            <LineChart points={d.data.prices.slice(-250).map((p) => ({ month: p.day, value: p.close }))} height={200} />
            <View style={{ flexDirection: 'row', gap: sp.md, flexWrap: 'wrap' }}>
              {([['1 month', ch1m], ['1 year', ch1y]] as [string, number | null][]).map(([l, v]) => (
                <Text key={l} style={{ color: v === null ? c.faint : v >= 0 ? c.gain : c.loss, fontWeight: '700' }}>{l}: {v === null ? 'not enough history' : `${v > 0 ? '+' : ''}${v}%`}</Text>
              ))}
              {stat ? <Text style={{ color: c.muted }}>Range {stat.low.toLocaleString('en-IN')} to {stat.high.toLocaleString('en-IN')}</Text> : null}
            </View>
          </Card>
          <Button title="Open technical analysis" onPress={() => router.push(`/analysis?c=${co.id}`)} />
        </>
      )) : null}

      {tab === 'funding' ? (d.data.camps.length === 0 ? <Empty title="Not raising" body="This company has no funding rounds." /> : d.data.camps.map((x) => (
        <Card key={x.id} style={{ gap: sp.sm }}>
          <SectionHeader title={x.title} caption={`${x.status} · closes ${day(x.closes_on)}`} action="Open" onAction={() => router.push(`/campaign/${x.id}`)} />
          <Progress value={x.target_rupees ? x.raised / x.target_rupees : 0} label={`${inrShort(x.raised)} interest from ${x.investors} ${x.investors === 1 ? 'investor' : 'investors'}`} right={`of ${inrShort(x.target_rupees)}`} />
          <Text style={{ color: c.faint, fontSize: 12.5 }}>Smallest ticket {inrShort(x.min_ticket)}</Text>
        </Card>
      ))) : null}

      {tab === 'notes' ? (!ready ? <Notice tone="caution" text="Notes need the latest database update (step 10)." /> : (
        <>
          <Button title="New note about this company" onPress={() => router.push(`/research?new=1&company=${co.id}&name=${encodeURIComponent(co.name)}`)} />
          {d.data.notes.length === 0 ? <Empty title="No notes yet" body="Write your thesis, the risks you see, and what you still need to check." /> : (
            <Card style={{ gap: 0 }}>{d.data.notes.map((n, i) => <ListRow key={n.id} first={i === 0} title={n.title} subtitle={`${n.kind} · ${day(n.updated_at)}`} onPress={() => router.push('/research')} />)}</Card>
          )}
        </>
      )) : null}
    </Screen>
  );
}
