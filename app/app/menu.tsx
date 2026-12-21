import { router, usePathname } from 'expo-router';
import { useState } from 'react';
import { Pressable, Text, TextInput, View } from 'react-native';
import { Header } from '../src/components/Header';
import { Glyph, iconFor } from '../src/components/icons';
import { ModeSheet } from '../src/components/ModeSheet';
import { PageTitle, Screen } from '../src/components/ui';
import { modeLabel, useMode, useNav } from '../src/lib/mode';
import { c, r, sp } from '../src/theme';

const SHORTCUTS: Record<'user' | 'investor' | 'founder', [string, string, string][]> = {
  user: [['Profile', '/profile', 'user'], ['Explore', '/explore', 'compass'], ['New post', '/compose', 'pencil'], ['Ask AI', '/ai', 'spark']],
  investor: [['Profile', '/profile', 'user'], ['Capital', '/portfolio', 'pie'], ['Deals', '/dealflow', 'handshake'], ['Ask AI', '/ai', 'spark']],
  founder: [['Profile', '/profile', 'user'], ['Venture', '/venture', 'building'], ['Team', '/team', 'users'], ['Ask AI', '/ai', 'spark']],
};

/** More: shortcuts, Contact support, a search box, then every section as a grid of icon tiles. */
export default function Services() {
  const SERVICES = useNav();
  const mode = useMode();
  const [q, setQ] = useState('');
  const [modes, setModes] = useState(false);
  usePathname();
  const needle = q.trim().toLowerCase();
  const groups = SERVICES
    .map((g) => ({ ...g, items: g.items.filter((i) => !needle || `${i.label} ${i.desc} ${g.title}`.toLowerCase().includes(needle)) }))
    .filter((g) => g.items.length);
  return (
    <Screen header={<Header variant="inner" />} withNav={false}>
      <PageTitle title="More" icon="grid" subtitle={`Everything on DEDRO · ${modeLabel(mode)} view`} />
      <View style={{ flexDirection: 'row', gap: sp.sm }}>
        {SHORTCUTS[mode].map(([l, h, ic]) => (
          <Pressable key={l} onPress={() => router.push(h as never)} accessibilityRole="button" accessibilityLabel={l}
            style={({ pressed }) => ({ flex: 1, minHeight: 72, borderRadius: r.md, backgroundColor: pressed ? c.elevated : c.surface2, alignItems: 'center', justifyContent: 'center', gap: 6, paddingHorizontal: 4 })}>
            <Glyph name={ic} size={22} color={c.amethystBright} />
            <Text style={{ color: c.ink, fontSize: 11.5, fontWeight: '700', textAlign: 'center' }} numberOfLines={1}>{l}</Text>
          </Pressable>
        ))}
      </View>
      <Pressable onPress={() => setModes(true)} accessibilityRole="button" accessibilityLabel={`Switch environment. Now ${modeLabel(mode)}`}
        style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: sp.md, padding: sp.md, borderRadius: r.md, backgroundColor: pressed ? c.elevated : c.surface })}>
        <View style={{ width: 40, height: 40, borderRadius: 12, backgroundColor: c.active, alignItems: 'center', justifyContent: 'center' }}><Glyph name="swap" size={21} color={c.amethystBright} /></View>
        <View style={{ flex: 1 }}>
          <Text style={{ color: c.ink, fontWeight: '800', fontSize: 14.5 }}>Environment: {modeLabel(mode).toUpperCase()}</Text>
          <Text style={{ color: c.faint, fontSize: 12 }}>Switch between Member, Investor and Founder. No sign-out needed.</Text>
        </View>
        <Glyph name="next" size={16} color={c.faint} />
      </Pressable>
      <Pressable onPress={() => router.push('/support')} accessibilityRole="button" accessibilityLabel="Contact DEDRO support"
        style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: sp.md, padding: sp.md, borderRadius: r.md, backgroundColor: pressed ? c.elevated : c.surface })}>
        <View style={{ width: 40, height: 40, borderRadius: 12, backgroundColor: c.active, alignItems: 'center', justifyContent: 'center' }}><Glyph name="help" size={21} color={c.amethystBright} /></View>
        <View style={{ flex: 1 }}>
          <Text style={{ color: c.ink, fontWeight: '800', fontSize: 14.5 }}>Contact DEDRO support</Text>
          <Text style={{ color: c.faint, fontSize: 12 }}>Questions, issues, partnerships. We reply in the app.</Text>
        </View>
        <Glyph name="next" size={16} color={c.faint} />
      </Pressable>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 46, borderRadius: r.md, backgroundColor: c.input, paddingHorizontal: 14 }}>
        <Glyph name="search" size={18} color={c.faint} />
        <TextInput value={q} onChangeText={setQ} placeholder="Search the menu" placeholderTextColor={c.faint} accessibilityLabel="Search the menu"
          style={{ flex: 1, color: c.ink, fontSize: 15, minHeight: 44 }} />
      </View>
      {groups.length === 0 ? <Text style={{ color: c.faint }}>Nothing matches “{q.trim()}”.</Text> : null}
      {groups.map((g) => (
        <View key={g.title} style={{ gap: sp.sm }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: sp.sm }}>
            <Glyph name={iconFor(g.title, g.title)} size={16} color={c.faint} />
            <Text style={{ color: c.faint, fontSize: 12, fontWeight: '800', letterSpacing: 1.6, textTransform: 'uppercase' }}>{g.title}</Text>
          </View>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: sp.sm }}>
            {g.items.map((it) => (
              <Pressable key={g.title + it.label} onPress={() => router.push(it.href)} accessibilityRole="link" accessibilityLabel={`${it.label}. ${it.desc}`}
                style={({ pressed }) => ({ flexBasis: 150, flexGrow: 1, minHeight: 84, padding: sp.md, gap: 8, borderRadius: r.md, backgroundColor: pressed ? c.elevated : c.surface })}>
                <View style={{ width: 34, height: 34, borderRadius: 10, backgroundColor: c.active, alignItems: 'center', justifyContent: 'center' }}>
                  <Glyph name={iconFor(it.label, g.title)} size={19} color={c.amethystBright} />
                </View>
                <View style={{ gap: 1 }}>
                  <Text style={{ color: c.ink, fontWeight: '700', fontSize: 14 }} numberOfLines={1}>{it.label}</Text>
                  <Text style={{ color: c.faint, fontSize: 11.5, lineHeight: 15 }} numberOfLines={1}>{it.desc}</Text>
                </View>
              </Pressable>
            ))}
          </View>
        </View>
      ))}
      <ModeSheet open={modes} onClose={() => setModes(false)} />
    </Screen>
  );
}
