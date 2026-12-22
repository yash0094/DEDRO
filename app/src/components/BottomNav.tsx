import type { BottomTabBarProps } from '@react-navigation/bottom-tabs';
import { Animated, Platform, Pressable, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useEffect } from 'react';
import { rememberTab, useMode } from '../lib/mode';
import { navHidden, showNav } from '../lib/navbar';
import { activeTab, TABS } from '../lib/tabs';
import { bp, c } from '../theme';
import { Glyph } from './icons';
import { tick } from '../lib/haptics';


/** Floating bottom bar. Slides away on scroll down, back on scroll up. */
export function BottomNav({ state, navigation }: BottomTabBarProps) {
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const mode = useMode();
  const raw = state.routes[state.index]?.name ?? '';
  const current = activeTab(mode, raw);
  // Each environment remembers its last tab, so switching back returns you there.
  useEffect(() => { if (current) rememberTab(mode, current); }, [mode, current]);
  if (Platform.OS === 'web' && width >= bp.desktop) return null; // the desktop sidebar takes over
  return (
    <Animated.View pointerEvents="box-none"
      style={[st.wrap, { bottom: Math.max(insets.bottom, 8) + 4, transform: [{ translateY: navHidden.interpolate({ inputRange: [0, 1], outputRange: [0, 140] }) }] }]}>
      <View style={st.bar}>
        {TABS[mode].map(([name, label, icon]) => {
          const route = state.routes.find((r) => r.name === name);
          if (!route) return null;
          const on = current === name;
          return (
            <Pressable key={name} accessibilityRole="tab" accessibilityState={{ selected: on }} accessibilityLabel={label}
              onPress={() => {
                if (!on) tick();
                showNav();
                const e = navigation.emit({ type: 'tabPress', target: route.key, canPreventDefault: true });
                if (!e.defaultPrevented) navigation.navigate(name, name === 'index' ? { tab: undefined } : undefined);
              }}
              style={st.item}>
              <View {...({ dataSet: { dedroNavon: on ? '1' : '0' } } as object)} style={[st.icon, on && { backgroundColor: c.active }]}>
                <Glyph name={icon} size={21} color={on ? c.amethystBright : c.faint} sw={on ? 2.1 : 1.8} />
              </View>
              <Text numberOfLines={1} style={[st.label, on && { color: c.ink }]}>{label}</Text>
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
    flexDirection: 'row', alignItems: 'center', backgroundColor: 'rgba(16,19,25,0.97)', borderRadius: 24,
    paddingHorizontal: 4, paddingVertical: 6, width: '94%', maxWidth: 440, elevation: 12, shadowColor: '#000', shadowOpacity: 0.55, shadowRadius: 20, shadowOffset: { width: 0, height: 8 },
  },
  item: { flex: 1, minHeight: 52, minWidth: 64, alignItems: 'center', justifyContent: 'center', gap: 2 },
  icon: { width: 44, height: 30, borderRadius: 15, alignItems: 'center', justifyContent: 'center' },
  label: { fontSize: 10.5, color: c.faint, fontWeight: '800', letterSpacing: 0.8 },
});
