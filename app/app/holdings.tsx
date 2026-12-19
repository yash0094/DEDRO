import { router } from 'expo-router';
import { useState } from 'react';
import { Text, View } from 'react-native';
import { Header } from '../src/components/Header';
import { Progress } from '../src/components/kit';
import { Card, Empty, ErrorText, PageTitle, Screen, Segmented, Shimmer } from '../src/components/ui';
import { useAuth } from '../src/lib/auth';
import { totals, split } from '../src/lib/calc';
import { loadInvestments } from '../src/lib/finance';
import { inrShort } from '../src/lib/format';
import { useLoad } from '../src/lib/useLoad';
import { c, num, sp } from '../src/theme';

/** Holdings as a table, or as allocation by category. */
export default function Holdings() {
  const { uid } = useAuth();
  const [view, setView] = useState<'table' | 'allocation'>('table');
  const d = useLoad(() => loadInvestments(uid), [uid]);
  const inv = d.data ?? [];
  const head = (t: string, flex = 1, right = false) => <Text style={{ flex, color: c.faint, fontSize: 11.5, fontWeight: '800', textAlign: right ? 'right' : 'left' }}>{t}</Text>;
  return (
    <Screen header={<Header variant="inner" />} withNav={false}>
      <PageTitle title="Holdings" subtitle="Everything you recorded, by value." />
      <Segmented value={view} onChange={setView} options={[['table', 'Table'], ['allocation', 'Allocation']]} />
      <ErrorText text={d.err} />
      {!d.data ? <Shimmer width="100%" height={200} radius={12} /> : inv.length === 0 ? <Empty title="No holdings" body="Record an investment from Portfolio › Investments." /> : view === 'table' ? (
        <Card style={{ gap: 0 }}>
          <View style={{ flexDirection: 'row', paddingBottom: sp.sm, borderBottomWidth: 1, borderBottomColor: c.line }}>{head('Name', 2)}{head('Invested', 1, true)}{head('Value', 1, true)}{head('Return', 1, true)}</View>
          {inv.map((x) => { const t = totals([x]); return (
            <View key={x.id} style={{ flexDirection: 'row', paddingVertical: 12, borderBottomWidth: 1, borderBottomColor: c.lineSubtle }}>
              <Text onPress={() => router.push(`/investment/${x.id}`)} style={{ flex: 2, color: c.ink, fontWeight: '600' }} numberOfLines={1}>{x.name}<Text style={{ color: c.faint, fontWeight: '400' }}>{'\n'}{x.category}</Text></Text>
              <Text style={[{ flex: 1, color: c.muted, textAlign: 'right' }, num]}>{inrShort(t.invested)}</Text>
              <Text style={[{ flex: 1, color: c.ink, textAlign: 'right', fontWeight: '700' }, num]}>{inrShort(t.current)}</Text>
              <Text style={[{ flex: 1, color: t.up ? c.gain : c.loss, textAlign: 'right' }, num]}>{t.pct}%</Text>
            </View>); })}
          <View style={{ flexDirection: 'row', paddingTop: 12 }}>
            {(() => { const t = totals(inv); return <><Text style={{ flex: 2, color: c.ink, fontWeight: '800' }}>Total</Text><Text style={[{ flex: 1, color: c.muted, textAlign: 'right' }, num]}>{inrShort(t.invested)}</Text><Text style={[{ flex: 1, color: c.ink, textAlign: 'right', fontWeight: '800' }, num]}>{inrShort(t.current)}</Text><Text style={[{ flex: 1, color: t.up ? c.gain : c.loss, textAlign: 'right', fontWeight: '700' }, num]}>{t.pct}%</Text></>; })()}
          </View>
        </Card>
      ) : (['category', 'sector', 'stage'] as const).map((k) => (
        <Card key={k} style={{ gap: sp.md }}>
          <Text style={{ color: c.ink, fontWeight: '700', fontSize: 16 }}>By {k}</Text>
          {split(inv, k).map((s) => <Progress key={s.name} label={s.name} right={`${inrShort(s.value)}  ${s.pct}%`} value={s.pct / 100} />)}
        </Card>
      ))}
    </Screen>
  );
}
