import { useState } from 'react';
import { Text, View } from 'react-native';
import Svg, { Defs, LinearGradient, Line, Path, Stop, Text as SvgText } from 'react-native-svg';
import { c } from '../theme';
import { inr, type Point } from '../lib/calc';

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const label = (m: string) => MONTHS[Number(m.slice(5, 7)) - 1] + ' ' + m.slice(2, 4);

/** Stock-market style line: y = money in ₹, x = months. Empty data draws a flat ₹0 line. */
export function LineChart({ points, height = 260 }: { points: Point[]; height?: number }) {
  const [w, setW] = useState(0);
  const pad = { l: 8, r: 8, t: 16, b: 26 };
  const data = points.length ? points : [{ month: new Date().toISOString().slice(0, 7), value: 0 }];
  const max = Math.max(...data.map((p) => p.value), 1);
  const min = Math.min(...data.map((p) => p.value), 0);
  const x = (i: number) => pad.l + (data.length === 1 ? (w - pad.l - pad.r) / 2 : (i * (w - pad.l - pad.r)) / (data.length - 1));
  const y = (v: number) => pad.t + (1 - (v - min) / (max - min || 1)) * (height - pad.t - pad.b);
  const line = data.map((p, i) => `${i ? 'L' : 'M'}${x(i)},${y(p.value)}`).join(' ');
  const area = `${line} L${x(data.length - 1)},${height - pad.b} L${x(0)},${height - pad.b} Z`;
  const every = Math.max(1, Math.ceil(data.length / 5));

  return (
    <View onLayout={(e) => setW(e.nativeEvent.layout.width)} style={{ height }}>
      {w > 0 && (
        <Svg width={w} height={height}>
          <Defs>
            <LinearGradient id="g" x1="0" y1="0" x2="0" y2="1">
              <Stop offset="0" stopColor={c.amethyst} stopOpacity={0.45} />
              <Stop offset="1" stopColor={c.amethyst} stopOpacity={0} />
            </LinearGradient>
          </Defs>
          <Line x1={pad.l} x2={w - pad.r} y1={height - pad.b} y2={height - pad.b} stroke={c.line} />
          {data.length > 1 && <Path d={area} fill="url(#g)" />}
          <Path d={line} stroke={c.amethystBright} strokeWidth={2.5} fill="none" />
          {data.map((p, i) => (i % every === 0 || i === data.length - 1) && (
            <SvgText key={p.month} x={x(i)} y={height - 8} fill={c.muted} fontSize={10} textAnchor="middle">{label(p.month)}</SvgText>
          ))}
        </Svg>
      )}
      <Text style={{ position: 'absolute', top: 0, left: 8, color: c.muted, fontSize: 10 }}>{inr(max)}</Text>
    </View>
  );
}
