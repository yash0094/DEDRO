import type { JSX } from 'react';
import type { BottomTabBarProps } from '@react-navigation/bottom-tabs';
import { Animated, Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Circle, Path } from 'react-native-svg';
import { navHidden, showNav } from '../lib/navbar';
import { c, r } from '../theme';

const stroke = (on: boolean) => ({ stroke: on ? c.ink : c.muted, strokeWidth: 2, fill: 'none', strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const });

const ICONS: Record<string, (on: boolean) => JSX.Element> = {
  index: (on) => <Svg width={22} height={22} viewBox="0 0 24 24"><Path d="M4 11l8-7 8 7v9H4z M10 20v-5h4v5" {...stroke(on)} /></Svg>,
  portfolio: (on) => <Svg width={22} height={22} viewBox="0 0 24 24"><Path d="M4 18l5-6 4 3 7-9" {...stroke(on)} /></Svg>,
  profile: (on) => <Svg width={22} height={22} viewBox="0 0 24 24"><Circle cx={12} cy={8} r={4} {...stroke(on)} /><Path d="M4 20c1.5-4 4.5-6 8-6s6.5 2 8 6" {...stroke(on)} /></Svg>,
};

const LABELS: Record<string, string> = {
  index: 'Home', portfolio: 'Portfolio', profile: 'Profile',
};

/** Floating bottom bar: Home, Portfolio, Profile. Slides away on scroll down and back on scroll up. */
export function BottomNav({ state, navigation }: BottomTabBarProps) {
  const insets = useSafeAreaInsets();
  return (
    <Animated.View
      pointerEvents="box-none"
      style={[st.wrap, { bottom: Math.max(insets.bottom, 10) + 6, transform: [{ translateY: navHidden.interpolate({ inputRange: [0, 1], outputRange: [0, 140] }) }] }]}
    >
      <View style={st.bar}>
        {state.routes.map((route, i) => {
          const on = state.index === i;
          return (
            <Pressable
              key={route.key}
              accessibilityRole="tab"
              accessibilityState={{ selected: on }}
              accessibilityLabel={LABELS[route.name]}
              onPress={() => {
                showNav();
                const e = navigation.emit({ type: 'tabPress', target: route.key, canPreventDefault: true });
                if (!on && !e.defaultPrevented) navigation.navigate(route.name);
              }}
              style={[st.item, on && st.itemOn]}
            >
              {ICONS[route.name]?.(on)}
              <Text numberOfLines={1} style={[st.label, on && { color: c.ink }]}>{LABELS[route.name]}</Text>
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
    flexDirection: 'row', backgroundColor: 'rgba(21,18,29,0.96)', borderRadius: r.pill, borderWidth: 1, borderColor: c.line,
    padding: 6, width: '92%', maxWidth: 460, elevation: 12, shadowColor: '#000', shadowOpacity: 0.5, shadowRadius: 16, shadowOffset: { width: 0, height: 6 },
  },
  item: { flex: 1, minHeight: 52, borderRadius: r.pill, alignItems: 'center', justifyContent: 'center', gap: 2, paddingHorizontal: 2 },
  itemOn: { backgroundColor: c.amethystDeep },
  label: { fontSize: 10.5, color: c.muted, fontWeight: '600' },
});
