import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Text, View } from 'react-native';
import { Header } from '../../src/components/Header';
import { LineChart } from '../../src/components/LineChart';
import { Badge, Button, Card, Empty, ErrorText, Field, ListRow, Notice, PageTitle, Screen, SectionHeader, Shimmer, StatTile } from '../../src/components/ui';
import { useAuth } from '../../src/lib/auth';
import { inr, series, totals } from '../../src/lib/calc';
import { loadInvestments } from '../../src/lib/finance';
import { errorText, supabase } from '../../src/lib/supabase';
import { useLoad } from '../../src/lib/useLoad';
import { c, sp } from '../../src/theme';

/** One investment: value chart from your updates, notes, add a value update, delete. */
export default function InvestmentPage() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { uid } = useAuth();
  const [v, setV] = useState({ value: '', valued_on: new Date().toISOString().slice(0, 10) });
  const [notes, setNotes] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const d = useLoad(async () => ({ x: (await loadInvestments(uid)).find((i) => i.id === id) ?? null }), [uid, id]);
  if (!d.data && !d.err) return <Screen header={<Header variant="inner" />} withNav={false}><Shimmer width="100%" height={200} radius={12} /></Screen>;
  const x = d.data?.x;
  if (!x) return <Screen header={<Header variant="inner" />} withNav={false}><Empty title="Not found" body="This investment may have been deleted." /></Screen>;
  const t = totals([x]);
  const act = async (p: PromiseLike<{ error: unknown }>) => { const { error } = await p; if (error) { setErr(errorText(error)); return false; } setErr(null); d.reload(); return true; };
  return (
    <Screen header={<Header variant="inner" />} withNav={false}>
      <PageTitle title={x.name} badge={`${x.risk} risk`} subtitle={[x.category, x.sector, x.stage, `since ${x.invested_on}`].filter(Boolean).join(' · ')} />
      <View style={{ flexDirection: 'row', gap: sp.sm }}>
        <StatTile label="Invested" value={inr(t.invested)} style={{ minWidth: 0 }} />
        <StatTile label="Now" value={inr(t.current)} sub={`${t.up ? '+' : '−'}${inr(Math.abs(t.gain))} (${t.pct}%)`} tone={t.up ? 'gain' : 'loss'} style={{ minWidth: 0 }} />
      </View>
      <Card><SectionHeader title="Value over time" caption="From the updates you record" /><LineChart points={series([x])} height={180} /></Card>
      <Card style={{ gap: sp.sm }}>
        <SectionHeader title="Value updates" />
        {x.valuations.length === 0 ? <Text style={{ color: c.faint }}>No updates yet. The value stays at what you invested.</Text> : [...x.valuations].sort((a, b) => b.valued_on.localeCompare(a.valued_on)).map((y, i) => <ListRow key={y.valued_on} first={i === 0} title={y.valued_on} value={inr(y.value)} />)}
        <View style={{ flexDirection: 'row', gap: sp.sm }}>
          <View style={{ flex: 1 }}><Field label="New value (₹)" value={v.value} onChangeText={(s) => setV({ ...v, value: s })} keyboardType="decimal-pad" /></View>
          <View style={{ flex: 1 }}><Field label="On" value={v.valued_on} onChangeText={(s) => setV({ ...v, valued_on: s })} placeholder="YYYY-MM-DD" /></View>
        </View>
        <Button title="Add update" size="sm" disabled={!Number(v.value)} onPress={() => act(supabase.from('valuations').upsert({ investment_id: id, valued_on: v.valued_on, value: Number(v.value) }, { onConflict: 'investment_id,valued_on' }))} />
      </Card>
      <Card style={{ gap: sp.sm }}>
        <SectionHeader title="Notes" />
        <Field label="Private notes" value={notes ?? x.notes} onChangeText={setNotes} multiline maxLength={1000} />
        <Button title="Save notes" size="sm" kind="secondary" disabled={notes === null} onPress={async () => { if (await act(supabase.from('investments').update({ notes: notes ?? '' }).eq('id', id))) setNotes(null); }} />
      </Card>
      <ErrorText text={err} />
      <Button title="Delete investment" kind="danger" onPress={async () => { if (await act(supabase.from('investments').delete().eq('id', id))) router.replace('/portfolio?view=investments'); }} />
      <Badge label="Your record only" />
      <Notice text="A record of an investment you made outside DEDRO. Not investment advice." />
    </Screen>
  );
}
