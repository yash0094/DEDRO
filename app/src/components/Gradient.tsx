import { useId, type ReactNode } from 'react';
import { View, type ViewStyle } from 'react-native';
import Svg, { Circle, Defs, LinearGradient, Rect, Stop } from 'react-native-svg';

/** A card with a diagonal colour gradient and soft decorative circles, drawn with SVG (no extra packages). */
export function GradientCard({ colors, children, style, radius = 24 }: { colors: [string, string, string?]; children: ReactNode; style?: ViewStyle; radius?: number }) {
  const id = useId().replace(/:/g, '');
  return (
    <View style={[{ borderRadius: radius, overflow: 'hidden' }, style]}>
      <Svg style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 }} width="100%" height="100%" preserveAspectRatio="none" viewBox="0 0 100 100">
        <Defs>
          <LinearGradient id={id} x1="0" y1="0" x2="1" y2="1">
            <Stop offset="0" stopColor={colors[0]} />
            {colors[2] ? <Stop offset="0.55" stopColor={colors[1]} /> : null}
            <Stop offset="1" stopColor={colors[2] ?? colors[1]} />
          </LinearGradient>
        </Defs>
        <Rect x="0" y="0" width="100" height="100" fill={`url(#${id})`} />
        <Circle cx="92" cy="8" r="34" fill="#FFFFFF" opacity={0.08} />
        <Circle cx="105" cy="60" r="26" fill="#FFFFFF" opacity={0.06} />
        <Circle cx="-5" cy="105" r="30" fill="#000000" opacity={0.12} />
      </Svg>
      {children}
    </View>
  );
}
