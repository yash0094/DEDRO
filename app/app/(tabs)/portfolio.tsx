import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { Platform, Pressable, Share, Text, View } from 'react-native';
import { Header } from '../../src/components/Header';
import { WalletPanel } from '../../src/components/WalletPanel';
import { LineChart } from '../../src/components/LineChart';
import { Badge, Button, Card, Empty, ErrorText, ListRow, Notice, PageTitle, Screen, SectionHeader, Segmented, StatTile } from '../../src/components/ui';
import { inrShort } from '../../src/lib/format';
import { useUserId } from '../../src/lib/auth';
import { inr, portfolioSeries, portfolioTotals, type InvestmentRecord } from '../../src/lib/calc';
import { errorText, supabase } from '../../src/lib/supabase';
import { c, num, r as rad, sp } from '../../src/theme';

type Row = InvestmentRecord & { company: { id: string; name: string } | null };
type Tab = 'invest' | 'invested' | 'pl' | 'following';

export default function Portfolio() {
  const uid = useUserId();
  const [rows, setRows] = useState<Row[]>([]);
  const [companies, setCompanies] = useState<{ id: string; name: string }[]>([]);
  const [follows, setFollows] = useState<{ id: string; name: string }[]>([]);
  const [focus, setFocus] = useState<string | null>(null); // company id shown on the chart
  const [tab, setTab] = useState<Tab>('invested');
  const [err, setErr] = useState<string | null>(null);

  useFocusEffect(useCallback(() => {
    (async () => {
      const [inv, cos, fol] = await Promise.all([
        supabase.from('investments').select('id,company_id,amount_invested,invested_on,valuations:investment_valuations(valued_on,value),company:companies(id,name)').eq('user_id', uid),
        supabase.from('companies').select('id,name').eq('status', 'approved').order('name'),
        supabase.from('follows').select('company:companies(id,name)').eq('user_id', uid),
      ]);
      const e = inv.error || cos.error || fol.error;
      if (e) setErr(errorText(e));
      setRows(((inv.data ?? []) as unknown as Row[]).map((r) => ({ ...r, amount_invested: Number(r.amount_invested), valuations: r.valuations.map((v) => ({ ...v, value: Number(v.value) })) })));
      setCompanies(cos.data ?? []);
      setFollows(((fol.data ?? []) as unknown as { company: { id: string; name: string } | null }[]).flatMap((f) => (f.company ? [f.company] : [])));
    })();
  }, [uid]));

  const shown = focus ? rows.filter((r) => r.company_id === focus) : rows;
  const series = useMemo(() => portfolioSeries(shown), [shown]);
  const totals = useMemo(() => portfolioTotals(shown), [shown]);
  const investedCompanies = [...new Map(rows.map((r) => [r.company_id, r.company?.name ?? 'Company'])).entries()];

  const params = useLocalSearchParams<{ view?: string }>();
  const [view, setView] = useState<'overview' | 'wallet' | 'investments'>(params.view === 'wallet' ? 'wallet' : params.view === 'investments' ? 'investments' : 'overview');
  useEffect(() => { setView(params.view === 'wallet' ? 'wallet' : params.view === 'investments' ? 'investments' : 'overview'); }, [params.view]);
  const pick = (v: 'overview' | 'wallet' | 'investments') => { setView(v); router.setParams({ view: v === 'overview' ? '' : v }); };
  const [hide, setHide] = useState(false);
  const [asTable, setAsTable] = useState(false);
  const [range, setRange] = useState<'1M' | '3M' | '6M' | '1Y' | '2Y'>('1Y');
  const months = { '1M': 1, '3M': 3, '6M': 6, '1Y': 12, '2Y': 24 }[range];
  const ranged = series.slice(-Math.max(2, months + 1));
  const rangeStart = ranged.length ? ranged[0].value : 0;
  const rangeEnd = ranged.length ? ranged[ranged.length - 1].value : 0;
  const rangeChange = rangeEnd - rangeStart;
  const rangePct = rangeStart ? Math.round((rangeChange / rangeStart) * 10000) / 100 : 0;
  const money = (n: number) => (hide ? '₹ ••••••' : inr(n));
  const alloc = investedCompanies.map(([id, name]) => {
    const v = portfolioTotals(rows.filter((x) => x.company_id === id)).current;
    return { id, name, v };
  }).sort((x, y) => y.v - x.v);
  const allocTotal = alloc.reduce((t, x) => t + x.v, 0) || 1;

  // CSV of every recorded holding, built from the same numbers shown on screen.
  function exportCsv() {
    const lines = ['Company,Invested on,Amount invested (INR),Current value (INR),Profit or loss (INR),Return %'];
    for (const x of rows) {
      const t = portfolioTotals([x]);
      lines.push([x.company?.name ?? 'Company', x.invested_on, t.invested, t.current, t.amount, t.pct].map((v) => `"${String(v).replace(/"/g, '""')}"`).join(','));
    }
    const csv = lines.join('\n');
    if (Platform.OS === 'web' && typeof document !== 'undefined') {
      const a = document.createElement('a');
      a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv' }));
      a.download = `dedro-portfolio-${new Date().toISOString().slice(0, 10)}.csv`;
      a.click();
    } else Share.share({ message: csv, title: 'DEDRO portfolio' }).catch(() => {});
  }

  return (
    <Screen header={<Header variant="inner" />}>
      <PageTitle title="Portfolio" badge="Simulated" subtitle="Your recorded investments, demo wallet and allocation.">
        <Button title="Add funds" onPress={() => pick('wallet')} style={{ flex: 1, minWidth: 130 }} />
        <Button title="Transfer" kind="secondary" onPress={() => pick('wallet')} style={{ flex: 1, minWidth: 130 }} />
      </PageTitle>

      <ErrorText text={err} />

      {view === 'wallet' ? <WalletPanel /> : null}

      {view === 'overview' ? (
        <>
          <Card>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
              <Pressable onPress={() => setHide((h) => !h)} hitSlop={8} accessibilityRole="button" accessibilityLabel={hide ? 'Show balance' : 'Hide balance'} style={{ flexDirection: 'row', gap: 8, alignItems: 'center' }}>
                <Text style={{ color: c.faint, fontSize: 13 }}>Total holdings value</Text>
                <Text style={{ color: c.amethystBright, fontSize: 12, fontWeight: '700' }}>{hide ? 'Show' : 'Hide'}</Text>
              </Pressable>
              <Pressable onPress={() => setAsTable((v) => !v)} hitSlop={8} accessibilityRole="button">
                <Text style={{ color: c.amethystBright, fontSize: 12.5, fontWeight: '700' }}>{asTable ? 'Chart view' : 'Table view'}</Text>
              </Pressable>
            </View>
            <Text style={[{ color: c.ink, fontSize: 34, fontWeight: '800', letterSpacing: -0.8 }, num]}>{money(totals.current)}</Text>
            {hide ? null : (
              <View style={{ gap: 2 }}>
                <Text style={[{ color: totals.isProfit ? c.gain : c.loss, fontSize: 13 }, num]}>{totals.amount >= 0 ? '↗ +' : '↘ −'}{inr(Math.abs(totals.amount))} ({totals.pct}%) all time</Text>
                {ranged.length > 1 ? <Text style={[{ color: rangeChange >= 0 ? c.gain : c.loss, fontSize: 13 }, num]}>{rangeChange >= 0 ? '↗ +' : '↘ −'}{inr(Math.abs(rangeChange))} ({rangePct}%) over {range}</Text> : null}
              </View>
            )}
            <View style={{ flexDirection: 'row', gap: 4, alignSelf: 'flex-end' }}>
              {(['1M', '3M', '6M', '1Y', '2Y'] as const).map((k) => (
                <Pressable key={k} onPress={() => setRange(k)} accessibilityRole="button" accessibilityState={{ selected: range === k }}
                  style={{ borderRadius: rad.xs + 1, paddingHorizontal: 10, paddingVertical: 5, backgroundColor: range === k ? c.active : 'transparent' }}>
                  <Text style={{ color: range === k ? c.ink : c.faint, fontWeight: '700', fontSize: 12 }}>{k}</Text>
                </Pressable>
              ))}
            </View>
            {hide ? null : asTable ? (
              <View>
                <View style={{ flexDirection: 'row', paddingVertical: 8, borderBottomWidth: 1, borderBottomColor: c.line }}>
                  <Text style={{ flex: 1, color: c.faint, fontSize: 12, fontWeight: '700' }}>Month</Text>
                  <Text style={{ color: c.faint, fontSize: 12, fontWeight: '700' }}>Value</Text>
                </View>
                {ranged.length === 0 ? <Text style={{ color: c.faint, paddingVertical: 10 }}>No data yet.</Text> : [...ranged].reverse().map((p) => (
                  <View key={p.month} style={{ flexDirection: 'row', paddingVertical: 8, borderBottomWidth: 1, borderBottomColor: c.lineSubtle }}>
                    <Text style={{ flex: 1, color: c.muted, fontSize: 13 }}>{p.month}</Text>
                    <Text style={[{ color: c.ink, fontSize: 13, fontWeight: '600' }, num]}>{inr(p.value)}</Text>
                  </View>
                ))}
              </View>
            ) : <LineChart points={ranged} height={220} />}
            <Notice text="Built only from investments you recorded. DEDRO does not process payments or show live market prices." />
          </Card>

          <View style={{ flexDirection: 'row', gap: sp.md, flexWrap: 'wrap' }}>
            <StatTile label="Total invested" value={hide ? '••••' : inrShort(totals.invested)} sub={`${rows.length} holding${rows.length === 1 ? '' : 's'}`} />
            <StatTile label="Profit and loss" value={hide ? '••••' : `${totals.amount >= 0 ? '+' : '−'}${inrShort(Math.abs(totals.amount))}`} sub={`${totals.pct}% all time`} tone={totals.isProfit ? 'gain' : 'loss'} />
          </View>

          <Card>
            <SectionHeader title="Asset allocation" caption={`${alloc.length} compan${alloc.length === 1 ? 'y' : 'ies'}`} action={rows.length ? 'Export CSV' : undefined} onAction={exportCsv} />
            {alloc.length === 0 ? <Text style={{ color: c.muted }}>Nothing recorded yet. Record an investment under Investments.</Text> : alloc.map((a) => {
              const pct = (a.v / allocTotal) * 100;
              return (
                <Pressable key={a.id} onPress={() => { setFocus(a.id); pick('investments'); }} style={{ gap: 6 }} accessibilityRole="button">
                  <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: sp.sm }}>
                    <Text style={{ color: c.ink, fontSize: 13.5, flex: 1 }} numberOfLines={1}>{a.name}</Text>
                    <Text style={[{ color: c.muted, fontSize: 13 }, num]}>{hide ? '••••' : inrShort(a.v)}   {pct.toFixed(1)}%</Text>
                  </View>
                  <View style={{ height: 5, borderRadius: 3, backgroundColor: c.active }}><View style={{ height: 5, borderRadius: 3, width: `${Math.max(2, pct)}%`, backgroundColor: c.amethyst }} /></View>
                </Pressable>
              );
            })}
          </Card>

          <Card style={{ gap: 0 }}>
            <SectionHeader title="Planning and reports" />
            <View style={{ height: sp.sm }} />
            <ListRow first title="Goals" subtitle="Savings and investment targets" onPress={() => router.push('/s/goals')} right={<Badge label="Demo" />} />
            <ListRow title="Watchlist" subtitle="Lists and price alerts" onPress={() => router.push('/s/watchlist')} right={<Badge label="Demo" />} />
            <ListRow title="Reports" subtitle="Statements and summaries" onPress={() => router.push('/s/reports')} right={<Badge label="Demo" />} />
          </Card>
          <Text style={{ color: c.faint, fontSize: 11.5 }}>Nothing here is investment advice.</Text>
        </>
      ) : null}

      {view === 'investments' ? (<>
        {focus ? <Button title="Show all holdings" kind="secondary" onPress={() => setFocus(null)} /> : null}
        <Segmented value={tab} onChange={setTab} options={[['invested', 'My holdings'], ['pl', 'Profit / Loss'], ['invest', 'Invest'], ['following', 'Following']]} />

        {tab === 'invest' && (companies.length === 0
          ? <Empty title="No registered companies yet" body="Approved companies will appear here." />
          : <Card style={{ gap: 0 }}>{companies.map((co, i) => (
            <ListRow key={co.id} first={i === 0} lead={co.name} title={co.name} subtitle="Send your details. The company contacts you directly." onPress={() => router.push(`/invest/${co.id}`)} />))}</Card>)}

        {tab === 'invested' && (
          <>
            <Button title="Record an investment" onPress={() => router.push('/portfolio-record')} />
            {investedCompanies.length === 0
              ? <Empty title="Nothing recorded yet" body="After you invest with a company directly, record the amount and payment reference here. Your totals stay at ₹0 until then." />
              : <Card style={{ gap: 0 }}>{investedCompanies.map(([id, name], i) => {
                const t = portfolioTotals(rows.filter((x) => x.company_id === id));
                return <ListRow key={id} first={i === 0} lead={name} title={name} subtitle={`Invested ${inrShort(t.invested)} · tap to chart`} value={hide ? '••••' : inrShort(t.current)} onPress={() => { setFocus(id); pick('overview'); }} />;
              })}</Card>}
          </>
        )}

        {tab === 'pl' && (rows.length === 0 ? <Empty title="₹0 invested" body="Stats appear once you record an investment." /> : rows.map((x) => {
          const t = portfolioTotals([x]);
          const m = Math.max(0, Math.round((Date.now() - new Date(x.invested_on).getTime()) / (30.44 * 864e5)));
          return (
            <Card key={x.id}>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: sp.sm }}>
                <Text style={{ color: c.ink, fontWeight: '700', fontSize: 15, flex: 1 }}>{x.company?.name}</Text>
                <Badge label={t.isProfit ? 'Profit' : 'Loss'} tone={t.isProfit ? 'gain' : 'loss'} />
              </View>
              <View style={{ flexDirection: 'row', gap: sp.md, flexWrap: 'wrap' }}>
                <StatTile label="Invested" value={inrShort(t.invested)} sub={`${m} month${m === 1 ? '' : 's'}`} />
                <StatTile label="Now" value={inrShort(t.current)} sub={`${t.amount >= 0 ? '+' : '−'}${inr(Math.abs(t.amount))} (${t.pct}%)`} tone={t.isProfit ? 'gain' : 'loss'} />
              </View>
              <Button title="Add a value update" kind="secondary" size="sm" onPress={() => router.push(`/portfolio-record?investment=${x.id}`)} />
            </Card>
          );
        }))}

        {tab === 'following' && (follows.length === 0
          ? <Empty title="Not following anyone" body="Follow a company from its post to track it here." />
          : <Card style={{ gap: 0 }}>{follows.map((f, i) => <ListRow key={f.id} first={i === 0} lead={f.name} title={f.name} onPress={() => router.push(`/company/${f.id}`)} />)}</Card>)}
      </>) : null}
    </Screen>
  );
}
