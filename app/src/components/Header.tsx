import { router } from 'expo-router';
import { useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useAuth } from '../lib/auth';
import { supabase } from '../lib/supabase';
import { Glyph } from './icons';
import { c, MAX_W, sp } from '../theme';
import { LogoMark } from './Logo';
import { Sheet } from './kit';
import { MODES, modeLabel, setMode, useMode, type Mode } from '../lib/mode';
import { SectionTabs } from './SectionTabs';

function IconBtn({ label, onPress, children }: { label: string; onPress: () => void; children: React.ReactNode }) {
  return (
    <Pressable onPress={onPress} accessibilityLabel={label} accessibilityRole="button" hitSlop={4}
      style={({ pressed }) => [st.icon, pressed && { backgroundColor: c.elevated }]}>{children}</Pressable>
  );
}

/**
 * App bar shown on every screen: DEDRO mark, then the Investor/Founder view pill, Search, Notifications and Menu.
 * Inner pages add a title row underneath (premium crown only on Work & Earn and Community, for premium users).
 * No back arrow: the phone's back gesture or the browser back button does that.
 */
export function Header({ variant = 'home', title, crown = false }: { variant?: 'home' | 'inner'; title?: string; crown?: boolean }) {
  const { uid } = useAuth();
  const [unread, setUnread] = useState(0);
  const mode = useMode();
  const [pick, setPick] = useState(false);
  const choose = (m: Mode) => { setMode(m); setPick(false); router.navigate('/'); };
  useFocusEffect(useCallback(() => {
    if (!uid) return;
    supabase.from('notifications').select('id', { count: 'exact', head: true }).eq('user_id', uid).is('read_at', null)
      .then(({ count }) => setUnread(count ?? 0));
  }, [uid]));
  return (
    <View style={{ borderBottomWidth: 0, borderBottomColor: c.lineSubtle }}>
      <View style={st.bar}>
        <Pressable onPress={() => router.navigate('/')} style={{ flexDirection: 'row', alignItems: 'center', gap: 9 }} accessibilityLabel="DEDRO home" accessibilityRole="button">
          <LogoMark size={28} />
          <View>
            <Text style={st.brand}>DEDRO</Text>
            <Text style={st.demo}>DEMO · SIMULATED</Text>
          </View>
        </Pressable>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 2 }}>
          <Pressable onPress={() => setPick(true)} accessibilityRole="button" accessibilityLabel={`View: ${modeLabel(mode)}. Tap to switch`} hitSlop={4}
            style={({ pressed }) => [st.pill, pressed && { backgroundColor: c.elevated }]}>
            <Text style={st.pillText}>{modeLabel(mode)}</Text>
            <Glyph name="chevron" size={14} color={c.amethystBright} sw={2.2} />
          </Pressable>
          <IconBtn label="Search" onPress={() => router.push('/search')}><Glyph name="search" size={21} /></IconBtn>
          <IconBtn label={`Notifications, ${unread} unread`} onPress={() => router.push('/notifications')}>
            <Glyph name="bell" size={21} />
            {unread ? <View style={st.badge}><Text style={{ color: c.obsidian, fontSize: 9, fontWeight: '800' }}>{unread > 9 ? '9+' : unread}</Text></View> : null}
          </IconBtn>
          <IconBtn label="More, everything on DEDRO" onPress={() => router.push('/menu')}><Glyph name="grid" size={20} /></IconBtn>
        </View>
      </View>
      <Sheet open={pick} onClose={() => setPick(false)} title="Switch view" subtitle="Changes your Home, menu and bottom bar. Same account, same data.">
        {MODES.map(([k, l, ds, ic]) => (
          <Pressable key={k} onPress={() => choose(k)} accessibilityRole="button" accessibilityLabel={`${l} view`} accessibilityState={{ selected: mode === k }}
            style={{ flexDirection: 'row', alignItems: 'center', gap: sp.md, borderRadius: 14, backgroundColor: mode === k ? c.active : c.surface, padding: sp.md }}>
            <View style={{ width: 40, height: 40, borderRadius: 12, backgroundColor: mode === k ? c.amethyst : c.active, alignItems: 'center', justifyContent: 'center' }}>
              <Glyph name={ic} size={20} color={mode === k ? c.obsidian : c.amethystBright} />
            </View>
            <View style={{ flex: 1, gap: 2 }}>
              <Text style={{ color: c.ink, fontWeight: '800', fontSize: 15.5 }}>{l}{mode === k ? '  ✓' : ''}</Text>
              <Text style={{ color: c.muted, fontSize: 12.5 }}>{ds}</Text>
            </View>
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
  brand: { color: c.ink, fontSize: 14, fontWeight: '800', letterSpacing: 4 },
  demo: { color: c.faint, fontSize: 7.5, fontWeight: '700', letterSpacing: 1.2, marginTop: 1 },
  pill: { flexDirection: 'row', alignItems: 'center', gap: 3, height: 32, paddingLeft: 11, paddingRight: 8, borderRadius: 16, backgroundColor: c.active, marginRight: 4 },
  pillText: { color: c.ink, fontSize: 12, fontWeight: '700' },
  icon: { width: 38, height: 38, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  badge: { position: 'absolute', top: 3, right: 2, minWidth: 16, height: 16, borderRadius: 8, paddingHorizontal: 3, backgroundColor: c.amethyst, alignItems: 'center', justifyContent: 'center', borderWidth: 0, borderColor: c.midnight },
  titleRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: sp.md, paddingHorizontal: sp.lg, paddingBottom: sp.md, width: '100%', maxWidth: MAX_W + 64, alignSelf: 'center' },
  title: { color: c.ink, fontSize: 22, fontWeight: '800', letterSpacing: -0.3, flex: 1 },
});
