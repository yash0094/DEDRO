import { useLocalSearchParams } from 'expo-router';
import { Text, View } from 'react-native';
import { Header } from '../../src/components/Header';
import { Card, Empty, Screen } from '../../src/components/ui';
import { DEMO } from '../../src/lib/demoContent';
import { c, r } from '../../src/theme';

/** One screen for every sample feature. Fictional data, clearly labelled. */
export default function DemoScreen() {
  const { slug } = useLocalSearchParams<{ slug: string }>();
  const page = DEMO[String(slug)];
  if (!page) return <Screen header={<Header variant="inner" title="Not found" />}><Empty title="Page not found" body="This page does not exist." /></Screen>;
  return (
    <Screen header={<Header variant="inner" title={page.title} />} withNav={false}>
      <View style={{ alignSelf: 'flex-start', backgroundColor: c.active, borderRadius: r.pill, paddingHorizontal: 10, paddingVertical: 4 }}>
        <Text style={{ color: c.amethystBright, fontSize: 11, fontWeight: '700' }}>Demo · simulated, fictional data</Text>
      </View>
      <Text style={{ color: c.muted, fontSize: 14, lineHeight: 20 }}>{page.intro}</Text>
      <Card style={{ padding: 0, gap: 0, overflow: 'hidden' }}>
        {page.rows.map((row, i) => (
          <View key={row.t} style={{ flexDirection: 'row', alignItems: 'center', gap: 12, padding: 16, borderTopWidth: i === 0 ? 0 : 1, borderTopColor: c.lineSubtle }}>
            <View style={{ flex: 1, gap: 2 }}>
              <Text style={{ color: c.ink, fontWeight: '600', fontSize: 14.5 }}>{row.t}</Text>
              {row.s ? <Text style={{ color: c.faint, fontSize: 12.5 }}>{row.s}</Text> : null}
            </View>
            {row.v ? <Text style={{ color: row.tone === 'gain' ? c.gain : row.tone === 'loss' ? c.loss : c.ink, fontWeight: '700', fontSize: 14 }}>{row.v}</Text> : null}
          </View>
        ))}
      </Card>
      {page.foot ? <Text style={{ color: c.faint, fontSize: 12 }}>{page.foot}</Text> : null}
    </Screen>
  );
}
