import type { BottomTabBarProps } from '@react-navigation/bottom-tabs';
import { Animated, Platform, Pressable, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { navHidden, showNav } from '../lib/navbar';
import { bp, c } from '../theme';
import { Glyph } from './icons';

/** The four destinations, in this exact order, the same in every view. CORE (home) gets the raised centre treatment. Everything else is under More (top right). */
export const PRIMARY: [string, string, string][] = [['portfolio', 'VAULT', 'wallet'], ['circle', 'CIRCLE', 'users'], ['index', 'CORE', 'compass'], ['profile', 'CREDO', 'user']];
/** Screens that are not in the bar light up the destination they belong to. */
const BELONGS: Record<string, string> = { events: 'circle', ideas: 'index', hub: 'index' };

/** Floating bottom bar. Slides away on scroll down, back on scroll up. */
export function BottomNav({ state, navigation }: BottomTabBarProps) {
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  if (Platform.OS === 'web' && width >= bp.desktop) return null; // the desktop sidebar takes over
  const raw = state.routes[state.index]?.name ?? '';
  const current = BELONGS[raw] ?? raw;
  return (
    <Animated.View pointerEvents="box-none"
      style={[st.wrap, { bottom: Math.max(insets.bottom, 8) + 4, transform: [{ translateY: navHidden.interpolate({ inputRange: [0, 1], outputRange: [0, 140] }) }] }]}>
      <View style={st.bar}>
        {PRIMARY.map(([name, label, icon]) => {
          const core = name === 'index';
          const route = state.routes.find((r) => r.name === name);
          if (!route) return null;
          const on = current === name;
          return (
            <Pressable key={name} accessibilityRole="tab" accessibilityState={{ selected: on }} accessibilityLabel={label}
              onPress={() => {
                showNav();
                const e = navigation.emit({ type: 'tabPress', target: route.key, canPreventDefault: true });
                if (!e.defaultPrevented) navigation.navigate(name, name === 'index' ? { tab: undefined } : undefined);
              }}
              style={st.item}>
              <View style={[st.icon, on && { backgroundColor: c.active }, core && st.core, core && on && { backgroundColor: c.amethyst }]}>
                <Glyph name={icon} size={core ? 24 : 21} color={core ? (on ? c.obsidian : c.amethystBright) : on ? c.amethystBright : c.faint} sw={on ? 2.1 : 1.8} />
              </View>
              <Text numberOfLines={1} style={[st.label, on && { color: c.ink }, core && { marginTop: -2 }]}>{label}</Text>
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
    flexDirection: 'row', alignItems: 'center', backgroundColor: 'rgba(10,17,36,0.97)', borderRadius: 24,
    paddingHorizontal: 4, paddingVertical: 6, width: '94%', maxWidth: 440, elevation: 12, shadowColor: '#000', shadowOpacity: 0.55, shadowRadius: 20, shadowOffset: { width: 0, height: 8 },
  },
  item: { flex: 1, minHeight: 52, minWidth: 64, alignItems: 'center', justifyContent: 'center', gap: 2 },
  icon: { width: 44, height: 30, borderRadius: 15, alignItems: 'center', justifyContent: 'center' },
  core: { width: 56, height: 56, borderRadius: 28, marginTop: -26, backgroundColor: c.elevated, borderWidth: 3, borderColor: 'rgba(10,17,36,0.97)' },
  label: { fontSize: 10.5, color: c.faint, fontWeight: '800', letterSpacing: 0.8 },
});
