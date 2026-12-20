import { router } from 'expo-router';
import { useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useAuth } from '../lib/auth';
import { supabase } from '../lib/supabase';
import Svg, { Circle, Path } from 'react-native-svg';
import { c, MAX_W, sp } from '../theme';
import { LogoMark } from './Logo';
import { Sheet } from './kit';
import { setMode, useMode } from '../lib/mode';
import { SectionTabs } from './SectionTabs';

const ink = { fill: 'none', stroke: c.muted, strokeWidth: 1.8, strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const };
const Icon = {
  search: <Svg width={20} height={20} viewBox="0 0 24 24"><Circle cx={11} cy={11} r={6.5} {...ink} /><Path d="M20 20l-4-4" {...ink} /></Svg>,
  ai: <Svg width={20} height={20} viewBox="0 0 24 24"><Path d="M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8z" {...ink} stroke={c.amethystBright} /><Path d="M18.5 15.5l.8 2.2 2.2.8-2.2.8-.8 2.2-.8-2.2-2.2-.8 2.2-.8z" {...ink} stroke={c.amethystBright} /></Svg>,
  bell: <Svg width={20} height={20} viewBox="0 0 24 24"><Path d="M6 16v-5a6 6 0 1112 0v5l1.5 2h-15z" {...ink} /><Path d="M10 20.5a2 2 0 004 0" {...ink} /></Svg>,
  swap: <Svg width={20} height={20} viewBox="0 0 24 24"><Path d="M4 8h13M13.5 4.5L17 8l-3.5 3.5" {...ink} stroke={c.amethystBright} /><Path d="M20 16H7M10.5 12.5L7 16l3.5 3.5" {...ink} stroke={c.amethystBright} /></Svg>,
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
  const { uid } = useAuth();
  const [unread, setUnread] = useState(0);
  const mode = useMode();
  const [pick, setPick] = useState(false);
  const choose = (m: 'investor' | 'founder') => { setMode(m); setPick(false); router.navigate('/'); };
  useFocusEffect(useCallback(() => {
    if (!uid) return;
    supabase.from('notifications').select('id', { count: 'exact', head: true }).eq('user_id', uid).is('read_at', null)
      .then(({ count }) => setUnread(count ?? 0));
  }, [uid]));
  return (
    <View style={{ borderBottomWidth: 1, borderBottomColor: c.lineSubtle }}>
      <View style={st.bar}>
        <Pressable onPress={() => router.navigate('/')} style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }} accessibilityLabel="DEDRO home" accessibilityRole="button">
          <LogoMark size={28} />
          <Text style={st.brand}>DEDRO</Text>
          <View style={st.demo}><Text style={{ color: c.faint, fontSize: 10.5, fontWeight: '700' }}>Demo</Text></View>
        </Pressable>
        <View style={{ flexDirection: 'row', gap: 2 }}>
          <IconBtn label={`Switch view, now ${mode === 'founder' ? 'Founder' : 'Investor'}`} onPress={() => setPick(true)}>
            {Icon.swap}
            <View style={st.modeTag}><Text style={{ color: c.obsidian, fontSize: 8.5, fontWeight: '800' }}>{mode === 'founder' ? 'F' : 'I'}</Text></View>
          </IconBtn>
          <IconBtn label="Search" onPress={() => router.push('/search')}>{Icon.search}</IconBtn>
          <IconBtn label="Ask DEDRO AI" onPress={() => router.push('/ai')}>{Icon.ai}</IconBtn>
          <IconBtn label={`Notifications, ${unread} unread`} onPress={() => router.push('/notifications')}>
            {Icon.bell}
            {unread ? <View style={st.badge}><Text style={{ color: '#fff', fontSize: 9, fontWeight: '800' }}>{unread > 9 ? '9+' : unread}</Text></View> : null}
          </IconBtn>
          <IconBtn label="All services" onPress={() => router.push('/menu')}>{Icon.grid}</IconBtn>
        </View>
      </View>
      <Sheet open={pick} onClose={() => setPick(false)} title="Switch view" subtitle="Changes your Home dashboard. Saved on this device.">
        {([['investor', 'Investor', 'Portfolio, wallet, markets, opportunities and people.'], ['founder', 'Founder', 'Your companies, hiring, fundraising and replies waiting for you.']] as const).map(([k, l, ds]) => (
          <Pressable key={k} onPress={() => choose(k)} accessibilityRole="button" accessibilityLabel={`${l} view`}
            style={{ borderRadius: 12, borderWidth: 1.5, borderColor: mode === k ? c.amethyst : c.line, backgroundColor: mode === k ? c.active : c.surface, padding: sp.md, gap: 2 }}>
            <Text style={{ color: c.ink, fontWeight: '800', fontSize: 16 }}>{l}{mode === k ? '  ✓' : ''}</Text>
            <Text style={{ color: c.muted, fontSize: 13 }}>{ds}</Text>
          </Pressable>))}
      </Sheet>
      {variant === 'inner' && title ? (
        <View style={st.titleRow}>
          <Text numberOfLines={1} style={st.title}>{title}</Text>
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
  badge: { position: 'absolute', top: 3, right: 2, minWidth: 16, height: 16, borderRadius: 8, paddingHorizontal: 3, backgroundColor: c.amethyst, alignItems: 'center', justifyContent: 'center', borderWidth: 1.5, borderColor: c.midnight },
  modeTag: { position: 'absolute', bottom: 3, right: 2, width: 14, height: 14, borderRadius: 7, backgroundColor: c.amethyst, alignItems: 'center', justifyContent: 'center' },
  titleRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: sp.md, paddingHorizontal: sp.lg, paddingBottom: sp.md, width: '100%', maxWidth: MAX_W + 64, alignSelf: 'center' },
  title: { color: c.ink, fontSize: 22, fontWeight: '800', letterSpacing: -0.3, flex: 1 },
});
