import { router, useLocalSearchParams } from 'expo-router';
import { useMemo, useState } from 'react';
import { Text, View } from 'react-native';
import { CandleChart, IndicatorPanel, type Overlay } from '../src/components/CandleChart';
import { Header } from '../src/components/Header';
import { Sheet } from '../src/components/kit';
import { Badge, Button, Card, Chip, Empty, ErrorText, Field, ListRow, Notice, PageTitle, Screen, SectionHeader, Segmented, Shimmer } from '../src/components/ui';
import { bollinger, candles as toCandles, change, ema, levels as findLevels, macd, readings, rsi, sma, summary } from '../src/lib/analysis';
import { ASSETS, asset, history } from '../src/lib/market';
import { errorText, supabase } from '../src/lib/supabase';
import { rows, useLoad } from '../src/lib/useLoad';
import { c, num, sp } from '../src/theme';

const FRAMES = { '1M': 30, '3M': 90, '6M': 180, '1Y': 365, '5Y': 1825 } as const;
type Frame = keyof typeof FRAMES;
const BUCKETS = { Day: 1, Week: 5, Month: 21 } as const;
type Bucket = keyof typeof BUCKETS;
const DAY = 86400000;
type Px = { t: number; v: number };
const INDICATORS = [['sma20', 'Average 20'], ['sma50', 'Average 50'], ['ema20', 'Smoothed 20'], ['bb', 'Bands'], ['lv', 'Levels'], ['rsi', 'RSI'], ['macd', 'MACD']] as const;

/** Technical analysis: candles or a line, averages, bands, support and resistance, RSI and MACD. Simulated assets and demo company prices only. Describes the past, never predicts. */
export default function Analysis() {
  const params = useLocalSearchParams<{ s?: string; c?: string }>();
  const [src, setSrc] = useState<'sim' | 'co'>(params.c ? 'co' : 'sim');
  const [sym, setSym] = useState(asset(String(params.s ?? '')) ? String(params.s) : 'ORBT');
  const [cid, setCid] = useState<string | null>(params.c ? String(params.c) : null);
  const [frame, setFrame] = useState<Frame>('6M');
  const [bucket, setBucket] = useState<Bucket>('Day');
  const [kind, setKind] = useState<'candles' | 'line'>('candles');
  const [on, setOn] = useState<string[]>(['sma20', 'rsi']);
  const [cmp, setCmp] = useState<string | null>(null);
  const [alertOpen, setAlertOpen] = useState(false);
  const [above, setAbove] = useState('');
  const [below, setBelow] = useState('');
  const [msg, setMsg] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const toggle = (k: string) => setOn((s) => (s.includes(k) ? s.filter((x) => x !== k) : [...s, k]));

  const cos = useLoad(async () => rows(await supabase.from('companies').select('id,name,industry').eq('status', 'approved').order('name').limit(200)) as { id: string; name: string; industry: string }[], []);
  const px = useLoad(async (): Promise<{ pts: Px[]; demo: boolean } | null> => {
    if (src !== 'co' || !cid) return null;
    const r = rows(await supabase.from('stock_prices').select('day,close,is_demo').eq('company_id', cid).order('day', { ascending: false }).limit(1900)) as { day: string; close: number; is_demo: boolean }[];
    return { pts: r.reverse().map((x) => ({ t: Date.parse(x.day + 'T00:00:00Z'), v: Number(x.close) })), demo: r.some((x) => x.is_demo) };
  }, [src, cid]);

  const now = useMemo(() => Date.now(), []);
  const series: Px[] = useMemo(() => {
    const days = FRAMES[frame];
    if (src === 'sim') return history(sym, days, now);
    const all = px.data?.pts ?? [];
    if (!all.length) return [];
    const end = all[all.length - 1].t;
    return all.filter((p) => p.t >= end - days * DAY);
  }, [src, sym, frame, px.data, now]);

  const per = Math.max(BUCKETS[bucket], Math.ceil(series.length / 200));
  const cs = useMemo(() => toCandles(series, per), [series, per]);
  const closes = useMemo(() => cs.map((k) => k.c), [cs]);
  const ind = useMemo(() => ({
    sma20: sma(closes, 20), sma50: sma(closes, 50), ema20: ema(closes, 20), bb: bollinger(closes), rsi: rsi(closes), macd: macd(closes),
    lv: findLevels(closes, Math.max(2, Math.min(5, Math.floor(closes.length / 12)))),
  }), [closes]);
  const overlays: Overlay[] = [
    ...(on.includes('sma20') ? [{ name: 'Average 20', values: ind.sma20, color: c.caution }] : []),
    ...(on.includes('sma50') ? [{ name: 'Average 50', values: ind.sma50, color: c.blue }] : []),
    ...(on.includes('ema20') ? [{ name: 'Smoothed 20', values: ind.ema20, color: c.teal }] : []),
    ...(on.includes('bb') ? [{ name: 'Upper band', values: ind.bb.upper, color: c.faint, dash: '4 3' }, { name: 'Lower band', values: ind.bb.lower, color: c.faint, dash: '4 3' }] : []),
  ];
  const lv = on.includes('lv') ? [...ind.lv.support, ...ind.lv.resistance] : [];
  const stat = summary(closes);
  const last = closes[closes.length - 1];
  const name = src === 'sim' ? (asset(sym)?.name ?? sym) : (cos.data?.find((x) => x.id === cid)?.name ?? 'Company');
  const demo = src === 'sim' || !!px.data?.demo;
  const ret = (s: string) => { const h = history(s, FRAMES[frame], now); return h.length > 1 ? Math.round(((h[h.length - 1].v / h[0].v) - 1) * 10000) / 100 : 0; };

  async function saveAlert() {
    setErr(null);
    const a = above.trim() ? Number(above) : null, b = below.trim() ? Number(below) : null;
    if ((a !== null && !(a > 0)) || (b !== null && !(b > 0))) return setErr('Alert levels must be numbers above zero.');
    if (a === null && b === null) return setErr('Enter at least one level.');
    const cur = await supabase.from('watchlist').select('id').eq('list_name', 'My list').eq('symbol', sym).maybeSingle();
    if (cur.error) return setErr(errorText(cur.error));
    const res = cur.data ? await supabase.from('watchlist').update({ alert_above: a, alert_below: b }).eq('id', (cur.data as { id: string }).id)
      : await supabase.from('watchlist').insert({ symbol: sym, list_name: 'My list', alert_above: a, alert_below: b });
    if (res.error) return setErr(errorText(res.error));
    setAlertOpen(false); setMsg(`Alert saved for ${sym}. It shows on INTEL and in your Watchlist when the simulated price crosses it.`);
  }

  return (
    <Screen header={<Header variant="inner" />} withNav={false}>
      <PageTitle title="Technical analysis" icon="trend" badge={demo ? 'Simulated' : undefined} subtitle="Candles, averages, bands, RSI and MACD for the past price of one asset." />
      <Notice tone="caution" text="Prices here are simulated or demo history, never live. Indicators describe what already happened. They do not predict anything and are not investment advice. Candles are built from closing prices, so a candle's high and low are the highest and lowest close inside it." />
      <Segmented value={src} onChange={(v) => { setSrc(v); setMsg(null); }} options={[['sim', 'Simulated markets'], ['co', 'Companies']]} />

      {src === 'sim' ? (
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: sp.sm }}>
          {ASSETS.map((a) => <Chip key={a.symbol} label={a.symbol} active={sym === a.symbol} onPress={() => { setSym(a.symbol); setMsg(null); }} />)}
        </View>
      ) : (
        <Card style={{ gap: 0, paddingVertical: sp.sm }}>
          <SectionHeader title="Pick a company" caption="Companies with demo price history" />
          {!cos.data ? <Shimmer width="100%" height={60} radius={10} /> : cos.data.length === 0 ? <Text style={{ color: c.faint, paddingVertical: sp.md }}>No approved companies yet.</Text> : cos.data.slice(0, 12).map((x, i) => (
            <ListRow key={x.id} first={i === 0} lead={x.name} title={x.name} subtitle={x.industry} right={cid === x.id ? <Badge label="Showing" tone="blue" /> : undefined} onPress={() => setCid(x.id)} />
          ))}
        </Card>
      )}
      <ErrorText text={err ?? px.err ?? cos.err} />

      {src === 'co' && !cid ? <Empty title="Pick a company" body="Choose one above to see its price history." /> : src === 'co' && !px.data ? <Shimmer width="100%" height={260} radius={12} /> : series.length < 2 ? (
        <Empty title="No price history" body="This company has no prices recorded yet." />
      ) : (
        <>
          <Card style={{ gap: sp.sm }}>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-end', gap: sp.md }}>
              <View style={{ flex: 1 }}>
                <Text style={{ color: c.faint, fontSize: 12.5 }}>{name}</Text>
                <Text style={[{ color: c.ink, fontSize: 28, fontWeight: '800' }, num]}>{last.toLocaleString('en-IN', { maximumFractionDigits: 2 })}</Text>
              </View>
              {stat ? <Text style={[{ color: (change(closes, closes.length - 1) ?? 0) >= 0 ? c.gain : c.loss, fontWeight: '700' }, num]}>{(change(closes, closes.length - 1) ?? 0) >= 0 ? '+' : ''}{change(closes, closes.length - 1) ?? 0}% over {frame}</Text> : null}
            </View>
            <Segmented value={frame} onChange={setFrame} options={(Object.keys(FRAMES) as Frame[]).map((k) => [k, k] as [Frame, string])} />
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: sp.sm }}>
              <Segmented value={kind} onChange={setKind} options={[['candles', 'Candles'], ['line', 'Line']]} />
              <Segmented value={bucket} onChange={setBucket} options={(Object.keys(BUCKETS) as Bucket[]).map((k) => [k, k] as [Bucket, string])} />
            </View>
            <CandleChart candles={cs} overlays={overlays} levels={lv} mode={kind} height={270} />
            <Text style={{ color: c.faint, fontSize: 11.5 }}>Each candle covers {per} {per === 1 ? 'day' : 'days'} of closing prices. {cs.length} candles.</Text>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: sp.sm }}>
              {INDICATORS.map(([k, l]) => <Chip key={k} label={l} active={on.includes(k)} onPress={() => toggle(k)} />)}
            </View>
            {on.includes('rsi') ? <IndicatorPanel title="RSI (14)" lines={[{ name: 'RSI', values: ind.rsi, color: c.amethystBright }]} refs={[30, 70]} />
              : null}
            {on.includes('macd') ? <IndicatorPanel title="MACD (12, 26, 9)" lines={[{ name: 'MACD', values: ind.macd.macd, color: c.amethystBright }, { name: 'Signal', values: ind.macd.signal, color: c.caution }]} bars={ind.macd.hist} /> : null}
            {cs.length < 50 ? <Text style={{ color: c.faint, fontSize: 11.5 }}>Some lines need more candles: RSI 15, MACD 34, Average 50 needs 50. Pick a longer range or smaller candles.</Text> : null}
          </Card>

          {stat ? (
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: sp.sm }}>
              {([['High', stat.high.toLocaleString('en-IN')], ['Low', stat.low.toLocaleString('en-IN')], ['Up days', `${stat.upDays}%`], ['Volatility a year', `${stat.volatility}%`]] as [string, string][]).map(([l, v]) => (
                <View key={l} style={{ flexGrow: 1, flexBasis: 130, backgroundColor: c.surface, borderRadius: 12, padding: sp.md, gap: 2 }}>
                  <Text style={{ color: c.faint, fontSize: 11.5 }}>{l}</Text><Text style={[{ color: c.ink, fontWeight: '800', fontSize: 16 }, num]}>{v}</Text>
                </View>))}
            </View>
          ) : null}

          <Card style={{ gap: sp.sm }}>
            <SectionHeader title="What the indicators say" caption="Plain words about the past" />
            {readings(closes).length ? readings(closes).map((t) => <Text key={t} style={{ color: c.muted, lineHeight: 20 }}>• {t}</Text>) : <Text style={{ color: c.faint }}>Not enough candles yet for these readings.</Text>}
            {on.includes('lv') ? <Text style={{ color: c.faint, fontSize: 12.5 }}>Support (below): {ind.lv.support.length ? ind.lv.support.join(', ') : 'none found'}. Resistance (above): {ind.lv.resistance.length ? ind.lv.resistance.join(', ') : 'none found'}. These are prices where the line turned before.</Text> : null}
          </Card>

          {src === 'sim' ? (
            <>
              <Card style={{ gap: sp.sm }}>
                <SectionHeader title="Compare" caption={`Return over ${frame}`} />
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: sp.sm }}>{ASSETS.filter((a) => a.symbol !== sym).map((a) => <Chip key={a.symbol} label={a.symbol} active={cmp === a.symbol} onPress={() => setCmp(cmp === a.symbol ? null : a.symbol)} />)}</View>
                {cmp ? (
                  <View style={{ flexDirection: 'row', gap: sp.md }}>
                    {[sym, cmp].map((s) => <View key={s} style={{ flex: 1, backgroundColor: c.input, borderRadius: 10, padding: sp.md }}><Text style={{ color: c.faint }}>{s}</Text><Text style={[{ color: ret(s) >= 0 ? c.gain : c.loss, fontSize: 20, fontWeight: '800' }, num]}>{ret(s)}%</Text></View>)}
                  </View>
                ) : <Text style={{ color: c.faint }}>Pick another asset to compare its return with {sym}.</Text>}
              </Card>
              <View style={{ flexDirection: 'row', gap: sp.sm }}>
                <Button title="Set a price alert" kind="secondary" style={{ flex: 1 }} onPress={() => { setAbove(''); setBelow(''); setErr(null); setAlertOpen(true); }} />
                <Button title="Open Watchlist" kind="secondary" style={{ flex: 1 }} onPress={() => router.push('/watchlist')} />
              </View>
            </>
          ) : null}
          {msg ? <Notice text={msg} /> : null}
        </>
      )}

      <Sheet open={alertOpen} onClose={() => setAlertOpen(false)} title={`Price alert · ${sym}`} subtitle="Simulated price. The alert shows on INTEL and in your Watchlist.">
        <Field label="Alert when above" value={above} onChangeText={setAbove} keyboardType="decimal-pad" />
        <Field label="Alert when below" value={below} onChangeText={setBelow} keyboardType="decimal-pad" />
        <ErrorText text={err} />
        <Button title="Save alert" onPress={saveAlert} />
      </Sheet>
    </Screen>
  );
}
