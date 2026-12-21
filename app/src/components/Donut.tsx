import { Text, View } from 'react-native';
import Svg, { Circle, G } from 'react-native-svg';
import { donut } from '../lib/vault';
import { c, num, sp } from '../theme';

const COLORS = ['#20D1FF', '#2070FF', '#2EE0C8', '#C5D0DC', '#F2C46B', '#FF7A7A'];

/** Asset allocation: a ring plus a legend with the percentage of each slice. Real values only. */
export function Donut({ items, size = 124, hide, fmt }: { items: { name: string; value: number }[]; size?: number; hide?: boolean; fmt: (n: number) => string }) {
  const slices = donut(items, 5);
  const R = size / 2 - 12, C = 2 * Math.PI * R;
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: sp.lg, flexWrap: 'wrap' }} accessibilityLabel={`Allocation: ${slices.map((s) => `${s.name} ${s.pct}%`).join(', ')}`}>
      <Svg width={size} height={size}>
        <G rotation={-90} origin={`${size / 2}, ${size / 2}`}>
          <Circle cx={size / 2} cy={size / 2} r={R} stroke={c.surface2} strokeWidth={18} fill="none" />
          {slices.map((s, i) => (
            <Circle key={s.name} cx={size / 2} cy={size / 2} r={R} stroke={COLORS[i % COLORS.length]} strokeWidth={18} fill="none"
              strokeDasharray={`${Math.max(0, (s.sweep / 360) * C - (slices.length > 1 ? 2 : 0))} ${C}`} strokeDashoffset={-(s.start / 360) * C} />
          ))}
        </G>
      </Svg>
      <View style={{ flex: 1, minWidth: 150, gap: 8 }}>
        {slices.map((s, i) => (
          <View key={s.name} style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
            <View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: COLORS[i % COLORS.length] }} />
            <Text style={{ color: c.ink, flex: 1, fontSize: 13 }} numberOfLines={1}>{s.name}</Text>
            <Text style={[{ color: c.muted, fontSize: 12.5, fontWeight: '700' }, num]}>{s.pct}%</Text>
            <Text style={[{ color: c.faint, fontSize: 12, minWidth: 62, textAlign: 'right' }, num]}>{hide ? '••••' : fmt(s.value)}</Text>
          </View>
        ))}
      </View>
    </View>
  );
}
