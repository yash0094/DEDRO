import { router, useFocusEffect, type Href } from 'expo-router';
import { useCallback, useState } from 'react';
import { Image, Pressable, Text, View } from 'react-native';
import { Header } from '../../src/components/Header';
import { PremiumBadge } from '../../src/components/PremiumBadge';
import { Card, Screen } from '../../src/components/ui';
import { useUserId } from '../../src/lib/auth';
import { mediaUrl, supabase } from '../../src/lib/supabase';
import type { Profile } from '../../src/lib/types';
import { c } from '../../src/theme';

const MENU: { glyph: string; label: string; sub: string; href: Href }[] = [
  { glyph: 'N', label: 'News', sub: 'Daily business news, summarised in-app', href: '/news' },
  { glyph: 'C', label: 'Calculators', sub: 'Interest, profit/loss, turnover, CAGR', href: '/calculators' },
  { glyph: 'C', label: 'Connections', sub: 'People you follow and chat with', href: '/connections' },
  { glyph: 'B', label: 'My companies', sub: 'Register a company, post ads and openings', href: '/company/mine' },
  { glyph: 'S', label: 'DEDRO support & feedback', sub: 'Contact details and queries', href: '/support' },
  { glyph: '⚙', label: 'Settings', sub: 'Edit profile and account', href: '/edit-profile' },
  { glyph: '←', label: 'Log out', sub: 'Tell us why in one line', href: '/logout' },
];

export default function ProfileTab() {
  const uid = useUserId();
  const [p, setP] = useState<Profile | null>(null);
  const [stats, setStats] = useState({ following: 0, connections: 0, invested: 0 });

  useFocusEffect(useCallback(() => {
    (async () => {
      const [prof, fol, con, inv] = await Promise.all([
        supabase.from('profiles').select('*').eq('id', uid).single(),
        supabase.from('follows').select('*', { count: 'exact', head: true }).eq('user_id', uid),
        supabase.from('connections').select('*', { count: 'exact', head: true }).eq('status', 'accepted'),
        supabase.from('investments').select('company_id').eq('user_id', uid),
      ]);
      setP(prof.data as Profile);
      setStats({ following: fol.count ?? 0, connections: con.count ?? 0, invested: new Set((inv.data ?? []).map((i) => i.company_id)).size });
    })();
  }, [uid]));

  return (
    <Screen header={<Header variant="inner" />}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 16 }}>
        {p?.avatar_path ? <Image source={{ uri: mediaUrl(p.avatar_path) }} style={{ width: 84, height: 84, borderRadius: 42 }} />
          : <View style={{ width: 84, height: 84, borderRadius: 42, backgroundColor: c.amethystDeep, alignItems: 'center', justifyContent: 'center' }}>
              <Text style={{ color: c.ink, fontSize: 30, fontWeight: '800' }}>{(p?.full_name || '?').slice(0, 1)}</Text></View>}
        <View style={{ flex: 1, flexDirection: 'row', justifyContent: 'space-around' }}>
          {[['Following', stats.following], ['Connections', stats.connections], ['Invested in', stats.invested]].map(([l, n]) => (
            <View key={String(l)} style={{ alignItems: 'center' }}>
              <Text style={{ color: c.ink, fontSize: 18, fontWeight: '800' }}>{n}</Text>
              <Text style={{ color: c.muted, fontSize: 12 }}>{l}</Text>
            </View>
          ))}
        </View>
      </View>
      <View style={{ gap: 4 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          <Text style={{ color: c.ink, fontSize: 18, fontWeight: '800' }}>{p?.full_name || 'Your name'}</Text>
          {p?.is_premium ? <PremiumBadge size={22} /> : null}
        </View>
        {p?.username ? <Text style={{ color: c.muted }}>@{p.username}</Text> : null}
        {p?.headline ? <Text style={{ color: c.amethystBright }}>{p.headline}</Text> : null}
        <Text style={{ color: c.ink, lineHeight: 20 }}>{p?.bio || 'Add a bio in Settings.'}</Text>
      </View>
      <Card style={{ padding: 6, gap: 0 }}>
        {MENU.map((m) => (
          <Pressable key={m.label} onPress={() => router.push(m.href)} style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 14, padding: 12, borderRadius: 12, backgroundColor: pressed ? c.surface2 : 'transparent' })}>
            <View style={{ width: 40, height: 40, borderRadius: 20, borderWidth: 1.5, borderColor: c.amethystBright, alignItems: 'center', justifyContent: 'center' }}>
              <Text style={{ color: c.amethystBright, fontWeight: '800' }}>{m.glyph}</Text>
            </View>
            <View style={{ flex: 1 }}>
              <Text style={{ color: m.label === 'Log out' ? c.loss : c.ink, fontWeight: '700' }}>{m.label}</Text>
              <Text style={{ color: c.muted, fontSize: 12 }}>{m.sub}</Text>
            </View>
          </Pressable>
        ))}
      </Card>
    </Screen>
  );
}
