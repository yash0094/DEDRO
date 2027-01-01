import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { csv, currentValue, inr, maxDrawdown, series, split, totals, volatility, type Investment } from '../lib/calc';
import { daysOf, gainBetween, performance, PERIODS, type Period } from '../lib/vault';
import { isDate, realisedSplit } from '../lib/investorExtras';
import { download } from '../lib/download';
import { inrShort } from '../lib/format';
import { rupees } from '../lib/discovery';
import { byMonth, concentration, drift, FLOW_LABEL, incomeLast12, riskAlerts, stress, summary, type Flow, type FlowKind } from '../lib/invest';
import { NEEDS_UPDATE } from '../lib/missing';
import { useUpdate20, useWorkspaceReady } from '../lib/ready';
import { errorText, supabase } from '../lib/supabase';
import { rows, useLoad } from '../lib/useLoad';
import { useAuth } from '../lib/auth';
import { c, num, sp } from '../theme';
import { Donut } from './Donut';
import { Glyph } from './icons';
import { InvestmentForm } from './InvestmentForm';
import { Pills, Progress, Sheet } from './kit';
import { LineChart } from './LineChart';
import { Wallet } from './Wallet';
import { Badge, Button, Card, Chip, Empty, ErrorText, Field, ListRow, Notice, SectionHeader, Segmented, Shimmer, StatTile } from './ui';

type Inv = Investment & { portfolio_id?: string | null };
type Port = { id: string; name: string; kind: string; note: string; targets: Record<string, number> };
type FlowRow = Flow & { id: string; cost_rupees?: number | null };
type View_ = 'overview' | 'holdings' | 'portfolios' | 'risk' | 'cash' | 'reports' | 'wallet';
const VIEWS: [View_, string][] = [['overview', 'Overview'], ['holdings', 'Holdings'], ['portfolios', 'Portfolios'], ['risk', 'Risk'], ['cash', 'Cash flow'], ['reports', 'Reports'], ['wallet', 'Wallet']];
const CATS = ['Private company', 'Equity', 'Mutual fund', 'Bonds', 'Commodity', 'Other'] as const;
const KINDS: [string, string][] = [['personal', 'Personal'], ['family', 'Family'], ['institutional', 'Institutional'], ['other', 'Other']];
const FLOW_KINDS = Object.keys(FLOW_LABEL) as FlowKind[];
const today = () => new Date().toISOString().slice(0, 10);
const sgn = (n: number, f: (x: number) => string) => `${n > 0 ? '+' : n < 0 ? '−' : ''}${f(Math.abs(n))}`;
const tone = (n: number) => (n > 0 ? 'gain' : n < 0 ? 'loss' : undefined);
const Label = ({ t }: { t: string }) => <Text style={{ color: c.faint, fontSize: 12, fontWeight: '700', letterSpacing: 0.8 }}>{t.toUpperCase()}</Text>;

/** CAPITAL for investors: portfolios, returns, risk, income and reports. All figures come from the records you enter. DEDRO moves no money and gives no advice. */
export function InvestorCapital() {
  const { uid } = useAuth();
  const ready = useWorkspaceReady();
  const ready20 = useUpdate20();
  const params = useLocalSearchParams<{ view?: string }>();
  const first = (VIEWS.some(([k]) => k === params.view) ? params.view : 'overview') as View_;
  const [view, setView] = useState<View_>(first);
  useEffect(() => setView(first), [first]);
  const pick = (v: View_) => { setView(v); router.setParams({ view: v === 'overview' ? '' : v }); };
  const [hide, setHide] = useState(false);
  const [form, setForm] = useState(false);
  const [scope, setScope] = useState<string>('all');

  const d = useLoad(async () => {
    if (ready === null) return null;
    const inv = await supabase.from('investments').select('*, valuations(valued_on,value)').eq('user_id', uid).order('invested_on', { ascending: false }).limit(500);
    const [fl, pf] = ready ? await Promise.all([
      supabase.from('investment_flows').select(ready20 ? 'id,investment_id,kind,amount,flow_on,note,cost_rupees' : 'id,investment_id,kind,amount,flow_on,note').eq('user_id', uid).order('flow_on', { ascending: false }).limit(1500),
      supabase.from('portfolios').select('id,name,kind,note,targets').eq('user_id', uid).order('created_at').limit(20),
    ]) : [null, null];
    return {
      inv: rows(inv).map((x) => ({ ...x, amount: Number(x.amount), valuations: (x.valuations ?? []).map((v: { valued_on: string; value: number }) => ({ ...v, value: Number(v.value) })) })) as unknown as Inv[],
      flows: (fl ? (rows(fl) as unknown as Record<string, unknown>[]) : []).map((x) => ({ ...x, amount: Number(x.amount), cost_rupees: x.cost_rupees == null ? null : Number(x.cost_rupees) })) as unknown as FlowRow[],
      ports: (pf ? rows(pf) : []) as unknown as Port[],
    };
  }, [uid, ready, ready20]);

  const all = d.data?.inv ?? [];
  const allFlows = d.data?.flows ?? [];
  const ports = d.data?.ports ?? [];
  const scopeOk = scope === 'all' || scope === 'none' || ports.some((p) => p.id === scope);
  const sc = scopeOk ? scope : 'all';
  const inv = useMemo(() => (sc === 'all' ? all : sc === 'none' ? all.filter((i) => !i.portfolio_id) : all.filter((i) => i.portfolio_id === sc)), [all, sc]);
  const ids = useMemo(() => new Set(inv.map((i) => i.id)), [inv]);
  const flows = useMemo(() => allFlows.filter((f) => ids.has(f.investment_id)), [allFlows, ids]);
  const s = useMemo(() => summary(inv, flows), [inv, flows]);
  const m = (n: number) => (hide ? '₹ ••••' : inrShort(n));
  const showScope = ready === true && ports.length > 0 && ['overview', 'risk', 'cash', 'reports'].includes(view);

  return (
    <>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: sp.md }}>
        <Text accessibilityRole="header" style={{ color: c.ink, fontSize: 28, lineHeight: 35, fontWeight: '700', letterSpacing: 0.2, flex: 1 }}>CAPITAL</Text>
        <Badge label="Your records" tone="caution" />
      </View>
      <Segmented value={view} onChange={pick} options={VIEWS} />
      {ready === false && view !== 'wallet' ? <Notice tone="caution" text={`${NEEDS_UPDATE} Until then portfolios and cash flows are switched off, and the rest works from your holdings.`} /> : null}
      <ErrorText text={d.err} />
      {showScope ? (
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: sp.sm }}>
          <Chip label="All" active={sc === 'all'} onPress={() => setScope('all')} />
          {ports.map((p) => <Chip key={p.id} label={p.name} active={sc === p.id} onPress={() => setScope(p.id)} />)}
          <Chip label="Not in a portfolio" active={sc === 'none'} onPress={() => setScope('none')} />
        </View>
      ) : null}

      {view === 'wallet' ? <Wallet /> : !d.data ? <Shimmer width="100%" height={260} radius={12} /> : (
        <>
          {view === 'overview' ? <Overview inv={inv} s={s} flows={flows} hide={hide} setHide={setHide} m={m} onAdd={() => setForm(true)} goHoldings={() => pick('holdings')} /> : null}
          {view === 'holdings' ? <Holdings inv={all} ports={ports} onAdd={() => setForm(true)} hide={hide} /> : null}
          {view === 'portfolios' ? <Portfolios ready={ready === true} all={all} flows={allFlows} ports={ports} reload={d.reload} /> : null}
          {view === 'risk' ? <Risk inv={inv} /> : null}
          {view === 'cash' ? <Cash ready={ready === true} ready20={ready20 === true} inv={all} flows={flows} reload={d.reload} income12={incomeLast12(flows)} /> : null}
          {view === 'reports' ? <Reports inv={inv} flows={flows} s={s} /> : null}
        </>
      )}
      <InvestmentForm open={form} onClose={() => setForm(false)} onSaved={d.reload} />
    </>
  );
}

function Overview({ inv, s, flows, hide, setHide, m, onAdd, goHoldings }: { inv: Inv[]; s: ReturnType<typeof summary>; flows: FlowRow[]; hide: boolean; setHide: (f: (h: boolean) => boolean) => void; m: (n: number) => string; onAdd: () => void; goHoldings: () => void }) {
  const [period, setPeriod] = useState<Period>('30D');
  const perf = useMemo(() => performance(inv, daysOf(period)), [inv, period]);
  const cat = split(inv, 'category');
  const places = inv.some((i) => i.region) ? split(inv.map((i) => ({ ...i, region: i.region || 'Not set' })), 'region') : [];
  const parts = realisedSplit(s.valueNow, s.moneyIn, flows);
  const [range, setRange] = useState({ open: false, from: '', to: today() });
  const custom = range.open && isDate(range.from) && isDate(range.to) && range.from <= range.to ? gainBetween(inv, range.from, range.to) : null;
  const alerts = riskAlerts(inv);
  if (!inv.length) return <Empty title="No investments yet" body="Record money you invested in companies, funds or shares to see your value, returns and risk." action={<Button title="New investment" onPress={onAdd} />} />;
  return (
    <>
      <View style={{ flexDirection: 'row', justifyContent: 'flex-end' }}>
        <Pressable onPress={() => setHide((h) => !h)} hitSlop={10} accessibilityRole="button" accessibilityLabel={hide ? 'Show balances' : 'Hide balances'} style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
          <Glyph name="eye" size={20} color={hide ? c.faint : c.amethystBright} /><Text style={{ color: c.muted, fontSize: 12.5 }}>{hide ? 'Show' : 'Hide'}</Text>
        </Pressable>
      </View>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: sp.md }}>
        <StatTile label="VALUE NOW" value={m(s.valueNow)} sub={`${inv.length} holding${inv.length === 1 ? '' : 's'}`} onPress={goHoldings} />
        <StatTile label="MONEY IN" value={m(s.moneyIn)} sub="First amounts plus money added" />
        <StatTile label="TOTAL GAIN" value={hide ? '••••' : sgn(s.gain, inrShort)} sub={`${sgn(s.returnPct, (n) => n.toFixed(1) + '%')} on money in`} tone={tone(s.gain)} />
        <StatTile label="YEARLY RETURN (IRR)" value={hide ? '••••' : s.irr === null ? '–' : sgn(s.irr, (n) => n.toFixed(1) + '%')} sub={s.irr === null ? 'Needs 30 days of history' : 'Counts when money moved'} tone={s.irr === null ? undefined : tone(s.irr)} />
        <StatTile label="INCOME RECEIVED" value={m(s.income)} sub={`${m(incomeLast12(flows))} in the last 12 months`} />
        <StatTile label="SALE PROCEEDS" value={m(s.proceeds)} sub="Cash back from sales" />
      </View>
      {parts ? (
        <>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: sp.md }}>
            <StatTile label="REALISED GAIN" value={hide ? '••••' : sgn(parts.realised, inrShort)} sub="Sales less their cost, plus income" tone={tone(parts.realised)} />
            <StatTile label="UNREALISED GAIN" value={hide ? '••••' : sgn(parts.unrealised, inrShort)} sub="On what you still hold" tone={tone(parts.unrealised)} />
          </View>
          <Text style={{ color: c.faint, fontSize: 13, lineHeight: 19 }}>Total gain = value now + income + sale proceeds − money in = realised + unrealised.</Text>
        </>
      ) : <Text style={{ color: c.faint, fontSize: 11.5 }}>Total gain = value now + income + sale proceeds − money in. It is not split into realised and unrealised until every sale you record has what that part cost you.</Text>}

      {alerts.length ? (
        <Card style={{ gap: 6, borderColor: c.caution }}>
          <Text style={{ color: c.caution, fontWeight: '800' }}>Things to look at</Text>
          {alerts.map((a, i) => <Text key={i} style={{ color: c.ink, fontSize: 13.5 }}>{a}</Text>)}
        </Card>
      ) : null}

      <Card style={{ gap: sp.md }}>
        <SectionHeader title="Allocation" caption="Share of value by type" />
        <Donut items={cat} hide={hide} fmt={inrShort} />
      </Card>

      <Card style={{ gap: sp.md }}>
        <SectionHeader title="Performance" caption="Change in the value of your holdings" />
        <Segmented value={period} onChange={setPeriod} options={PERIODS.map((x) => [x[0], x[0]] as [Period, string])} />
        <Text style={[{ color: perf.gain === 0 ? c.muted : perf.gain > 0 ? c.gain : c.loss, fontSize: 20, fontWeight: '800' }, num]}>{hide ? '••••' : `${perf.gain >= 0 ? '+' : '−'}${inr(Math.abs(perf.gain))} (${perf.pct}%)`}</Text>
        {hide ? null : <LineChart points={perf.points} height={190} />}
        <Text style={{ color: c.faint, fontSize: 13, lineHeight: 19 }}>Moves in recorded values only. Income and sales are not in this chart.</Text>
        <Button title={range.open ? 'Close custom dates' : 'Custom dates'} size="sm" kind="secondary" onPress={() => setRange((x) => ({ ...x, open: !x.open }))} />
        {range.open ? (
          <View style={{ gap: sp.sm }}>
            <Field label="From" value={range.from} onChangeText={(from) => setRange({ ...range, from })} placeholder="YYYY-MM-DD" />
            <Field label="To" value={range.to} onChangeText={(to) => setRange({ ...range, to })} placeholder="YYYY-MM-DD" />
            {custom ? <Text style={[{ color: c.ink, fontWeight: '800' }, num]}>{hide ? '••••' : `${sgn(custom.gain, inr)} (${sgn(custom.pct, (n) => `${n.toFixed(1)}%`)}) from ${range.from} to ${range.to}`}</Text> : <Text style={{ color: c.faint, fontSize: 12 }}>Enter both dates, earliest first.</Text>}
          </View>
        ) : null}
      </Card>

      {places.length ? (
        <Card style={{ gap: sp.md }}><SectionHeader title="By place" caption="Share of value" />{places.map((x) => <Progress key={x.name} label={x.name} right={`${x.pct}%`} value={x.pct / 100} />)}</Card>
      ) : null}

      {(['sector', 'stage'] as const).map((k) => { const g = split(inv.filter((i) => i[k]), k); return g.length ? (
        <Card key={k} style={{ gap: sp.md }}><SectionHeader title={k === 'sector' ? 'By sector' : 'By stage'} />{g.map((x) => <Progress key={x.name} label={x.name} right={`${x.pct}%`} value={x.pct / 100} />)}</Card>) : null; })}
      <Notice text="Everything here comes from the records you entered. Nothing is live, and nothing is investment advice." />
    </>
  );
}

function Holdings({ inv, ports, onAdd, hide }: { inv: Inv[]; ports: Port[]; onAdd: () => void; hide: boolean }) {
  const name = (id?: string | null) => ports.find((p) => p.id === id)?.name;
  return (
    <>
      <Button title="New investment" onPress={onAdd} />
      {inv.length === 0 ? <Empty title="No investments yet" body="Record money you invested directly with a company, or in funds and shares." /> : (
        <Card style={{ gap: 0 }}>
          <SectionHeader title="Positions" caption={`${inv.length} recorded`} />
          <View style={{ height: sp.sm }} />
          {inv.map((x, i) => { const t = totals([x]); const pn = name(x.portfolio_id); return (
            <ListRow key={x.id} first={i === 0} lead={x.name} title={x.name} subtitle={`${x.category}${x.sector ? ' · ' + x.sector : ''}${pn ? ' · ' + pn : ''} · ${sgn(t.gain, inrShort)} (${t.pct}%)`}
              onPress={() => router.push(`/investment/${x.id}`)} right={<View style={{ alignItems: 'flex-end', gap: 4 }}><Text style={[{ color: c.ink, fontWeight: '700' }, num]}>{hide ? '••••' : inrShort(t.current)}</Text><Badge label={`${x.risk} risk`} tone={x.risk === 'high' ? 'loss' : x.risk === 'low' ? 'gain' : 'caution'} /></View>} />); })}
        </Card>)}
    </>
  );
}

function Portfolios({ ready, all, flows, ports, reload }: { ready: boolean; all: Inv[]; flows: FlowRow[]; ports: Port[]; reload: () => void }) {
  const [sel, setSel] = useState<Port | null>(null);
  const [open, setOpen] = useState(false);
  const [f, setF] = useState({ name: '', kind: 'personal', note: '' });
  const [tg, setTg] = useState<Record<string, string>>({});
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  if (!ready) return <Empty title="Portfolios are not switched on yet" body={NEEDS_UPDATE} />;

  const edit = (p: Port | null) => {
    setErr(null); setSel(p);
    setF(p ? { name: p.name, kind: p.kind, note: p.note } : { name: '', kind: 'personal', note: '' });
    setTg(Object.fromEntries(Object.entries(p?.targets ?? {}).map(([k, v]) => [k, String(v)])));
    setOpen(true);
  };
  const parsed = CATS.map((k) => [k, tg[k] === undefined || tg[k].trim() === '' ? null : Number(tg[k])] as const);
  const badT = parsed.some(([, v]) => v !== null && (!Number.isFinite(v) || v < 0 || v > 100));
  const sumT = parsed.reduce((a, [, v]) => a + (v ?? 0), 0);
  const targets = Object.fromEntries(parsed.filter(([, v]) => v !== null && v > 0).map(([k, v]) => [k, v as number]));

  async function save() {
    const name = f.name.trim();
    if (name.length < 2) return setErr('Give the portfolio a name of at least 2 letters.');
    if (badT) return setErr('Target shares must be numbers from 0 to 100.');
    if (sumT > 100.01) return setErr('The target mix adds up to more than 100 percent.');
    setBusy(true); setErr(null);
    const row = { name, kind: f.kind, note: f.note.trim(), targets };
    const { data, error } = sel ? await supabase.from('portfolios').update(row).eq('id', sel.id).select('id,name,kind,note,targets').single() : await supabase.from('portfolios').insert(row).select('id,name,kind,note,targets').single();
    setBusy(false);
    if (error) return setErr(errorText(error));
    if (!sel) setSel(data as unknown as Port);
    reload();
    if (!sel) setOpen(false);
  }
  async function assign(i: Inv) {
    if (!sel) return;
    const to = i.portfolio_id === sel.id ? null : sel.id;
    const { error } = await supabase.from('investments').update({ portfolio_id: to }).eq('id', i.id);
    if (error) return setErr(errorText(error));
    setErr(null); reload();
  }
  async function remove() {
    if (!sel) return;
    const { error } = await supabase.from('portfolios').delete().eq('id', sel.id);
    if (error) return setErr(errorText(error));
    setOpen(false); setSel(null); reload();
  }

  const mine = sel ? all.filter((i) => i.portfolio_id === sel.id) : [];
  const ss = sel ? summary(mine, flows) : null;
  const gaps = sel && Object.keys(sel.targets).length ? drift(mine, sel.targets) : [];
  const unassigned = all.filter((i) => !i.portfolio_id).length;

  return (
    <>
      <Button title="New portfolio" onPress={() => edit(null)} />
      <Text style={{ color: c.muted, fontSize: 13, lineHeight: 19 }}>A portfolio groups holdings, for example personal, family or a fund. Set a target mix to see how far you have drifted from it.</Text>
      {ports.length === 0 ? <Empty title="No portfolios yet" body="Create one, then put holdings into it." /> : (
        <Card style={{ gap: 0 }}>
          {ports.map((p, i) => { const mi = all.filter((x) => x.portfolio_id === p.id); const t = totals(mi); return (
            <ListRow key={p.id} first={i === 0} lead={p.name} title={p.name} subtitle={`${KINDS.find(([k]) => k === p.kind)?.[1] ?? p.kind} · ${mi.length} holding${mi.length === 1 ? '' : 's'}${mi.length ? ` · ${sgn(t.gain, inrShort)}` : ''}`} value={inrShort(t.current)} onPress={() => edit(p)} />); })}
        </Card>)}
      {unassigned ? <Text style={{ color: c.faint, fontSize: 12.5 }}>{unassigned} holding{unassigned === 1 ? ' is' : 's are'} not in a portfolio yet.</Text> : null}

      <Sheet open={open} onClose={() => setOpen(false)} title={sel ? sel.name : 'New portfolio'} subtitle={sel ? 'Edit, set a target mix and choose holdings' : undefined}>
        <Field label="Name" value={f.name} onChangeText={(x) => setF({ ...f, name: x })} maxLength={60} />
        <Pills value={f.kind} onChange={(k) => setF({ ...f, kind: k })} options={KINDS} />
        <Field label="Note (optional)" value={f.note} onChangeText={(x) => setF({ ...f, note: x })} maxLength={500} multiline />
        <Label t="Target mix (% of value, optional)" />
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: sp.sm }}>
          {CATS.map((k) => <View key={k} style={{ width: '48%' }}><Field label={k} value={tg[k] ?? ''} onChangeText={(x) => setTg({ ...tg, [k]: x })} keyboardType="decimal-pad" /></View>)}
        </View>
        <Text style={{ color: sumT > 100.01 || badT ? c.loss : c.faint, fontSize: 12.5 }}>{badT ? 'Each target must be a number from 0 to 100.' : `Total ${Math.round(sumT * 100) / 100}%${sumT > 100.01 ? ', which is more than 100.' : sumT < 99.99 && sumT > 0 ? `. The remaining ${Math.round((100 - sumT) * 100) / 100}% is left unassigned.` : ''}`}</Text>
        <ErrorText text={err} />
        <Button title={sel ? 'Save changes' : 'Create portfolio'} busy={busy} onPress={save} />

        {sel ? (
          <>
            <Label t="Holdings in this portfolio" />
            {all.length === 0 ? <Text style={{ color: c.faint }}>Record an investment first.</Text> : (
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: sp.sm }}>
                {all.map((i) => <Chip key={i.id} label={i.name} active={i.portfolio_id === sel.id} onPress={() => assign(i)} />)}
              </View>)}
            {ss && mine.length ? (
              <View>
                <ListRow first title="Value now" value={inrShort(ss.valueNow)} />
                <ListRow title="Money in" value={inrShort(ss.moneyIn)} />
                <ListRow title="Total gain" value={sgn(ss.gain, inrShort)} subtitle={`${sgn(ss.returnPct, (n) => n.toFixed(1) + '%')}`} tone={tone(ss.gain)} />
                <ListRow title="Yearly return (IRR)" value={ss.irr === null ? '–' : sgn(ss.irr, (n) => n.toFixed(1) + '%')} />
              </View>) : null}
            {gaps.length ? (
              <>
                <Label t="Gap to your target mix" />
                {gaps.map((g, i) => (
                  <ListRow key={g.name} first={i === 0} title={g.name} subtitle={`Now ${g.now}% · target ${g.target}%`}
                    value={g.target === 0 && g.now === 0 ? '–' : `${g.move >= 0 ? 'Short by ' : 'Over by '}${inrShort(Math.abs(g.move))}`} tone={Math.abs(g.diff) >= 5 ? 'loss' : undefined} />))}
                <Text style={{ color: c.faint, fontSize: 11.5 }}>This only measures the gap. It does not say what to buy or sell.</Text>
              </>) : null}
            <Button title="Delete portfolio" kind="danger" onPress={remove} />
            <Text style={{ color: c.faint, fontSize: 11.5 }}>Deleting a portfolio keeps its holdings. They just stop belonging to one.</Text>
          </>) : null}
      </Sheet>
    </>
  );
}

function Risk({ inv }: { inv: Inv[] }) {
  const cn = concentration(inv);
  const pts = series(inv).map((p) => p.value);
  const cats = [...new Set(inv.map((i) => i.category))];
  const [sh, setSh] = useState<Record<string, string>>({});
  if (!inv.length || !cn) return <Empty title="Nothing to measure yet" body="Record an investment to see how concentrated your money is, and to try a what-if." />;
  const shocks: Record<string, number> = {}; let badS = false;
  for (const k of cats) { const t = (sh[k] ?? '').trim(); if (!t) continue; const n = Number(t); if (!Number.isFinite(n) || n < -100 || n > 1000) badS = true; else shocks[k] = n; }
  const res = badS ? null : stress(inv, shocks);
  const alerts = riskAlerts(inv);
  const preset = (fn: (k: string) => number) => setSh(Object.fromEntries(cats.map((k) => [k, String(fn(k))])));
  const enough = pts.length >= 3;
  return (
    <>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: sp.md }}>
        <StatTile label="LARGEST HOLDING" value={`${cn.top1.pct}%`} sub={cn.top1.name} tone={cn.top1.pct >= 40 ? 'loss' : undefined} />
        <StatTile label="TOP 3 HOLDINGS" value={`${cn.top3}%`} sub={`of ${cn.count} holding${cn.count === 1 ? '' : 's'}`} />
        <StatTile label="CONCENTRATION" value={cn.level === 'low' ? 'Low' : cn.level === 'moderate' ? 'Moderate' : 'High'} sub={`Index ${cn.hhi} of 10,000`} tone={cn.level === 'high' ? 'loss' : cn.level === 'low' ? 'gain' : undefined} />
        <StatTile label="BIGGEST FALL" value={enough ? `${maxDrawdown(pts)}%` : '–'} sub={enough ? 'Peak to low, month by month' : 'Needs 3 months of history'} tone={enough && maxDrawdown(pts) < 0 ? 'loss' : undefined} />
        <StatTile label="MONTHLY SWING" value={enough ? `${volatility(pts)}%` : '–'} sub={enough ? 'Typical month-to-month move' : 'Needs 3 months of history'} />
      </View>
      <Text style={{ color: c.faint, fontSize: 13, lineHeight: 19 }}>Fall and swing come from the values you recorded, so they only show changes you entered. Concentration index: below 1,500 is spread out, above 2,500 is concentrated.</Text>
      {alerts.length ? (
        <Card style={{ gap: 6, borderColor: c.caution }}>
          <Text style={{ color: c.caution, fontWeight: '800' }}>What stands out</Text>
          {alerts.map((a, i) => <Text key={i} style={{ color: c.ink, fontSize: 13.5 }}>{a}</Text>)}
        </Card>) : <Notice text="Nothing stands out: no single holding, type or sector dominates." />}

      <Card style={{ gap: sp.md }}>
        <SectionHeader title="What if prices moved?" caption="A what-if, not a forecast" />
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: sp.sm }}>
          <Chip label="All fall 10%" onPress={() => preset(() => -10)} />
          <Chip label="All fall 20%" onPress={() => preset(() => -20)} />
          <Chip label="Equity falls 30%" onPress={() => preset((k) => (k === 'Equity' ? -30 : -10))} />
          <Chip label="Clear" onPress={() => setSh({})} />
        </View>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: sp.sm }}>
          {cats.map((k) => <View key={k} style={{ width: '48%' }}><Field label={`${k} (% change)`} value={sh[k] ?? ''} onChangeText={(x) => setSh({ ...sh, [k]: x })} keyboardType="numbers-and-punctuation" /></View>)}
        </View>
        <ErrorText text={badS ? 'Use a number from −100 up. A fall of 20 is written as -20.' : null} />
        {res ? (
          <View>
            <ListRow first title="Value now" value={inr(res.before)} />
            <ListRow title="Value in this what-if" value={inr(res.after)} />
            <ListRow title="Difference" value={`${sgn(res.delta, (n) => inr(n))} (${sgn(res.pct, (n) => n.toFixed(1) + '%')})`} tone={tone(res.delta)} />
          </View>) : null}
      </Card>
    </>
  );
}

function Cash({ ready, ready20, inv, flows, reload, income12 }: { ready: boolean; ready20: boolean; inv: Inv[]; flows: FlowRow[]; reload: () => void; income12: number }) {
  const [cost, setCost] = useState('');
  const [open, setOpen] = useState(false);
  const [f, setF] = useState({ inv: '', kind: 'dividend' as FlowKind, amount: '', on: today(), note: '' });
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  if (!ready) return <Empty title="Cash flow is not switched on yet" body={NEEDS_UPDATE} />;
  const months = byMonth(flows).slice(-12).reverse();
  const nm = (id: string) => inv.find((i) => i.id === id)?.name ?? 'Investment';

  async function save() {
    const target = inv.find((i) => i.id === f.inv);
    const amount = rupees(f.amount);
    if (!target) return setErr('Choose the investment.');
    if (!amount || Number.isNaN(amount)) return setErr('Enter an amount above zero.');
    if (!/^\d{4}-\d{2}-\d{2}$/.test(f.on) || Number.isNaN(Date.parse(f.on))) return setErr('Write the date like 2026-06-30.');
    if (f.on > today()) return setErr('The date cannot be in the future.');
    if (f.on < target.invested_on) return setErr(`The date cannot be before the investment (${target.invested_on}).`);
    const paid = ready20 && f.kind === 'proceeds' && cost.trim() ? rupees(cost) : null;
    if (paid !== null && (paid === undefined || Number.isNaN(paid))) return setErr('What it cost must be a number, zero or more.');
    setBusy(true); setErr(null);
    const { error } = await supabase.from('investment_flows').insert({ investment_id: target.id, kind: f.kind, amount, flow_on: f.on, note: f.note.trim(), ...(paid === null ? {} : { cost_rupees: paid }) });
    setBusy(false);
    if (error) return setErr(errorText(error));
    setF({ ...f, amount: '', note: '' }); setCost(''); setOpen(false); reload();
  }
  async function remove(id: string) {
    const { error } = await supabase.from('investment_flows').delete().eq('id', id);
    if (error) setErr(errorText(error)); else { setErr(null); reload(); }
  }

  return (
    <>
      <Button title="Record money in or out" onPress={() => { setErr(null); setF({ ...f, inv: f.inv || inv[0]?.id || '' }); setOpen(true); }} disabled={inv.length === 0} />
      {inv.length === 0 ? <Text style={{ color: c.faint }}>Record an investment first.</Text> : null}
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: sp.md }}>
        <StatTile label="INCOME, LAST 12 MONTHS" value={inrShort(income12)} sub="Dividends, interest, distributions" />
      </View>
      <Text style={{ color: c.faint, fontSize: 13, lineHeight: 19 }}>A record of money already received. It is not a promise of future income.</Text>
      <ErrorText text={err} />
      {months.length ? (
        <Card style={{ gap: 0 }}>
          <SectionHeader title="By month" caption="Latest 12 months with activity" />
          <View style={{ height: sp.sm }} />
          {months.map((x, i) => <ListRow key={x.month} first={i === 0} title={x.month} subtitle={[x.income ? `income ${inrShort(x.income)}` : '', x.added ? `added ${inrShort(x.added)}` : '', x.proceeds ? `sales ${inrShort(x.proceeds)}` : ''].filter(Boolean).join(' · ')} value={inrShort(x.income + x.proceeds)} tone={x.income + x.proceeds > 0 ? 'gain' : undefined} />)}
        </Card>) : <Empty title="No cash flows yet" body="Record dividends, interest, extra money you added, or what you got from a sale." />}
      {flows.length ? (
        <Card style={{ gap: 0 }}>
          <SectionHeader title="All records" caption={`${flows.length}`} />
          <View style={{ height: sp.sm }} />
          {flows.slice(0, 60).map((x, i) => (
            <ListRow key={x.id} first={i === 0} title={`${FLOW_LABEL[x.kind]} · ${nm(x.investment_id)}`} subtitle={`${x.flow_on}${x.note ? ' · ' + x.note : ''}`} value={inrShort(x.amount)} tone={x.kind === 'contribution' ? undefined : 'gain'}
              right={<Text accessibilityRole="button" accessibilityLabel="Delete this record" onPress={() => remove(x.id)} style={{ color: c.faint, paddingLeft: 8 }}>✕</Text>} />))}
        </Card>) : null}

      <Sheet open={open} onClose={() => setOpen(false)} title="Record money" subtitle="A record only. DEDRO moves no money.">
        <Label t="Investment" />
        <Pills value={f.inv} onChange={(k) => setF({ ...f, inv: k })} options={inv.map((i) => [i.id, i.name] as [string, string])} />
        <Label t="What happened" />
        <Pills value={f.kind} onChange={(k) => setF({ ...f, kind: k })} options={FLOW_KINDS.map((k) => [k, FLOW_LABEL[k]] as [FlowKind, string])} />
        <Field label="Amount (₹)" value={f.amount} onChangeText={(x) => setF({ ...f, amount: x })} keyboardType="decimal-pad" />
        {ready20 && f.kind === 'proceeds' ? <Field label="What that part had cost you (₹, optional)" hint="Fill this in to see realised and unrealised gain separately." value={cost} onChangeText={setCost} keyboardType="decimal-pad" /> : null}
        <Field label="Date" value={f.on} onChangeText={(x) => setF({ ...f, on: x })} placeholder="YYYY-MM-DD" />
        <Field label="Note (optional)" value={f.note} onChangeText={(x) => setF({ ...f, note: x })} maxLength={200} />
        <Text style={{ color: c.faint, fontSize: 13, lineHeight: 19 }}>If you sell part of a holding, also update its value on the investment page so Value now stays right.</Text>
        <ErrorText text={err} />
        <Button title="Save" busy={busy} onPress={save} />
      </Sheet>
    </>
  );
}

function Reports({ inv, flows, s }: { inv: Inv[]; flows: FlowRow[]; s: ReturnType<typeof summary> }) {
  const stamp = today();
  const nm = (id: string) => inv.find((i) => i.id === id)?.name ?? '';
  const holdings = () => download(`holdings-${stamp}.csv`, csv([
    ['Name', 'Type', 'Sector', 'Stage', 'Risk', 'Invested on', 'Amount in (INR)', 'Value now (INR)', 'Gain (INR)', 'Gain (%)'],
    ...inv.map((i) => { const t = totals([i]); return [i.name, i.category, i.sector, i.stage, i.risk, i.invested_on, i.amount, currentValue(i), t.gain, t.pct]; }),
  ]), 'text/csv');
  const cash = () => download(`cash-flows-${stamp}.csv`, csv([
    ['Date', 'Investment', 'Kind', 'Amount (INR)', 'Note'],
    ...flows.map((f) => [f.flow_on, nm(f.investment_id), FLOW_LABEL[f.kind], f.amount, f.note ?? '']),
  ]), 'text/csv');
  const summ = () => download(`portfolio-summary-${stamp}.csv`, csv([
    ['Measure', 'Value'],
    ['As of', stamp], ['Holdings', inv.length], ['Money in (INR)', s.moneyIn], ['Value now (INR)', s.valueNow], ['Income received (INR)', s.income],
    ['Sale proceeds (INR)', s.proceeds], ['Total gain (INR)', s.gain], ['Total gain (%)', s.returnPct], ['Yearly return, IRR (%)', s.irr ?? 'not enough history'],
    ['Note', 'Built from records entered in DEDRO. Not verified. Not investment advice.'],
  ]), 'text/csv');
  return (
    <Card style={{ gap: sp.md }}>
      <SectionHeader title="Download your records" caption="CSV files that open in Excel or Google Sheets" />
      <Button title="Holdings" kind="secondary" onPress={holdings} disabled={!inv.length} />
      <Button title="Cash flows" kind="secondary" onPress={cash} disabled={!flows.length} />
      <Button title="Portfolio summary" kind="secondary" onPress={summ} disabled={!inv.length} />
      <Text style={{ color: c.faint, fontSize: 11.5 }}>Amounts are in rupees. The files carry only what you entered. They are not audited statements or tax reports.</Text>
      <Button title="Investment journal" kind="secondary" onPress={() => router.push('/research?new=1')} />
    </Card>
  );
}
