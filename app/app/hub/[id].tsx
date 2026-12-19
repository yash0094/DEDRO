import { router, useLocalSearchParams } from 'expo-router';
import { Pressable, Text, View } from 'react-native';
import { Header } from '../../src/components/Header';
import { Badge, Card, Empty, PageTitle, Screen } from '../../src/components/ui';
import { hubById } from '../../src/lib/hubs';
import { c, r, sp } from '../../src/theme';

/** One of the four primary areas: its features, grouped. Live = real data; Demo = labelled sample data. */
export default function HubScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const hub = hubById(String(id));
  if (!hub) return <Screen header={<Header variant="inner" title="Not found" />}><Empty title="Page not found" body="This area does not exist." /></Screen>;
  return (
    <Screen header={<Header variant="inner" />} withNav={false}>
      <PageTitle title={hub.title} subtitle={hub.blurb} />
      {hub.groups.map((g) => (
        <View key={g.title} style={{ gap: sp.sm }}>
          <Text style={{ color: c.faint, fontSize: 12, fontWeight: '700', letterSpacing: 0.6, textTransform: 'uppercase' }}>{g.title}</Text>
          <Card style={{ gap: 0, paddingVertical: 4 }}>
            {g.items.map((it, i) => (
              <Pressable key={it.label} onPress={() => router.push(it.href)} accessibilityRole="button"
                style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: sp.md, paddingVertical: 12, paddingHorizontal: sp.sm, minHeight: 56, borderTopWidth: i === 0 ? 0 : 1, borderTopColor: c.lineSubtle, borderRadius: r.sm, backgroundColor: pressed ? c.elevated : 'transparent' })}>
                <View style={{ flex: 1, gap: 2 }}>
                  <Text style={{ color: c.ink, fontWeight: '700', fontSize: 14.5 }}>{it.label}</Text>
                  <Text style={{ color: c.faint, fontSize: 12.5 }}>{it.desc}</Text>
                </View>
                <Badge label={it.status === 'live' ? 'Live' : 'Demo'} tone={it.status === 'live' ? 'gain' : 'neutral'} />
              </Pressable>
            ))}
          </Card>
        </View>
      ))}
      <Text style={{ color: c.faint, fontSize: 12 }}>Live screens use your real DEDRO data. Demo screens show fictional sample data and nothing is saved. No real money moves anywhere in DEDRO.</Text>
    </Screen>
  );
}
