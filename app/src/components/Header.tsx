import { router } from 'expo-router';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import Svg, { Circle, Path } from 'react-native-svg';
import { c, MAX_W, sp } from '../theme';
import { LogoMark } from './Logo';
import { PremiumBadge } from './PremiumBadge';
import { SectionTabs } from './SectionTabs';

const ink = { fill: 'none', stroke: c.muted, strokeWidth: 1.8, strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const };
const Icon = {
  search: <Svg width={20} height={20} viewBox="0 0 24 24"><Circle cx={11} cy={11} r={6.5} {...ink} /><Path d="M20 20l-4-4" {...ink} /></Svg>,
  ai: <Svg width={20} height={20} viewBox="0 0 24 24"><Path d="M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8z" {...ink} stroke={c.amethystBright} /><Path d="M18.5 15.5l.8 2.2 2.2.8-2.2.8-.8 2.2-.8-2.2-2.2-.8 2.2-.8z" {...ink} stroke={c.amethystBright} /></Svg>,
  bell: <Svg width={20} height={20} viewBox="0 0 24 24"><Path d="M6 16v-5a6 6 0 1112 0v5l1.5 2h-15z" {...ink} /><Path d="M10 20.5a2 2 0 004 0" {...ink} /></Svg>,
  grid: <Svg width={20} height={20} viewBox="0 0 24 24"><Path d="M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM14 14h6v6h-6z" {...ink} /></Svg>,
};

function IconBtn({ label, onPress, children }: { label: string; onPress: () => void; children: React.ReactNode }) {
  return (
    <Pressable onPress={onPress} accessibilityLabel={label} accessibilityRole="button" hitSlop={4}
      style={({ pressed }) => [st.icon, pressed && { backgroundColor: c.elevated }]}>{children}</Pressable>
  );
}

/**
 * App bar shown on every screen: DEDRO mark, then Search, Ask AI, Notifications and All services.
 * Inner pages add a title row underneath (premium crown only on Work & Earn and Community, for premium users).
 * No back arrow: the phone's back gesture or the browser back button does that.
 */
export function Header({ variant = 'home', title, crown = false }: { variant?: 'home' | 'inner'; title?: string; crown?: boolean }) {
  return (
    <View style={{ borderBottomWidth: 1, borderBottomColor: c.lineSubtle }}>
      <View style={st.bar}>
        <Pressable onPress={() => router.navigate('/')} style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }} accessibilityLabel="DEDRO home" accessibilityRole="button">
          <LogoMark size={28} />
          <Text style={st.brand}>DEDRO</Text>
          <View style={st.demo}><Text style={{ color: c.faint, fontSize: 10.5, fontWeight: '700' }}>Demo</Text></View>
        </Pressable>
        <View style={{ flexDirection: 'row', gap: 2 }}>
          <IconBtn label="Search" onPress={() => router.push('/search')}>{Icon.search}</IconBtn>
          <IconBtn label="Ask DEDRO AI" onPress={() => router.push('/ai')}>{Icon.ai}</IconBtn>
          <IconBtn label="Notifications and messages" onPress={() => router.push('/notifications')}>{Icon.bell}</IconBtn>
          <IconBtn label="All services" onPress={() => router.push('/services')}>{Icon.grid}</IconBtn>
        </View>
      </View>
      {variant === 'inner' && title ? (
        <View style={st.titleRow}>
          <Text numberOfLines={1} style={st.title}>{title}</Text>
          {crown ? <PremiumBadge /> : null}
        </View>
      ) : null}
      {variant === 'inner' ? <SectionTabs /> : null}
    </View>
  );
}

const st = StyleSheet.create({
  bar: { height: 56, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: sp.lg - 2, width: '100%', maxWidth: MAX_W + 64, alignSelf: 'center' },
  brand: { color: c.ink, fontSize: 15, fontWeight: '800', letterSpacing: 4.5 },
  demo: { borderWidth: 1, borderColor: c.line, borderRadius: 6, paddingHorizontal: 6, paddingVertical: 1 },
  icon: { width: 38, height: 38, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  titleRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: sp.md, paddingHorizontal: sp.lg, paddingBottom: sp.md, width: '100%', maxWidth: MAX_W + 64, alignSelf: 'center' },
  title: { color: c.ink, fontSize: 22, fontWeight: '800', letterSpacing: -0.3, flex: 1 },
});
