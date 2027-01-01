import { router } from 'expo-router';
import { useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { Pressable, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { useAuth } from '../lib/auth';
import { MODES, modeLabel, useMode } from '../lib/mode';
import { supabase } from '../lib/supabase';
import { Glyph } from './icons';
import { c, MAX_W, sp } from '../theme';
import { HOME } from '../lib/tabs';
import { LogoMark } from './Logo';
import { ModeSheet } from './ModeSheet';
import { SectionTabs } from './SectionTabs';
import { onAccent } from '../lib/modeColours';

function IconBtn({ label, onPress, children }: { label: string; onPress: () => void; children: React.ReactNode }) {
  const tiny = useWindowDimensions().width < 340;                 // the smallest phones: four icons still fit next to the name
  return (
    <Pressable onPress={onPress} accessibilityLabel={label} accessibilityRole="button" hitSlop={4}
      style={({ pressed }) => [st.icon, tiny && { width: 34 }, pressed && { backgroundColor: c.elevated }]}>{children}</Pressable>
  );
}

/**
 * App bar shown on every screen: DEDRO mark and name, then Search, Notifications and More. The view (User/Investor/Founder) is chosen in Settings.
 * Inner pages add a title row underneath (premium crown only on Work & Earn and Community, for premium users).
 * No back arrow: the phone's back gesture or the browser back button does that.
 */
export function Header({ variant = 'home', title, crown = false }: { variant?: 'home' | 'inner'; title?: string; crown?: boolean }) {
  const { uid } = useAuth();
  const [unread, setUnread] = useState(0);
  const [modes, setModes] = useState(false);
  const mode = useMode();
  useFocusEffect(useCallback(() => {
    if (!uid) return;
    supabase.from('notifications').select('id', { count: 'exact', head: true }).eq('user_id', uid).is('read_at', null)
      .then(({ count }) => setUnread(count ?? 0));
  }, [uid]));
  return (
    <View style={{ borderBottomWidth: 0, borderBottomColor: c.lineSubtle }}>
      <View style={st.bar}>
        <Pressable onPress={() => router.navigate(HOME[mode] as never)} style={{ flexDirection: 'row', alignItems: 'center', gap: 9 }} accessibilityLabel="DEDRO home" accessibilityRole="button">
          <LogoMark size={38} />
          <View>
            <Text style={st.brand}>DEDRO</Text>
            <Text style={st.demo}>DEMO · SIMULATED</Text>
          </View>
        </Pressable>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 2 }}>
          <IconBtn label={`Mode: ${modeLabel(mode)}. Switch mode`} onPress={() => setModes(true)}><Glyph name={MODES.find((m) => m[0] === mode)![3]} size={20} color={c.amethystBright} /></IconBtn>
          <IconBtn label="Search" onPress={() => router.push('/search')}><Glyph name="search" size={21} /></IconBtn>
          <IconBtn label={`Notifications, ${unread} unread`} onPress={() => router.push('/notifications')}>
            <Glyph name="bell" size={21} />
            {unread ? <View style={[st.badge, { backgroundColor: c.amethyst }]}><Text style={{ color: onAccent, fontSize: 9, fontWeight: '800' }}>{unread > 9 ? '9+' : unread}</Text></View> : null}
          </IconBtn>
          <IconBtn label="More, everything on DEDRO" onPress={() => router.push('/menu')}><Glyph name="grid" size={20} /></IconBtn>
        </View>
      </View>
      {variant === 'inner' && title ? (
        <View style={st.titleRow}>
          <Text numberOfLines={1} style={st.title}>{title}</Text>
        </View>
      ) : null}
      {variant === 'inner' ? <SectionTabs /> : null}
      <ModeSheet open={modes} onClose={() => setModes(false)} />
    </View>
  );
}

const st = StyleSheet.create({
  bar: { height: 72, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: sp.lg - 2, width: '100%', maxWidth: MAX_W + 64, alignSelf: 'center' },
  brand: { color: c.ink, fontSize: 19, fontWeight: '800', letterSpacing: 3.5 },
  demo: { color: c.faint, fontSize: 8.5, fontWeight: '700', letterSpacing: 1.4, marginTop: 1 },
  icon: { width: 42, height: 42, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  badge: { position: 'absolute', top: 3, right: 2, minWidth: 16, height: 16, borderRadius: 8, paddingHorizontal: 3, backgroundColor: c.amethyst, alignItems: 'center', justifyContent: 'center', borderWidth: 0, borderColor: c.midnight },
  titleRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: sp.md, paddingHorizontal: sp.lg, paddingBottom: sp.md, width: '100%', maxWidth: MAX_W + 64, alignSelf: 'center' },
  title: { color: c.ink, fontSize: 22, fontWeight: '800', letterSpacing: -0.3, flex: 1 },
});
