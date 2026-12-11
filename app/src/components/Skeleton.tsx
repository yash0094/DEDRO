import { useEffect, useRef } from 'react';
import { Animated, View } from 'react-native';
import { c } from '../theme';

/** Grey placeholder shaped like a post card, shown while the feed loads (feels faster than a spinner). */
export function PostSkeleton() {
  const o = useRef(new Animated.Value(0.45)).current;
  useEffect(() => {
    const loop = Animated.loop(Animated.sequence([
      Animated.timing(o, { toValue: 1, duration: 700, useNativeDriver: true }),
      Animated.timing(o, { toValue: 0.45, duration: 700, useNativeDriver: true }),
    ]));
    loop.start();
    return () => loop.stop();
  }, [o]);
  const bar = (w: string | number, h = 12) => <View style={{ width: w as number, height: h, borderRadius: 6, backgroundColor: c.surface2 }} />;
  return (
    <Animated.View style={{ opacity: o, backgroundColor: c.surface, borderRadius: 16, borderWidth: 1, borderColor: c.line, padding: 14, gap: 10 }}>
      <View style={{ flexDirection: 'row', gap: 10, alignItems: 'center' }}>
        <View style={{ width: 36, height: 36, borderRadius: 18, backgroundColor: c.surface2 }} />
        <View style={{ gap: 6 }}>{bar(120)}{bar(80, 10)}</View>
      </View>
      <View style={{ width: '100%', aspectRatio: 4 / 3, borderRadius: 12, backgroundColor: c.surface2 }} />
      {bar('90%')}
      {bar('60%')}
    </Animated.View>
  );
}
