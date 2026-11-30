import { router } from 'expo-router';
import { useState } from 'react';
import { Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import Svg, { Circle, Path } from 'react-native-svg';
import { c, r, s, type } from '../theme';
import { PremiumBadge } from './PremiumBadge';

const SearchIcon = () => (
  <Svg width={24} height={24} viewBox="0 0 24 24" fill="none" stroke={c.ink} strokeWidth={2}>
    <Circle cx={11} cy={11} r={7} /><Path d="M20 20l-3.5-3.5" strokeLinecap="round" />
  </Svg>
);
const BellIcon = () => (
  <Svg width={24} height={24} viewBox="0 0 24 24" fill="none" stroke={c.ink} strokeWidth={2} strokeLinejoin="round">
    <Path d="M6 16V11a6 6 0 1112 0v5l1.5 2h-15L6 16z" /><Path d="M10 20.5a2 2 0 004 0" strokeLinecap="round" />
  </Svg>
);
const BackIcon = () => (
  <Svg width={24} height={24} viewBox="0 0 24 24" fill="none" stroke={c.ink} strokeWidth={2} strokeLinecap="round">
    <Path d="M15 5l-7 7 7 7" />
  </Svg>
);

/**
 * Home header:  [search]        DEDRO ▾        [bell]
 * Inner pages:  [back]          DEDRO          [premium crown]
 * The wordmark sits in an absolutely-centred layer, so side icons never push it off-centre.
 */
export function Header({ variant = 'home', title }: { variant?: 'home' | 'inner'; title?: string }) {
  const [menu, setMenu] = useState(false);
  return (
    <View>
      <View style={st.bar}>
        <View style={st.center} pointerEvents="box-none">
          {variant === 'home' ? (
            <Pressable onPress={() => setMenu(true)} style={st.brandBtn} accessibilityLabel="DEDRO menu">
              <Text style={type.brand}>DEDRO</Text><Text style={st.caret}>▾</Text>
            </Pressable>
          ) : (
            <Text style={type.brand}>DEDRO</Text>
          )}
        </View>
        {variant === 'home' ? (
          <>
            <Pressable hitSlop={10} style={st.icon} onPress={() => router.push('/search')} accessibilityLabel="Search"><SearchIcon /></Pressable>
            <Pressable hitSlop={10} style={st.icon} onPress={() => router.push('/notifications')} accessibilityLabel="Notifications"><BellIcon /></Pressable>
          </>
        ) : (
          <>
            <Pressable hitSlop={10} style={st.icon} onPress={() => (router.canGoBack() ? router.back() : router.replace('/'))} accessibilityLabel="Back"><BackIcon /></Pressable>
            <PremiumBadge />
          </>
        )}
      </View>
      {title ? <Text style={st.title}>{title}</Text> : null}

      <Modal transparent visible={menu} animationType="fade" onRequestClose={() => setMenu(false)}>
        <Pressable style={st.scrim} onPress={() => setMenu(false)}>
          <View style={st.menu}>
            <Pressable style={st.menuItem} onPress={() => { setMenu(false); router.push('/ai'); }}>
              <Text style={{ color: c.ink, fontWeight: '700' }}>✦  AI Mode</Text>
              <Text style={{ color: c.muted, fontSize: 12 }}>Ask about companies, startups and investing basics</Text>
            </Pressable>
          </View>
        </Pressable>
      </Modal>
    </View>
  );
}

const st = StyleSheet.create({
  bar: { height: 56, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: s(4) },
  center: { ...StyleSheet.absoluteFillObject, alignItems: 'center', justifyContent: 'center' },
  brandBtn: { flexDirection: 'row', alignItems: 'center', gap: 4, padding: 8 },
  caret: { color: c.amethystBright, fontSize: 14 },
  icon: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  title: { color: c.ink, fontSize: 24, fontWeight: '800', paddingHorizontal: s(4), paddingBottom: s(2) },
  scrim: { flex: 1, backgroundColor: 'rgba(0,0,0,0.45)', alignItems: 'center', paddingTop: 100 },
  menu: { backgroundColor: c.surface2, borderRadius: r.md, borderWidth: 1, borderColor: c.line, width: 280, padding: 6 },
  menuItem: { padding: s(3), borderRadius: r.sm, gap: 2 },
});
