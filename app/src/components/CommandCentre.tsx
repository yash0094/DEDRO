import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import { c, r } from '../theme';

const CHIPS = ['Summarise my portfolio', 'Find companies near me', 'Draft a post', 'Explain investing basics'];
const TILES: { label: string; hint: string; href: string }[] = [
  { label: 'Net worth', hint: 'Demo portfolio', href: '/portfolio' },
  { label: 'Cash available', hint: 'Demo wallet', href: '/portfolio' },
  { label: 'Inbox', hint: 'Messages and requests', href: '/notifications' },
  { label: 'In progress', hint: 'Your applications', href: '/my-work' },
];

function greeting(d = new Date()) {
  const h = d.getHours();
  return h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening';
}

/** Home command centre: greeting, ask box with suggestion chips, and four quick tiles. */
export function CommandCentre() {
  const [q, setQ] = useState('');
  const today = new Date().toLocaleDateString('en-IN', { weekday: 'long', day: 'numeric', month: 'long' });
  const go = (text?: string) => router.push(text ? { pathname: '/ai', params: { q: text } } : '/ai');
  return (
    <View style={{ gap: 12 }}>
      <View style={{ backgroundColor: c.surface, borderRadius: 14, borderWidth: 1, borderColor: c.line, padding: 16, gap: 12 }}>
        <View style={{ gap: 2 }}>
          <Text style={{ color: c.faint, fontSize: 12.5, fontWeight: '600' }}>{today}</Text>
          <Text style={{ color: c.ink, fontSize: 24, fontWeight: '700' }}>{greeting()}</Text>
        </View>
        <View style={{ flexDirection: 'row', gap: 8 }}>
          <TextInput value={q} onChangeText={setQ} onSubmitEditing={() => go(q.trim() || undefined)} returnKeyType="search"
            placeholder="Ask, search or act across DEDRO" placeholderTextColor={c.faint}
            style={{ flex: 1, minHeight: 46, borderRadius: r.md, borderWidth: 1, borderColor: c.line, backgroundColor: c.input, color: c.ink, paddingHorizontal: 14, fontSize: 14.5 }} />
          <Pressable onPress={() => go(q.trim() || undefined)} accessibilityLabel="Ask" style={{ width: 46, height: 46, borderRadius: r.md, backgroundColor: c.amethyst, alignItems: 'center', justifyContent: 'center' }}>
            <Text style={{ color: '#fff', fontSize: 18 }}>✦</Text>
          </Pressable>
        </View>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
          {CHIPS.map((t) => (
            <Pressable key={t} onPress={() => go(t)} style={{ borderRadius: r.pill, borderWidth: 1, borderColor: c.line, backgroundColor: c.active, paddingHorizontal: 12, paddingVertical: 7 }}>
              <Text style={{ color: c.ice, fontSize: 12.5, fontWeight: '600' }}>{t} →</Text>
            </Pressable>
          ))}
        </ScrollView>
      </View>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
        {TILES.map((t) => (
          <Pressable key={t.label} onPress={() => router.push(t.href as never)}
            style={({ pressed }) => ({ width: '48%', flexGrow: 1, padding: 14, gap: 3, borderRadius: r.md, borderWidth: 1, borderColor: c.line, backgroundColor: pressed ? c.elevated : c.surface })}>
            <Text style={{ color: c.faint, fontSize: 12, fontWeight: '600' }}>{t.label}</Text>
            <Text style={{ color: c.ink, fontSize: 13.5, fontWeight: '700' }}>{t.hint}</Text>
          </Pressable>
        ))}
      </View>
    </View>
  );
}
