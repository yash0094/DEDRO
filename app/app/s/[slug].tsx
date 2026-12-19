import { useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Pressable, Share, Text, TextInput, View } from 'react-native';
import { Header } from '../../src/components/Header';
import { Card, Empty, Screen } from '../../src/components/ui';
import { DEMO, type DemoRow } from '../../src/lib/demoContent';
import { c, r } from '../../src/theme';

/** One screen for every sample feature: search, filter, add, remove and share. Fictional data, kept only while the app is open. */
export default function DemoScreen() {
  const { slug } = useLocalSearchParams<{ slug: string }>();
  const page = DEMO[String(slug)];
  const [extra, setExtra] = useState<DemoRow[]>([]);
  const [gone, setGone] = useState<string[]>([]);
  const [q, setQ] = useState('');
  const [name, setName] = useState('');
  const [note, setNote] = useState<string | null>(null);
  if (!page) return <Screen header={<Header variant="inner" title="Not found" />}><Empty title="Page not found" body="This page does not exist." /></Screen>;

  const rows = [...extra, ...page.rows].filter((x) => !gone.includes(x.t) && (!q.trim() || (x.t + ' ' + (x.s ?? '')).toLowerCase().includes(q.trim().toLowerCase())));
  const add = () => {
    const t = name.trim().slice(0, 60);
    if (!t || [...extra, ...page.rows].some((x) => x.t === t)) return;
    setExtra((e) => [{ t, s: 'Added by you · demo' }, ...e]); setName(''); setNote(`Added "${t}".`);
  };
  const remove = (t: string) => { setGone((g) => [...g, t]); setNote(`Removed "${t}".`); };
  const undo = () => { setGone((g) => g.slice(0, -1)); setNote(null); };
  const exportCsv = () => Share.share({ message: ['Item,Detail,Value', ...rows.map((x) => [x.t, x.s ?? '', x.v ?? ''].map((v) => `"${v.replace(/"/g, '""')}"`).join(','))].join('\n') }).catch(() => {});

  return (
    <Screen header={<Header variant="inner" title={page.title} />} withNav={false}>
      <View style={{ alignSelf: 'flex-start', backgroundColor: c.active, borderRadius: r.pill, paddingHorizontal: 10, paddingVertical: 4 }}>
        <Text style={{ color: c.amethystBright, fontSize: 11, fontWeight: '700' }}>Demo · simulated, fictional data</Text>
      </View>
      <Text style={{ color: c.muted, fontSize: 14, lineHeight: 20 }}>{page.intro}</Text>
      <TextInput value={q} onChangeText={setQ} placeholder="Search this page" placeholderTextColor={c.faint}
        style={{ minHeight: 44, borderRadius: r.md, borderWidth: 1, borderColor: c.line, backgroundColor: c.input, color: c.ink, paddingHorizontal: 14, fontSize: 14.5 }} />
      {note ? (
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', backgroundColor: c.active, borderRadius: r.md, padding: 12 }}>
          <Text style={{ color: c.ink, flex: 1 }}>{note}</Text>
          {note.startsWith('Removed') ? <Pressable onPress={undo}><Text style={{ color: c.amethystBright, fontWeight: '700' }}>Undo</Text></Pressable> : null}
        </View>
      ) : null}
      {rows.length === 0 ? <Empty title="Nothing here" body="No items match. Add one below." /> : (
        <Card style={{ padding: 0, gap: 0, overflow: 'hidden' }}>
          {rows.map((row, i) => (
            <View key={row.t} style={{ flexDirection: 'row', alignItems: 'center', gap: 12, padding: 16, borderTopWidth: i === 0 ? 0 : 1, borderTopColor: c.lineSubtle }}>
              <View style={{ flex: 1, gap: 2 }}>
                <Text style={{ color: c.ink, fontWeight: '600', fontSize: 14.5 }}>{row.t}</Text>
                {row.s ? <Text style={{ color: c.faint, fontSize: 12.5 }}>{row.s}</Text> : null}
              </View>
              {row.v ? <Text style={{ color: row.tone === 'gain' ? c.gain : row.tone === 'loss' ? c.loss : c.ink, fontWeight: '700', fontSize: 14 }}>{row.v}</Text> : null}
              <Pressable onPress={() => remove(row.t)} hitSlop={8} accessibilityLabel={`Remove ${row.t}`}><Text style={{ color: c.faint, fontSize: 16 }}>✕</Text></Pressable>
            </View>
          ))}
        </Card>
      )}
      <View style={{ flexDirection: 'row', gap: 8 }}>
        <TextInput value={name} onChangeText={setName} onSubmitEditing={add} placeholder="Add an item" placeholderTextColor={c.faint}
          style={{ flex: 1, minHeight: 44, borderRadius: r.md, borderWidth: 1, borderColor: c.line, backgroundColor: c.input, color: c.ink, paddingHorizontal: 14, fontSize: 14.5 }} />
        <Pressable onPress={add} style={{ paddingHorizontal: 18, borderRadius: r.md, backgroundColor: c.amethyst, alignItems: 'center', justifyContent: 'center' }}><Text style={{ color: '#fff', fontWeight: '700' }}>Add</Text></Pressable>
      </View>
      <Pressable onPress={exportCsv}><Text style={{ color: c.amethystBright, fontWeight: '600' }}>Export as CSV</Text></Pressable>
      {page.foot ? <Text style={{ color: c.faint, fontSize: 12 }}>{page.foot}</Text> : null}
    </Screen>
  );
}
