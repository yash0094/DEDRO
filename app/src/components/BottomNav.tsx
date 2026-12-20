import type { BottomTabBarProps } from '@react-navigation/bottom-tabs';
import { router } from 'expo-router';
import { Fragment, useState } from 'react';
import { Animated, Platform, Pressable, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { modeLabel, useMode } from '../lib/mode';
import { navHidden, showNav } from '../lib/navbar';
import { bp, c, r, sp } from '../theme';
import { Glyph } from './icons';
import { Sheet } from './kit';

const ICON: Record<string, string> = { portfolio: 'pie', index: 'home', hub: 'compass', profile: 'user' };
const LABELS = (founder: boolean): Record<string, string> => ({ portfolio: 'Portfolio', hub: founder ? 'Business' : 'Discover', index: 'Home', profile: 'Profile' });
// Investor keeps the Portfolio tab. The others get a fourth button instead: Inbox for founders, Wallet for users.
const EXTRA: Partial<Record<'user' | 'investor' | 'founder', [string, string, string]>> = { founder: ['Inbox', 'chat', '/messages'], user: ['Wallet', 'wallet', '/portfolio?view=wallet'] };

// The centre "+" opens these. Each one opens the page where that action is done.
const QUICK: Record<'user' | 'investor' | 'founder', [string, string, string][]> = {
  user: [['Find a job', 'brief', '/careers'], ['Events', 'cal', '/events'], ['Add funds', 'wallet', '/portfolio?view=wallet&do=add'],
    ['New post', 'pencil', '/compose'], ['Ask AI', 'spark', '/ai'], ['Find people', 'users', '/network']],
  investor: [['Add funds', 'wallet', '/portfolio?view=wallet&do=add'], ['Track a deal', 'target', '/deals'], ['Company updates', 'mail', '/updates'],
    ['New post', 'pencil', '/compose'], ['Ask AI', 'spark', '/ai'], ['Find companies', 'compass', '/businesses']],
  founder: [['Investor update', 'mail', '/updates'], ['Income or expense', 'coins', '/books'], ['Customer', 'users', '/crm'],
    ['Task', 'list', '/work'], ['Document', 'folder', '/documents'], ['New post', 'pencil', '/compose'], ['Ask AI', 'spark', '/ai'], ['Hire', 'brief', '/employer']],
};

/** Floating bottom bar with a centre "+" for quick actions. Slides away on scroll down, back on scroll up. */
export function BottomNav({ state, navigation }: BottomTabBarProps) {
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const mode = useMode();
  const founder = mode === 'founder';
  const labels = LABELS(founder);
  const [quick, setQuick] = useState(false);
  if (Platform.OS === 'web' && width >= bp.desktop) return null; // the desktop sidebar takes over
  const extra = EXTRA[mode];
  const routes = state.routes.filter((rt) => !(extra && rt.name === 'portfolio')); // Portfolio tab is for investors
  // Investor: Portfolio, Home, +, Discover, Profile. Founder: Home, Business, +, Inbox, Profile. User: Home, Discover, +, Wallet, Profile.
  const mid = routes.findIndex((rt) => rt.name === (extra ? 'hub' : 'index'));
  const go = (href: string) => { setQuick(false); router.push(href as never); };
  return (
    <>
      <Animated.View pointerEvents="box-none"
        style={[st.wrap, { bottom: Math.max(insets.bottom, 8) + 4, transform: [{ translateY: navHidden.interpolate({ inputRange: [0, 1], outputRange: [0, 140] }) }] }]}>
        <View style={st.bar}>
          {routes.map((route, k) => {
            const i = state.routes.indexOf(route);
            const on = state.index === i;
            return (
              <Fragment key={route.key}>
                <Pressable accessibilityRole="tab" accessibilityState={{ selected: on }} accessibilityLabel={labels[route.name]}
                  onPress={() => {
                    showNav();
                    const e = navigation.emit({ type: 'tabPress', target: route.key, canPreventDefault: true });
                    if (!on && !e.defaultPrevented) navigation.navigate(route.name);
                  }}
                  style={st.item}>
                  <Glyph name={ICON[route.name] ?? 'grid'} size={21} color={on ? c.amethystBright : c.faint} sw={on ? 2.1 : 1.8} />
                  <Text numberOfLines={1} style={[st.label, on && { color: c.ink }]}>{labels[route.name]}</Text>
                </Pressable>
                {k === mid ? (
                  <Pressable onPress={() => setQuick(true)} accessibilityRole="button" accessibilityLabel="Quick actions" style={st.plusWrap}>
                    <View style={st.plus}><Glyph name="plus" size={24} color={c.obsidian} sw={2.4} /></View>
                  </Pressable>
                ) : null}
                {extra && k === mid ? (
                  <Pressable onPress={() => router.push(extra[2] as never)} accessibilityRole="button" accessibilityLabel={extra[0]} style={st.item}>
                    <Glyph name={extra[1]} size={21} color={c.faint} />
                    <Text numberOfLines={1} style={st.label}>{extra[0]}</Text>
                  </Pressable>
                ) : null}
              </Fragment>
            );
          })}
        </View>
      </Animated.View>
      <Sheet open={quick} onClose={() => setQuick(false)} title="Quick actions" subtitle={`${modeLabel(mode)} view`}>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: sp.sm }}>
          {QUICK[mode].map(([l, ic, h]) => (
            <Pressable key={l} onPress={() => go(h)} accessibilityRole="button" accessibilityLabel={l}
              style={({ pressed }) => ({ width: '31%', flexGrow: 1, minHeight: 86, borderRadius: r.md, backgroundColor: pressed ? c.elevated : c.surface, alignItems: 'center', justifyContent: 'center', gap: 8, padding: 8 })}>
              <View style={{ width: 38, height: 38, borderRadius: 12, backgroundColor: c.active, alignItems: 'center', justifyContent: 'center' }}>
                <Glyph name={ic} size={20} color={c.amethystBright} />
              </View>
              <Text style={{ color: c.ink, fontSize: 12, fontWeight: '700', textAlign: 'center' }} numberOfLines={2}>{l}</Text>
            </Pressable>
          ))}
        </View>
      </Sheet>
    </>
  );
}

const st = StyleSheet.create({
  wrap: { position: 'absolute', left: 0, right: 0, alignItems: 'center' },
  bar: {
    flexDirection: 'row', alignItems: 'center', backgroundColor: 'rgba(10,17,36,0.97)', borderRadius: 26,
    paddingHorizontal: 6, paddingVertical: 6, width: '92%', maxWidth: 420, elevation: 12, shadowColor: '#000', shadowOpacity: 0.55, shadowRadius: 20, shadowOffset: { width: 0, height: 8 },
  },
  item: { flex: 1, minHeight: 48, alignItems: 'center', justifyContent: 'center', gap: 3 },
  label: { fontSize: 10.5, color: c.faint, fontWeight: '700' },
  plusWrap: { width: 64, alignItems: 'center', justifyContent: 'center' },
  plus: { width: 50, height: 50, borderRadius: 25, backgroundColor: c.amethyst, alignItems: 'center', justifyContent: 'center', marginTop: -22,
    shadowColor: c.amethyst, shadowOpacity: 0.6, shadowRadius: 14, shadowOffset: { width: 0, height: 4 }, elevation: 10 },
});
