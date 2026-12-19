import { useState } from 'react';
import { Text, View } from 'react-native';
import { Header } from '../src/components/Header';
import { Pills, Progress } from '../src/components/kit';
import { LineChart } from '../src/components/LineChart';
import { Card, Empty, ErrorText, Notice, PageTitle, Screen, SectionHeader, Shimmer, StatTile } from '../src/components/ui';
import { useAuth } from '../src/lib/auth';
import { cagr, maxDrawdown, series, split, totals, volatility } from '../src/lib/calc';
import { loadEntries, loadInvestments } from '../src/lib/finance';
import { inrShort } from '../src/lib/format';
import { useLoad } from '../src/lib/useLoad';
import { c, sp } from '../src/theme';

const PERIODS = { '6M': 7, '1Y': 13, '2Y': 25, '5Y': 61 } as const;
/** Performance, risk, profit and loss, income vs spending (wallet) and allocation, over a chosen period. */
export default function Analytics() {
  const { uid } = useAuth();
  const [p, setP] = useState<keyof typeof PERIODS>('1Y');
  const d = useLoad(async () => ({ inv: await loadInvestments(uid), entries: await loadEntries(uid) }), [uid]);
  if (!d.data) return <Screen header={<Header variant="inner" />} withNav={false}><ErrorText text={d.err} /><Shimmer width="100%" height={240} radius={12} /></Screen>;
  const { inv, entries } = d.data;
  const s = series(inv).slice(-PERIODS[p]);
  const vals = s.map((x) => x.value);
  const t = totals(inv);
  const years = s.length > 1 ? (s.length - 1) / 12 : 0;
  const months = [...new Set(entries.map((e) => e.created_at.slice(0, 7)))].sort().slice(-6);
  const flow = months.map((m) => {
    const es = entries.filter((e) => e.created_at.startsWith(m));
    return { m, inn: es.filter((e) => e.amount_paise > 0).reduce((a, e) => a + e.amount_paise, 0) / 100, out: -es.filter((e) => e.amount_paise < 0).reduce((a, e) => a + e.amount_paise, 0) / 100 };
  });
  const maxFlow = Math.max(1, ...flow.flatMap((f) => [f.inn, f.out]));
  return (
    <Screen header={<Header variant="inner" />} withNav={false}>
      <PageTitle title="Analytics" subtitle="From your recorded investments and demo wallet." />
      <Pills value={p} onChange={setP} options={(Object.keys(PERIODS) as (keyof typeof PERIODS)[]).map((k) => [k, k])} />
      {inv.length === 0 && entries.length === 0 ? <Empty title="No data yet" body="Record investments or use the demo wallet to see analytics." /> : (
        <>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: sp.md }}>
            <StatTile label={`Return, ${p}`} value={vals.length > 1 && vals[0] ? `${(((vals[vals.length - 1] - vals[0]) / vals[0]) * 100).toFixed(2)}%` : '—'} tone={vals.length > 1 && vals[vals.length - 1] >= vals[0] ? 'gain' : 'loss'} sub="Change in value" />
            <StatTile label="Annual growth" value={years >= 0.5 ? `${cagr(vals[0], vals[vals.length - 1], years)}%` : '—'} sub="CAGR" />
            <StatTile label="Volatility" value={`${volatility(vals)}%`} sub="Monthly, standard deviation" />
            <StatTile label="Max drawdown" value={`${maxDrawdown(vals)}%`} sub="Largest fall from a peak" tone={maxDrawdown(vals) < 0 ? 'loss' : undefined} />
            <StatTile label="Profit and loss" value={`${t.up ? '+' : '−'}${inrShort(Math.abs(t.gain))}`} sub={`${t.pct}% all time`} tone={t.up ? 'gain' : 'loss'} />
          </View>
          <Card><SectionHeader title="Performance" caption="Total recorded value by month" /><LineChart points={s} height={200} /></Card>
          <Card style={{ gap: sp.sm }}>
            <SectionHeader title="Money in and out" caption="Demo wallet, last 6 months" />
            {flow.length === 0 ? <Text style={{ color: c.faint }}>No wallet activity yet.</Text> : flow.map((f) => (
              <View key={f.m} style={{ gap: 4 }}>
                <Text style={{ color: c.faint, fontSize: 12 }}>{f.m}</Text>
                <View style={{ height: 6, borderRadius: 3, width: `${Math.max(2, (f.inn / maxFlow) * 100)}%`, backgroundColor: c.gain }} />
                <View style={{ height: 6, borderRadius: 3, width: `${Math.max(2, (f.out / maxFlow) * 100)}%`, backgroundColor: c.loss }} />
                <Text style={{ color: c.muted, fontSize: 12 }}>In {inrShort(f.inn)} · Out {inrShort(f.out)}</Text>
              </View>
            ))}
          </Card>
          <Card style={{ gap: sp.md }}>
            <SectionHeader title="Allocation" />
            {split(inv, 'category').map((x) => <Progress key={x.name} label={x.name} right={`${x.pct}%`} value={x.pct / 100} />)}
          </Card>
          <Card style={{ gap: sp.md }}>
            <SectionHeader title="Risk mix" />
            {(['low', 'medium', 'high'] as const).map((k) => { const v = inv.filter((x) => x.risk === k).reduce((a, x) => a + totals([x]).current, 0); return <Progress key={k} label={`${k[0].toUpperCase() + k.slice(1)} risk`} right={inrShort(v)} value={t.current ? v / t.current : 0} />; })}
          </Card>
        </>
      )}
      <Notice text="Analytics describe your own records. They are not a forecast or investment advice." />
    </Screen>
  );
}
