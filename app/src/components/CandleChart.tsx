import { useEffect, useRef, useState } from 'react';
import { Animated, Platform, Text, View } from 'react-native';
import Svg, { G, Line, Path, Rect, Text as SvgText } from 'react-native-svg';
import type { Candle, Num } from '../lib/analysis';
import { c, num } from '../theme';
import { EASE, T } from '../lib/motion';
import { motion } from '../lib/prefs';

export type Overlay = { name: string; values: Num[]; color: string; dash?: string };
const PAD = { l: 52, r: 8, t: 10, b: 24 };
const fmtDay = (t: number) => new Date(t).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: '2-digit' });
const fmt = (n: number) => (Math.abs(n) >= 1000 ? Math.round(n).toLocaleString('en-IN') : n.toFixed(2));

/** Path through the values, lifting the pen where a value is missing. */
const path = (vals: Num[], x: (i: number) => number, y: (v: number) => number) => {
  let d = '', pen = false;
  vals.forEach((v, i) => { if (v === null) { pen = false; return; } d += `${pen ? 'L' : 'M'}${x(i).toFixed(1)},${y(v).toFixed(1)} `; pen = true; });
  return d.trim();
};

/**
 * Price chart: candles or a line, with optional overlay lines and horizontal levels. Touch or hover to read a candle.
 * Candles are built from closing prices, so a candle's high and low are the highest and lowest close inside it.
 */
export function CandleChart({ candles, overlays = [], levels = [], mode = 'candles', height = 260 }: { candles: Candle[]; overlays?: Overlay[]; levels?: number[]; mode?: 'candles' | 'line'; height?: number }) {
  const [w, setW] = useState(0);
  const [hover, setHover] = useState<number | null>(null);
  const n = candles.length;
  // A soft fade when a different range or chart type is chosen (not for one new candle arriving).
  const shown = useRef(new Animated.Value(1)).current;
  const before = useRef({ n, mode });
  useEffect(() => {
    const changed = before.current.mode !== mode || Math.abs(before.current.n - n) > 1;
    before.current = { n, mode };
    if (!changed || motion.reduced) return;
    shown.setValue(0.35);
    Animated.timing(shown, { toValue: 1, duration: T.reveal, easing: EASE.out, useNativeDriver: Platform.OS !== 'web' }).start();
  }, [n, mode, shown]);
  const vals = [...candles.flatMap((k) => [k.h, k.l]), ...overlays.flatMap((o) => o.values.filter((v): v is number => v !== null)), ...levels];
  const lo0 = vals.length ? Math.min(...vals) : 0, hi0 = vals.length ? Math.max(...vals) : 1;
  const span = hi0 - lo0 || Math.abs(hi0) * 0.02 || 1;
  const lo = lo0 - span * 0.05, hi = hi0 + span * 0.05;
  const iw = Math.max(1, w - PAD.l - PAD.r), ih = height - PAD.t - PAD.b;
  const step = iw / Math.max(1, n);
  const x = (i: number) => PAD.l + (i + 0.5) * step;
  const y = (v: number) => PAD.t + (1 - (v - lo) / (hi - lo)) * ih;
  const bw = Math.max(1, Math.min(14, step * 0.7));
  const grid = [hi, (hi + lo) / 2, lo];
  const every = Math.max(1, Math.ceil(n / 5));
  const pick = (px: number) => setHover(n ? Math.min(n - 1, Math.max(0, Math.floor((px - PAD.l) / step))) : null);
  const h = hover !== null ? candles[hover] : null;
  if (!n) return <View style={{ height, alignItems: 'center', justifyContent: 'center' }}><Text style={{ color: c.faint }}>No prices to draw.</Text></View>;
  return (
    <View
      onLayout={(e) => setW(e.nativeEvent.layout.width)} style={{ height }}
      onStartShouldSetResponder={() => true} onMoveShouldSetResponder={() => true}
      onResponderGrant={(e) => pick(e.nativeEvent.locationX)} onResponderMove={(e) => pick(e.nativeEvent.locationX)}
      onResponderRelease={() => setTimeout(() => setHover(null), 1600)}
      // @ts-expect-error web-only mouse events
      onMouseMove={(e: { nativeEvent: { offsetX: number } }) => pick(e.nativeEvent.offsetX)} onMouseLeave={() => setHover(null)}
      accessibilityLabel={`Price chart, ${n} ${mode === 'candles' ? 'candles' : 'points'}, last close ${fmt(candles[n - 1].c)}`}
    >
      {w > 0 && (
        <Animated.View style={{ opacity: shown }}>
        <Svg width={w} height={height}>
          {grid.map((g, i) => <Line key={i} x1={PAD.l} x2={w - PAD.r} y1={y(g)} y2={y(g)} stroke={c.elevated} strokeDasharray={i === 2 ? undefined : '3 4'} />)}
          {grid.map((g, i) => <SvgText key={'t' + i} x={PAD.l - 8} y={y(g) + 3.5} fill={c.faint} fontSize={10} fontWeight="700" textAnchor="end">{fmt(g)}</SvgText>)}
          {levels.map((v, i) => <Line key={'lv' + i} x1={PAD.l} x2={w - PAD.r} y1={y(v)} y2={y(v)} stroke={c.caution} strokeOpacity={0.7} strokeDasharray="6 4" />)}
          {mode === 'candles'
            ? candles.map((k, i) => {
              const up = k.c >= k.o, col = up ? c.gain : c.loss;
              const top = y(Math.max(k.o, k.c)), bot = y(Math.min(k.o, k.c));
              return (
                <G key={k.t + ':' + i}>
                  <Line x1={x(i)} x2={x(i)} y1={y(k.h)} y2={y(k.l)} stroke={col} strokeWidth={1} />
                  <Rect x={x(i) - bw / 2} y={top} width={bw} height={Math.max(1, bot - top)} fill={col} />
                </G>
              );
            })
            : <Path d={path(candles.map((k) => k.c), x, y)} stroke={c.amethystBright} strokeWidth={2} fill="none" strokeLinejoin="round" />}
          {overlays.map((o) => <Path key={o.name} d={path(o.values, x, y)} stroke={o.color} strokeWidth={1.4} strokeDasharray={o.dash} fill="none" />)}
          {candles.map((k, i) => (i % every === 0 || i === n - 1) && <SvgText key={'x' + i} x={Math.min(w - 24, Math.max(PAD.l + 14, x(i)))} y={height - 8} fill={c.faint} fontSize={10} fontWeight="700" textAnchor="middle">{new Date(k.t).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })}</SvgText>)}
          {hover !== null ? <Line x1={x(hover)} x2={x(hover)} y1={PAD.t} y2={height - PAD.b} stroke={c.faint} strokeDasharray="2 3" /> : null}
        </Svg>
        </Animated.View>
      )}
      {h && hover !== null ? (
        <View pointerEvents="none" style={{ position: 'absolute', top: 4, left: Math.min(Math.max(PAD.l, x(hover) - 70), Math.max(PAD.l, w - 150)), width: 140, backgroundColor: c.elevated, borderRadius: 8, padding: 8, gap: 1 }}>
          <Text style={{ color: c.faint, fontSize: 11 }}>{fmtDay(h.t)}</Text>
          <Text style={[{ color: c.ink, fontSize: 12 }, num]}>Open {fmt(h.o)}   Close {fmt(h.c)}</Text>
          <Text style={[{ color: c.muted, fontSize: 11.5 }, num]}>High {fmt(h.h)}   Low {fmt(h.l)}</Text>
        </View>
      ) : null}
    </View>
  );
}

/** A small panel under the chart for an indicator: lines, optional histogram bars, optional reference lines (such as 30 and 70). Same number of steps as the candles above. */
export function IndicatorPanel({ title, lines, bars, refs = [], height = 90 }: { title: string; lines: { name: string; values: Num[]; color: string }[]; bars?: Num[]; refs?: number[]; height?: number }) {
  const [w, setW] = useState(0);
  const n = lines[0]?.values.length ?? 0;
  const all = [...lines.flatMap((l) => l.values), ...(bars ?? []), ...refs].filter((v): v is number => v !== null);
  const lo0 = all.length ? Math.min(...all, bars ? 0 : Infinity) : 0, hi0 = all.length ? Math.max(...all, bars ? 0 : -Infinity) : 1;
  const span = hi0 - lo0 || 1;
  const lo = lo0 - span * 0.08, hi = hi0 + span * 0.08;
  const iw = Math.max(1, w - PAD.l - PAD.r), ih = height - 8;
  const step = iw / Math.max(1, n);
  const x = (i: number) => PAD.l + (i + 0.5) * step;
  const y = (v: number) => 4 + (1 - (v - lo) / (hi - lo)) * ih;
  const last = lines.map((l) => { for (let i = l.values.length - 1; i >= 0; i--) if (l.values[i] !== null) return `${l.name} ${fmt(l.values[i] as number)}`; return ''; }).filter(Boolean).join('   ');
  return (
    <View style={{ gap: 2 }}>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
        <Text style={{ color: c.faint, fontSize: 11.5, fontWeight: '800', letterSpacing: 1 }}>{title}</Text>
        <Text style={[{ color: c.muted, fontSize: 11.5 }, num]}>{last}</Text>
      </View>
      <View onLayout={(e) => setW(e.nativeEvent.layout.width)} style={{ height }}>
        {w > 0 && (
          <Svg width={w} height={height}>
            {refs.map((v, i) => <Line key={i} x1={PAD.l} x2={w - PAD.r} y1={y(v)} y2={y(v)} stroke={c.faint} strokeOpacity={0.5} strokeDasharray="3 4" />)}
            {refs.map((v, i) => <SvgText key={'r' + i} x={PAD.l - 8} y={y(v) + 3.5} fill={c.faint} fontSize={10} fontWeight="700" textAnchor="end">{fmt(v)}</SvgText>)}
            {bars?.map((v, i) => v === null ? null : <Rect key={i} x={x(i) - Math.max(1, step * 0.35)} y={Math.min(y(v), y(0))} width={Math.max(1, step * 0.7)} height={Math.max(1, Math.abs(y(v) - y(0)))} fill={v >= 0 ? c.gain : c.loss} fillOpacity={0.55} />)}
            {lines.map((l) => <Path key={l.name} d={path(l.values, x, y)} stroke={l.color} strokeWidth={1.5} fill="none" />)}
          </Svg>
        )}
      </View>
    </View>
  );
}
