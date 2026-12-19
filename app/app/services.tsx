import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, Text, TextInput, View } from 'react-native';
import { Header } from '../src/components/Header';
import { PageTitle, Screen } from '../src/components/ui';
import { SERVICES } from '../src/lib/services';
import { c, r } from '../src/theme';

/** All services: every DEDRO feature in one launcher, grouped in sections. */
export default function Services() {
  const [q, setQ] = useState('');
  const needle = q.trim().toLowerCase();
  const groups = SERVICES
    .map((g) => ({ ...g, items: g.items.filter((i) => !needle || (i.label + ' ' + i.desc).toLowerCase().includes(needle)) }))
    .filter((g) => g.items.length);
  return (
    <Screen header={<Header variant="inner" />} withNav={false}>
      <PageTitle title="All services" subtitle="Every part of DEDRO in one place." />
      <View style={{ flexDirection: 'row', gap: 8 }}>
        {([['Add funds', '/portfolio'], ['New post', '/company/post'], ['Ask AI', '/ai'], ['Saved', '/s/saved']] as [string, string][]).map(([l, h]) => (
          <Pressable key={l} onPress={() => router.push(h as never)} style={({ pressed }) => ({ flex: 1, minHeight: 52, borderRadius: r.sm + 2, borderWidth: 1, borderColor: c.line, backgroundColor: pressed ? c.elevated : c.surface2, alignItems: 'center', justifyContent: 'center' })}>
            <Text style={{ color: c.ink, fontSize: 12, fontWeight: '700' }}>{l}</Text>
          </Pressable>
        ))}
      </View>
      <TextInput value={q} onChangeText={setQ} placeholder="Search services" placeholderTextColor={c.faint}
        style={{ minHeight: 46, borderRadius: r.sm + 2, borderWidth: 1, borderColor: c.line, backgroundColor: c.input, color: c.ink, paddingHorizontal: 14, fontSize: 15 }} />
      {groups.map((g) => (
        <View key={g.title} style={{ gap: 8 }}>
          <Text style={{ color: c.faint, fontSize: 12, fontWeight: '700', letterSpacing: 0.8 }}>{g.title.toUpperCase()}</Text>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
            {g.items.map((it) => (
              <Pressable key={g.title + it.label} onPress={() => router.push(it.href)}
                style={({ pressed }) => ({ flexBasis: 150, flexGrow: 1, minHeight: 76, padding: 14, gap: 4, borderRadius: r.md, borderWidth: 1, borderColor: c.lineSubtle,
                  backgroundColor: pressed ? c.elevated : c.surface })}>
                <Text style={{ color: c.ink, fontWeight: '700', fontSize: 14.5 }}>{it.label}</Text>
                <Text style={{ color: c.faint, fontSize: 12, lineHeight: 16 }}>{it.desc}</Text>
              </Pressable>
            ))}
          </View>
        </View>
      ))}
    </Screen>
  );
}
