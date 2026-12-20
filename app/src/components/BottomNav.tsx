import type { JSX } from 'react';
import type { BottomTabBarProps } from '@react-navigation/bottom-tabs';
import { Animated, Platform, Pressable, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Circle, Path } from 'react-native-svg';
import { useMode } from '../lib/mode';
import { navHidden, showNav } from '../lib/navbar';
import { bp, c, r } from '../theme';

const stroke = (on: boolean) => ({ stroke: on ? c.ink : c.faint, strokeWidth: 1.8, fill: 'none', strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const });

const ICONS: Record<string, (on: boolean) => JSX.Element> = {
  portfolio: (on) => <Svg width={20} height={20} viewBox="0 0 24 24"><Circle cx={12} cy={12} r={8} {...stroke(on)} /><Path d="M12 4v8h8" {...stroke(on)} /></Svg>,
  index: (on) => <Svg width={20} height={20} viewBox="0 0 24 24"><Path d="M4 11l8-7 8 7v9h-5v-5h-6v5H4z" {...stroke(on)} /></Svg>,
  hub: (on) => <Svg width={20} height={20} viewBox="0 0 24 24"><Circle cx={11} cy={11} r={6.5} {...stroke(on)} /><Path d="M16 16l4.5 4.5" {...stroke(on)} /></Svg>,
  profile: (on) => <Svg width={20} height={20} viewBox="0 0 24 24"><Circle cx={12} cy={8} r={3.8} {...stroke(on)} /><Path d="M4.5 20c1.4-3.8 4.2-5.6 7.5-5.6s6.1 1.8 7.5 5.6" {...stroke(on)} /></Svg>,
};
const LABELS = (founder: boolean): Record<string, string> => ({ portfolio: 'Portfolio', hub: founder ? 'Business' : 'Discover', index: 'Home', profile: 'Profile' });

/** Floating bottom bar: Portfolio, Home (centre, opens first), Profile. Slides away on scroll down, back on scroll up. */
export function BottomNav({ state, navigation }: BottomTabBarProps) {
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const founder = useMode() === 'founder';
  const labels = LABELS(founder);
  if (Platform.OS === 'web' && width >= bp.desktop) return null; // the desktop sidebar takes over
  return (
    <Animated.View pointerEvents="box-none"
      style={[st.wrap, { bottom: Math.max(insets.bottom, 8) + 4, transform: [{ translateY: navHidden.interpolate({ inputRange: [0, 1], outputRange: [0, 140] }) }] }]}>
      <View style={st.bar}>
        {state.routes.map((route, i) => {
          if (founder && route.name === 'portfolio') return null; // Portfolio is an investor tool
          const on = state.index === i;
          return (
            <Pressable key={route.key} accessibilityRole="tab" accessibilityState={{ selected: on }} accessibilityLabel={labels[route.name]}
              onPress={() => {
                showNav();
                const e = navigation.emit({ type: 'tabPress', target: route.key, canPreventDefault: true });
                if (!on && !e.defaultPrevented) navigation.navigate(route.name);
              }}
              style={[st.item, on && st.itemOn]}>
              {ICONS[route.name]?.(on)}
              <Text numberOfLines={1} style={[st.label, on && { color: c.ink }]}>{labels[route.name]}</Text>
              {on ? <View style={st.dot} /> : null}
            </Pressable>
          );
        })}
      </View>
    </Animated.View>
  );
}

const st = StyleSheet.create({
  wrap: { position: 'absolute', left: 0, right: 0, alignItems: 'center' },
  bar: {
    flexDirection: 'row', backgroundColor: 'rgba(13,20,34,0.96)', borderRadius: r.lg + 2, borderWidth: 0, borderColor: c.line,
    padding: 5, gap: 4, width: '90%', maxWidth: 400, elevation: 12, shadowColor: '#000', shadowOpacity: 0.5, shadowRadius: 18, shadowOffset: { width: 0, height: 8 },
  },
  item: { flex: 1, minHeight: 48, borderRadius: r.md + 2, alignItems: 'center', justifyContent: 'center', gap: 2 },
  itemOn: { backgroundColor: c.active },
  label: { fontSize: 10.5, color: c.faint, fontWeight: '700' },
  dot: { position: 'absolute', bottom: 4, width: 16, height: 2, borderRadius: 1, backgroundColor: c.amethystBright },
});
