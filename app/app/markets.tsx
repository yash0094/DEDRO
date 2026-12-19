import { useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { Text, View } from 'react-native';
import { Header } from '../src/components/Header';
import { Pills } from '../src/components/kit';
import { LineChart } from '../src/components/LineChart';
import { Badge, Card, Chip, ListRow, Notice, PageTitle, Screen, SectionHeader } from '../src/components/ui';
import { ASSETS, CALENDAR, history, NEWS, quote, RANGES, type Range } from '../src/lib/market';
import { c, num, sp } from '../src/theme';

/** Simulated markets: indices, a chart from 1 day to 5 years, movers, sectors, a compare tool, sample news and calendar. */
export default function Markets() {
  const params = useLocalSearchParams<{ s?: string }>();
  const [sym, setSym] = useState(ASSETS.some((a) => a.symbol === params.s) ? String(params.s) : 'DL50');
  const [range, setRange] = useState<Range>('1M');
  const [cmp, setCmp] = useState<string | null>(null);
  const [now, setNow] = useState(Date.now());
  useEffect(() => { const t = setInterval(() => setNow(Date.now()), 3000); return () => clearInterval(t); }, []);
  const a = ASSETS.find((x) => x.symbol === sym)!;
  const q = quote(sym, now);
  const h = history(sym, RANGES[range], now);
  const pts = h.map((p) => ({ month: new Date(p.t).toISOString().slice(0, 7), value: p.v }));
  const ret = (s: string) => { const x = history(s, RANGES[range], now); return x.length > 1 ? ((x[x.length - 1].v - x[0].v) / x[0].v) * 100 : 0; };
  const movers = ASSETS.filter((x) => x.kind === 'stock').map((x) => ({ x, q: quote(x.symbol, now) })).sort((p, r) => r.q.pct - p.q.pct);
  const sectors = [...new Set(ASSETS.filter((x) => x.kind === 'stock').map((x) => x.sector))].map((s) => {
    const xs = ASSETS.filter((x) => x.sector === s);
    return { s, pct: xs.reduce((t, x) => t + quote(x.symbol, now).pct, 0) / xs.length };
  }).sort((p, r) => r.pct - p.pct);
  return (
    <Screen header={<Header variant="inner" />} withNav={false}>
      <PageTitle title="Markets" badge="Simulated" subtitle="Fictional indices and companies with generated prices." />
      <Notice tone="caution" text="Not live market information. Every name and price on this page is made up for the demo." />
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: sp.sm }}>{ASSETS.filter((x) => x.kind === 'index').map((x) => { const qq = quote(x.symbol, now); return <Chip key={x.symbol} label={`${x.symbol} ${qq.pct >= 0 ? '+' : ''}${qq.pct.toFixed(2)}%`} active={sym === x.symbol} onPress={() => setSym(x.symbol)} />; })}</View>
      <Card style={{ gap: sp.sm }}>
        <Text style={{ color: c.faint, fontSize: 12.5 }}>{a.name} · {a.sector}</Text>
        <Text style={[{ color: c.ink, fontSize: 30, fontWeight: '800' }, num]}>{q.price.toLocaleString('en-IN')}</Text>
        <Text style={{ color: q.change >= 0 ? c.gain : c.loss }}>{q.change >= 0 ? '+' : ''}{q.change.toLocaleString('en-IN')} ({q.pct.toFixed(2)}%) today</Text>
        <Pills value={range} onChange={setRange} options={(Object.keys(RANGES) as Range[]).map((k) => [k, k])} />
        <LineChart points={pts} height={220} />
        <Text style={{ color: c.faint, fontSize: 12 }}>{range} return {ret(sym).toFixed(2)}%</Text>
      </Card>
      <Card style={{ gap: sp.sm }}>
        <SectionHeader title="Compare" caption={`Return over ${range}`} />
        <Pills value={cmp} onChange={setCmp} options={ASSETS.filter((x) => x.symbol !== sym).map((x) => [x.symbol, x.symbol])} />
        {cmp ? (
          <View style={{ flexDirection: 'row', gap: sp.md }}>
            {[sym, cmp].map((s) => <View key={s} style={{ flex: 1, backgroundColor: c.input, borderRadius: 10, padding: sp.md }}><Text style={{ color: c.faint }}>{s}</Text><Text style={[{ color: ret(s) >= 0 ? c.gain : c.loss, fontSize: 20, fontWeight: '800' }, num]}>{ret(s).toFixed(2)}%</Text></View>)}
          </View>
        ) : <Text style={{ color: c.faint }}>Pick another symbol to compare.</Text>}
      </Card>
      <Card style={{ gap: 0 }}>
        <SectionHeader title="Movers today" />
        <View style={{ height: sp.sm }} />
        {[...movers.slice(0, 3), ...movers.slice(-3)].map(({ x, q: qq }, i) => <ListRow key={x.symbol} first={i === 0} title={`${x.symbol} · ${x.name}`} subtitle={x.sector} value={`${qq.pct >= 0 ? '+' : ''}${qq.pct.toFixed(2)}%`} tone={qq.pct >= 0 ? 'gain' : 'loss'} onPress={() => setSym(x.symbol)} />)}
      </Card>
      <Card style={{ gap: 0 }}>
        <SectionHeader title="Sectors" caption="Average change today" />
        <View style={{ height: sp.sm }} />
        {sectors.map((s, i) => <ListRow key={s.s} first={i === 0} title={s.s} value={`${s.pct >= 0 ? '+' : ''}${s.pct.toFixed(2)}%`} tone={s.pct >= 0 ? 'gain' : 'loss'} />)}
      </Card>
      <Card style={{ gap: 0 }}>
        <SectionHeader title="News" caption="Sample headlines" />
        <View style={{ height: sp.sm }} />
        {NEWS.map((n, i) => <ListRow key={n.t} first={i === 0} title={n.t} subtitle={n.sector} right={<Badge label="Sample" />} />)}
      </Card>
      <Card style={{ gap: 0 }}>
        <SectionHeader title="Economic calendar" caption="Sample events this week" />
        <View style={{ height: sp.sm }} />
        {CALENDAR.map((x, i) => <ListRow key={x.t} first={i === 0} lead={x.day} title={x.t} />)}
      </Card>
    </Screen>
  );
}
