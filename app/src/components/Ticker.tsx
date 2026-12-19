import { useEffect, useRef } from 'react';
import { Animated, Easing, Text, View } from 'react-native';
import { c } from '../theme';

const ITEMS: [string, string, number][] = [
  ['DL50', '24,843.5', 0.51], ['DMC', '9,120.4', -0.18], ['DCLX', '741.7', 0.99], ['DVI', '1,282.1', 0.23], ['DGTX', '8,914.7', -0.24], ['NSTR', '412.9', 1.03],
];

/** Scrolling strip of simulated index prices. Not live data. */
export function Ticker() {
  const x = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    const loop = Animated.loop(Animated.timing(x, { toValue: -520, duration: 22000, easing: Easing.linear, useNativeDriver: true }));
    loop.start();
    return () => loop.stop();
  }, [x]);
  const row = (k: string) => (
    <View key={k} style={{ flexDirection: 'row', gap: 18, paddingRight: 18 }}>
      {ITEMS.map(([n, v, ch]) => (
        <View key={n} style={{ flexDirection: 'row', gap: 6 }}>
          <Text style={{ color: c.faint, fontSize: 12, fontWeight: '700' }}>{n}</Text>
          <Text style={{ color: c.ink, fontSize: 12 }}>{v}</Text>
          <Text style={{ color: ch >= 0 ? c.gain : c.loss, fontSize: 12 }}>{ch >= 0 ? '+' : ''}{ch.toFixed(2)}%</Text>
        </View>
      ))}
    </View>
  );
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: c.surface, borderRadius: 12, borderWidth: 1, borderColor: c.lineSubtle, paddingHorizontal: 12, paddingVertical: 9, overflow: 'hidden' }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>
        <View style={{ width: 6, height: 6, borderRadius: 3, backgroundColor: c.gain }} />
        <Text style={{ color: c.faint, fontSize: 11.5 }}>Simulated</Text>
      </View>
      <View style={{ flex: 1, overflow: 'hidden' }}>
        <Animated.View style={{ flexDirection: 'row', transform: [{ translateX: x }], width: 3000 }}>{row('a')}{row('b')}{row('c')}</Animated.View>
      </View>
    </View>
  );
}
