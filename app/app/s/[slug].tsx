import { useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Pressable, Share, Text, TextInput, View } from 'react-native';
import { Header } from '../../src/components/Header';
import { Button, Card, Empty, ListRow, Notice, PageTitle, Screen } from '../../src/components/ui';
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
    <Screen header={<Header variant="inner" />} withNav={false}>
      <PageTitle title={page.title} badge="Demo" subtitle={page.intro} />
      <Notice tone="caution" text="Sample data for the demo. Fictional names and numbers. Your changes stay on this screen only and are not saved." />
      <TextInput value={q} onChangeText={setQ} placeholder="Search this page" placeholderTextColor={c.faint}
        style={{ minHeight: 44, borderRadius: r.sm + 2, borderWidth: 1, borderColor: c.line, backgroundColor: c.input, color: c.ink, paddingHorizontal: 14, fontSize: 14.5 }} />
      {note ? (
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', backgroundColor: c.active, borderRadius: r.md, padding: 12 }}>
          <Text style={{ color: c.ink, flex: 1 }}>{note}</Text>
          {note.startsWith('Removed') ? <Pressable onPress={undo}><Text style={{ color: c.amethystBright, fontWeight: '700' }}>Undo</Text></Pressable> : null}
        </View>
      ) : null}
      {rows.length === 0 ? <Empty title="Nothing here" body="No items match. Add one below." /> : (
        <Card style={{ gap: 0, paddingVertical: 4 }}>
          {rows.map((row, i) => (
            <ListRow key={row.t} first={i === 0} lead={row.t} title={row.t} subtitle={row.s} value={row.v} tone={row.tone}
              right={<Text onPress={() => remove(row.t)} accessibilityRole="button" accessibilityLabel={`Remove ${row.t}`} style={{ color: c.faint, fontSize: 15, paddingLeft: 8 }}>✕</Text>} />
          ))}
        </Card>
      )}
      <View style={{ flexDirection: 'row', gap: 8 }}>
        <TextInput value={name} onChangeText={setName} onSubmitEditing={add} placeholder="Add an item" placeholderTextColor={c.faint}
          style={{ flex: 1, minHeight: 44, borderRadius: r.sm + 2, borderWidth: 1, borderColor: c.line, backgroundColor: c.input, color: c.ink, paddingHorizontal: 14, fontSize: 14.5 }} />
        <Button title="Add" onPress={add} />
      </View>
      <Pressable onPress={exportCsv}><Text style={{ color: c.amethystBright, fontWeight: '600' }}>Export as CSV</Text></Pressable>
      {page.foot ? <Text style={{ color: c.faint, fontSize: 12 }}>{page.foot}</Text> : null}
    </Screen>
  );
}
