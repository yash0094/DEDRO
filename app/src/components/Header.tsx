import { router } from 'expo-router';
import { Image } from 'react-native';
import { useState } from 'react';
import { Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import Svg, { Circle, Path } from 'react-native-svg';
import { c, r, s, type } from '../theme';
import { PremiumBadge } from './PremiumBadge';

const SearchIcon = () => (
  <Svg width={21} height={21} viewBox="0 0 24 24" fill="none" stroke={c.ink} strokeWidth={2}>
    <Circle cx={11} cy={11} r={7} /><Path d="M20 20l-3.5-3.5" strokeLinecap="round" />
  </Svg>
);
const GridIcon = () => (
  <Svg width={22} height={22} viewBox="0 0 24 24" fill="none" stroke={c.ink} strokeWidth={2} strokeLinejoin="round">
    <Path d="M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM14 14h6v6h-6z" />
  </Svg>
);
const BellIcon = () => (
  <Svg width={24} height={24} viewBox="0 0 24 24" fill="none" stroke={c.ink} strokeWidth={2} strokeLinejoin="round">
    <Path d="M6 16V11a6 6 0 1112 0v5l1.5 2h-15L6 16z" /><Path d="M10 20.5a2 2 0 004 0" strokeLinecap="round" />
  </Svg>
);

/**
 * Home header:   [search]      DEDRO ▾      [bell]      (the DEDRO name appears only here)
 * Inner pages:   page title on the left, premium crown on the right (crown only on Work & Earn and Community,
 *                and only for premium users). No back arrow: use the phone's back gesture or button.
 */
export function Header({ variant = 'home', title, crown = false }: { variant?: 'home' | 'inner'; title?: string; crown?: boolean }) {
  const [menu, setMenu] = useState(false);
  if (variant === 'inner') {
    return (
      <View style={st.innerBar}>
        <Text numberOfLines={1} style={st.title}>{title ?? ''}</Text>
        {crown ? <PremiumBadge /> : null}
      </View>
    );
  }
  return (
    <View>
      <View style={[st.bar, { backgroundColor: c.midnight, borderBottomWidth: 1, borderBottomColor: c.lineSubtle }]}>
        <Pressable onPress={() => setMenu(true)} style={{ flexDirection: 'row', alignItems: 'center', gap: 9 }} accessibilityLabel="DEDRO menu">
          <View style={{ width: 30, height: 30, borderRadius: 9, borderWidth: 1.5, borderColor: c.amethyst, backgroundColor: c.surface, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' }}>
            <Image source={require('../../assets/logo-d.png')} style={{ width: 22, height: 22 }} resizeMode="contain" />
          </View>
          <Text style={type.brand}>DEDRO</Text>
        </Pressable>
        <View style={{ flexDirection: 'row' }}>
          <Pressable hitSlop={8} style={st.icon} onPress={() => router.push('/search')} accessibilityLabel="Search"><SearchIcon /></Pressable>
          <Pressable hitSlop={8} style={st.icon} onPress={() => router.push('/ai')} accessibilityLabel="Ask AI"><Text style={{ color: c.amethystBright, fontSize: 20 }}>✦</Text></Pressable>
          <Pressable hitSlop={8} style={st.icon} onPress={() => router.push('/notifications')} accessibilityLabel="Notifications and messages"><BellIcon /></Pressable>
          <Pressable hitSlop={8} style={st.icon} onPress={() => router.push('/services')} accessibilityLabel="All services"><GridIcon /></Pressable>
        </View>
      </View>

      <Modal transparent visible={menu} animationType="fade" onRequestClose={() => setMenu(false)}>
        <Pressable style={st.scrim} onPress={() => setMenu(false)}>
          <View style={st.menu}>
            <Pressable style={st.menuItem} onPress={() => { setMenu(false); router.push('/nearby'); }}>
              <Text style={{ color: c.ink, fontWeight: '600' }}>📍  Businesses near me</Text>
              <Text style={{ color: c.muted, fontSize: 11 }}>Verified businesses around you</Text>
            </Pressable>
            <Pressable style={st.menuItem} onPress={() => { setMenu(false); router.push('/ai'); }}>
              <Text style={{ color: c.ink, fontWeight: '600' }}>✦  AI Mode</Text>
              <Text style={{ color: c.muted, fontSize: 11 }}>Ask about companies, startups and investing basics</Text>
            </Pressable>
          </View>
        </Pressable>
      </Modal>
    </View>
  );
}

const st = StyleSheet.create({
  bar: { height: 56, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: s(4) },
  innerBar: { minHeight: 56, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: s(4), gap: s(3) },
  center: { ...StyleSheet.absoluteFillObject, alignItems: 'center', justifyContent: 'center' },
  brandBtn: { flexDirection: 'row', alignItems: 'center', gap: 4, padding: 8 },
  caret: { color: c.amethystBright, fontSize: 13 },
  icon: { width: 38, height: 44, alignItems: 'center', justifyContent: 'center' },
  title: { color: c.ink, fontSize: 22, fontWeight: '700', flex: 1 },
  scrim: { flex: 1, backgroundColor: 'rgba(0,0,0,0.45)', alignItems: 'center', paddingTop: 100 },
  menu: { backgroundColor: c.surface2, borderRadius: r.md, borderWidth: 1, borderColor: c.line, width: 280, padding: 6 },
  menuItem: { padding: s(3), borderRadius: r.sm, gap: 2 },
});
