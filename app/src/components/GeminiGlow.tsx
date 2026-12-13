import { useEffect, useRef, useState } from 'react';
import { Animated, Easing, View, type ViewStyle } from 'react-native';
import Svg, { Defs, LinearGradient, Rect, Stop } from 'react-native-svg';

const COLORS = ['#4285F4', '#9B72CB', '#D96570', '#9B72CB', '#4285F4'];

/** A moving Gemini-style colour glow (blue, purple, pink) that slides across a bar. Light and purely visual. */
export function GeminiGlow({ height = 3, glow = false, style }: { height?: number; glow?: boolean; style?: ViewStyle }) {
  const x = useRef(new Animated.Value(0)).current;
  const [w, setW] = useState(0);
  useEffect(() => {
    if (!w) return;
    x.setValue(0);
    const loop = Animated.loop(Animated.timing(x, { toValue: -w, duration: 2600, easing: Easing.linear, useNativeDriver: true }));
    loop.start();
    return () => loop.stop();
  }, [w, x]);
  return (
    <View onLayout={(e) => setW(e.nativeEvent.layout.width)} style={[{ height, overflow: 'hidden', borderRadius: height }, style]} pointerEvents="none">
      {w ? (
        <Animated.View style={{ width: w * 2, height, transform: [{ translateX: x }], opacity: glow ? 1 : 0.9 }}>
          <Svg width="100%" height="100%" preserveAspectRatio="none" viewBox="0 0 100 10">
            <Defs>
              <LinearGradient id="gg" x1="0" y1="0" x2="1" y2="0">
                {COLORS.map((col, i) => <Stop key={i} offset={i / (COLORS.length - 1)} stopColor={col} />)}
              </LinearGradient>
            </Defs>
            <Rect x="0" y="0" width="100" height="10" fill="url(#gg)" />
          </Svg>
        </Animated.View>
      ) : null}
    </View>
  );
}
