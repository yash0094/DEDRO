import { router, usePathname } from 'expo-router';
import { useState } from 'react';
import { Pressable, Text, TextInput, View } from 'react-native';
import { Header } from '../src/components/Header';
import { PageTitle, Screen } from '../src/components/ui';
import { useMode, useNav } from '../src/lib/mode';
import { c, r, sp } from '../src/theme';

const SHORTCUTS: Record<'investor' | 'founder', [string, string][]> = {
  investor: [['Add funds', '/portfolio?view=wallet&do=add'], ['New post', '/compose'], ['Ask AI', '/ai'], ['Saved', '/saved']],
  founder: [['My companies', '/companies'], ['New post', '/compose'], ['Ask AI', '/ai'], ['Hiring', '/employer']],
};

/** The DEDRO menu: eight sections that fold open, a search box over every item, and four shortcuts. */
export default function Services() {
  const SERVICES = useNav();
  const mode = useMode();
  const [q, setQ] = useState('');
  const [open, setOpen] = useState<Record<string, boolean>>({ Home: true });
  usePathname();
  const needle = q.trim().toLowerCase();
  const groups = SERVICES
    .map((g) => ({ ...g, items: g.items.filter((i) => !needle || `${i.label} ${i.desc} ${g.title}`.toLowerCase().includes(needle)) }))
    .filter((g) => g.items.length);
  return (
    <Screen header={<Header variant="inner" />} withNav={false}>
      <PageTitle title="Menu" subtitle={`${mode === 'founder' ? 'Founder' : 'Investor'} menu. Switch view with the arrows icon at the top.`} />
      <View style={{ flexDirection: 'row', gap: sp.sm }}>
        {SHORTCUTS[mode].map(([l, h]) => (
          <Pressable key={l} onPress={() => router.push(h as never)} accessibilityRole="button"
            style={({ pressed }) => ({ flex: 1, minHeight: 48, borderRadius: r.sm + 2, borderWidth: 0, borderColor: c.line, backgroundColor: pressed ? c.elevated : c.surface2, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 4 })}>
            <Text style={{ color: c.ink, fontSize: 12, fontWeight: '700', textAlign: 'center' }} numberOfLines={1} adjustsFontSizeToFit>{l}</Text>
          </Pressable>
        ))}
      </View>
      <TextInput value={q} onChangeText={setQ} placeholder="Search the menu" placeholderTextColor={c.faint} accessibilityLabel="Search the menu"
        style={{ minHeight: 46, borderRadius: r.sm + 2, borderWidth: 0, borderColor: c.line, backgroundColor: c.input, color: c.ink, paddingHorizontal: 14, fontSize: 15 }} />
      {groups.length === 0 ? <Text style={{ color: c.faint }}>Nothing matches “{q.trim()}”.</Text> : null}
      <View style={{ backgroundColor: c.surface, borderRadius: r.md, borderWidth: 0, borderColor: c.lineSubtle, overflow: 'hidden' }}>
        {groups.map((g, gi) => {
          const isOpen = !!needle || !!open[g.title];
          return (
            <View key={g.title} style={{ borderTopWidth: gi === 0 ? 0 : 1, borderTopColor: c.lineSubtle }}>
              <Pressable onPress={() => setOpen((o) => ({ ...o, [g.title]: !o[g.title] }))} accessibilityRole="button" accessibilityState={{ expanded: isOpen }}
                style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: sp.md, minHeight: 54, paddingHorizontal: sp.lg, backgroundColor: pressed ? c.elevated : 'transparent' })}>
                <Text style={{ color: c.ink, fontWeight: '800', fontSize: 15, flex: 1 }}>{g.title}</Text>
                <Text style={{ color: c.faint, fontSize: 12 }}>{g.items.length}</Text>
                <Text style={{ color: c.faint, fontSize: 16, width: 14, textAlign: 'center' }}>{isOpen ? '−' : '+'}</Text>
              </Pressable>
              {isOpen ? (
                <View style={{ paddingHorizontal: sp.md, paddingBottom: sp.md, flexDirection: 'row', flexWrap: 'wrap', gap: sp.sm }}>
                  {g.items.map((it) => (
                    <Pressable key={g.title + it.label} onPress={() => router.push(it.href)} accessibilityRole="link"
                      style={({ pressed }) => ({ flexBasis: 150, flexGrow: 1, minHeight: 64, padding: sp.md, gap: 3, borderRadius: r.sm + 2, borderWidth: 0, borderColor: c.lineSubtle, backgroundColor: pressed ? c.elevated : c.input })}>
                      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                        <Text style={{ color: c.ink, fontWeight: '700', fontSize: 13.5, flexShrink: 1 }} numberOfLines={1}>{it.label}</Text>
                        
                      </View>
                      <Text style={{ color: c.faint, fontSize: 11.5, lineHeight: 15 }} numberOfLines={2}>{it.desc}</Text>
                    </Pressable>
                  ))}
                </View>
              ) : null}
            </View>
          );
        })}
      </View>
    </Screen>
  );
}
