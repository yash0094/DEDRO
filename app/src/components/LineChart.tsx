import { useEffect, useRef, useState } from 'react';
import { Animated, Platform, Text, View } from 'react-native';
import { motion } from '../lib/prefs';
import { EASE, T } from '../lib/motion';
import Svg, { Circle, Defs, LinearGradient, Line, Path, Stop, Text as SvgText } from 'react-native-svg';
import { c, num } from '../theme';
import { inr, type Point } from '../lib/calc';
import { inrShort } from '../lib/format';

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
/** 'YYYY-MM' reads Jan 26; 'YYYY-MM-DD' (daily charts) reads 5 Jan. */
const label = (m: string) => (m.length > 7 ? Number(m.slice(8, 10)) + ' ' + MONTHS[Number(m.slice(5, 7)) - 1] : MONTHS[Number(m.slice(5, 7)) - 1] + ' ' + m.slice(2, 4));

/**
 * Money over months. Y axis: ₹ with three grid lines. X axis: months.
 * Touch or hover the chart to see the exact month and value. Empty data draws a flat ₹0 line.
 */
export function LineChart({ points, height = 240, compact = false }: { points: Point[]; height?: number; compact?: boolean }) {
  const [w, setW] = useState(0);
  const [hover, setHover] = useState<number | null>(null);
  // When the numbers change, the line settles in softly instead of jumping (not with reduced motion).
  const shown = useRef(new Animated.Value(1)).current;
  const sig = points.map((p) => `${p.month}:${p.value}`).join('|');
  useEffect(() => { if (motion.reduced) return; shown.setValue(0.35); Animated.timing(shown, { toValue: 1, duration: T.reveal, easing: EASE.out, useNativeDriver: Platform.OS !== 'web' }).start(); }, [sig, shown]);
  const pad = { l: compact ? 4 : 52, r: 8, t: 12, b: compact ? 6 : 26 };
  const data = points.length ? points : [{ month: new Date().toISOString().slice(0, 7), value: 0 }];
  const rawMax = Math.max(...data.map((p) => p.value), 1);
  const rawMin = Math.min(...data.map((p) => p.value), 0);
  const span = rawMax - rawMin || 1;
  const max = rawMax + span * 0.06;
  const min = rawMin >= 0 ? Math.max(0, rawMin - span * 0.06) : rawMin - span * 0.06;
  const iw = Math.max(1, w - pad.l - pad.r), ih = height - pad.t - pad.b;
  const x = (i: number) => pad.l + (data.length === 1 ? iw / 2 : (i * iw) / (data.length - 1));
  const y = (v: number) => pad.t + (1 - (v - min) / (max - min || 1)) * ih;
  const line = data.map((p, i) => `${i ? 'L' : 'M'}${x(i)},${y(p.value)}`).join(' ');
  const area = `${line} L${x(data.length - 1)},${height - pad.b} L${x(0)},${height - pad.b} Z`;
  const every = Math.max(1, Math.ceil(data.length / 5));
  const up = data[data.length - 1].value >= data[0].value;
  const stroke = up ? c.amethystBright : c.loss;
  const grid = [max, (max + min) / 2, min];

  const pick = (px: number) => {
    if (data.length < 2) return setHover(0);
    const i = Math.round(((px - pad.l) / iw) * (data.length - 1));
    setHover(Math.min(data.length - 1, Math.max(0, i)));
  };
  const h = hover !== null ? data[hover] : null;

  return (
    <View
      onLayout={(e) => setW(e.nativeEvent.layout.width)}
      style={{ height }}
      onStartShouldSetResponder={() => !compact}
      onMoveShouldSetResponder={() => !compact}
      onResponderGrant={(e) => pick(e.nativeEvent.locationX)}
      onResponderMove={(e) => pick(e.nativeEvent.locationX)}
      onResponderRelease={() => setTimeout(() => setHover(null), 1600)}
      // @ts-expect-error web-only mouse events
      onMouseMove={compact ? undefined : (e: { nativeEvent: { offsetX: number } }) => pick(e.nativeEvent.offsetX)}
      onMouseLeave={compact ? undefined : () => setHover(null)}
      accessibilityLabel={`Chart from ${label(data[0].month)} to ${label(data[data.length - 1].month)}, now ${inr(data[data.length - 1].value)}`}
    >
      {w > 0 && (
        <Animated.View style={{ opacity: shown }}>
        <Svg width={w} height={height}>
          <Defs>
            <LinearGradient id="lc" x1="0" y1="0" x2="0" y2="1">
              <Stop offset="0" stopColor={stroke} stopOpacity={0.22} />
              <Stop offset="1" stopColor={stroke} stopOpacity={0} />
            </LinearGradient>
          </Defs>
          {!compact && grid.map((g, i) => (
            <Line key={i} x1={pad.l} x2={w - pad.r} y1={y(g)} y2={y(g)} stroke={c.lineSubtle} strokeDasharray={i === 2 ? undefined : '3 4'} />
          ))}
          {!compact && grid.map((g, i) => (
            <SvgText key={'t' + i} x={pad.l - 8} y={y(g) + 3.5} fill={c.faint} fontSize={10} fontWeight="700" textAnchor="end">{inrShort(g)}</SvgText>
          ))}
          {data.length > 1 && <Path d={area} fill="url(#lc)" />}
          <Path d={line} stroke={stroke} strokeWidth={2} fill="none" strokeLinejoin="round" />
          {!compact && data.map((p, i) => (i % every === 0 || i === data.length - 1) && (
            <SvgText key={p.month} x={Math.min(w - 20, Math.max(pad.l + 14, x(i)))} y={height - 8} fill={c.faint} fontSize={10} fontWeight="700" textAnchor="middle">{label(p.month)}</SvgText>
          ))}
          {h && hover !== null ? (
            <>
              <Line x1={x(hover)} x2={x(hover)} y1={pad.t} y2={height - pad.b} stroke={c.lineStrong} strokeDasharray="2 3" />
              <Circle cx={x(hover)} cy={y(h.value)} r={4.5} fill={c.obsidian} stroke={stroke} strokeWidth={2} />
            </>
          ) : null}
        </Svg>
        </Animated.View>
      )}
      {h && hover !== null ? (
        <View pointerEvents="none" style={{ position: 'absolute', top: 4, left: Math.min(Math.max(pad.l, x(hover) - 60), Math.max(pad.l, w - 128)), width: 120, backgroundColor: c.elevated, borderRadius: 8, borderWidth: 0, borderColor: c.line, padding: 8 }}>
          <Text style={{ color: c.faint, fontSize: 11 }}>{label(h.month)}</Text>
          <Text style={[{ color: c.ink, fontWeight: '800', fontSize: 13.5 }, num]}>{inr(h.value)}</Text>
        </View>
      ) : null}
    </View>
  );
}
