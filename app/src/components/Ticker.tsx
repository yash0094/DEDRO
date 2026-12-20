import { useEffect, useRef, useState } from 'react';
import { Animated, Easing, Pressable, Text, View } from 'react-native';
import { router } from 'expo-router';
import { ASSETS, quote } from '../lib/market';
import { motion } from '../lib/prefs';
import { c, num } from '../theme';

/** Scrolling strip of simulated prices that update every few seconds. Not live market data. */
export function Ticker() {
  const [now, setNow] = useState(Date.now());
  const x = useRef(new Animated.Value(0)).current;
  useEffect(() => { const t = setInterval(() => setNow(Date.now()), 3000); return () => clearInterval(t); }, []);
  useEffect(() => {
    if (motion.reduced) return;
    const loop = Animated.loop(Animated.timing(x, { toValue: -900, duration: 36000, easing: Easing.linear, useNativeDriver: true }));
    loop.start();
    return () => loop.stop();
  }, [x]);
  const row = (k: string) => (
    <View key={k} style={{ flexDirection: 'row', gap: 20, paddingRight: 20 }}>
      {ASSETS.slice(0, 10).map((a) => {
        const q = quote(a.symbol, now);
        return (
          <View key={a.symbol} style={{ flexDirection: 'row', gap: 6 }}>
            <Text style={{ color: c.faint, fontSize: 12, fontWeight: '700' }}>{a.symbol}</Text>
            <Text style={[{ color: c.ink, fontSize: 12 }, num]}>{q.price.toLocaleString('en-IN', { maximumFractionDigits: 1 })}</Text>
            <Text style={[{ color: q.change >= 0 ? c.gain : c.loss, fontSize: 12 }, num]}>{q.change >= 0 ? '+' : ''}{q.pct.toFixed(2)}%</Text>
          </View>
        );
      })}
    </View>
  );
  return (
    <Pressable onPress={() => router.push('/markets')} accessibilityRole="button" accessibilityLabel="Simulated markets"
      style={{ flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: c.surface, borderRadius: 12, borderWidth: 0, borderColor: c.lineSubtle, paddingHorizontal: 12, paddingVertical: 9, overflow: 'hidden' }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>
        <View style={{ width: 6, height: 6, borderRadius: 3, backgroundColor: c.caution }} />
        <Text style={{ color: c.faint, fontSize: 11.5 }}>Simulated</Text>
      </View>
      <View style={{ flex: 1, overflow: 'hidden' }}>
        <Animated.View style={{ flexDirection: 'row', transform: [{ translateX: x }], width: 4000 }}>{row('a')}{row('b')}{row('c')}</Animated.View>
      </View>
    </Pressable>
  );
}
