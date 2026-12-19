import { useState } from 'react';
import { Text, View } from 'react-native';
import { Header } from '../src/components/Header';
import { Pills, Progress, Sheet } from '../src/components/kit';
import { Button, Card, Empty, ErrorText, Field, PageTitle, Screen, Shimmer } from '../src/components/ui';
import { useAuth } from '../src/lib/auth';
import { inrShort } from '../src/lib/format';
import { errorText, supabase } from '../src/lib/supabase';
import { rows, useLoad } from '../src/lib/useLoad';
import { c, sp } from '../src/theme';

type G = { id: string; title: string; kind: string; target: number; saved: number; due_on: string | null };
/** Savings, investment or portfolio goals with a target and date. Track progress; update or delete. */
export default function Goals() {
  const { uid } = useAuth();
  const [open, setOpen] = useState(false);
  const [f, setF] = useState({ title: '', kind: 'savings', target: '', saved: '', due_on: '' });
  const [upd, setUpd] = useState<Record<string, string>>({});
  const [err, setErr] = useState<string | null>(null);
  const d = useLoad(async () => rows(await supabase.from('goals').select('*').eq('user_id', uid).order('created_at')) as G[], [uid]);
  const act = async (p: PromiseLike<{ error: unknown }>) => { const { error } = await p; if (error) { setErr(errorText(error)); return false; } setErr(null); d.reload(); return true; };
  return (
    <Screen header={<Header variant="inner" />} withNav={false}>
      <PageTitle title="Goals" subtitle="Targets for saving and investing."><Button title="New goal" size="sm" onPress={() => setOpen(true)} /></PageTitle>
      <ErrorText text={err || d.err} />
      {!d.data ? <Shimmer width="100%" height={160} radius={12} /> : d.data.length === 0 ? <Empty title="No goals yet" body="Set a target and a date, then track how close you are." /> : d.data.map((g) => {
        const pct = Number(g.saved) / Number(g.target);
        const left = g.due_on ? Math.ceil((new Date(g.due_on).getTime() - Date.now()) / (30.44 * 864e5)) : null;
        const perMonth = left && left > 0 ? Math.max(0, (Number(g.target) - Number(g.saved)) / left) : null;
        return (
          <Card key={g.id} style={{ gap: sp.sm }}>
            <Progress label={g.title} right={`${Math.round(pct * 100)}%`} value={pct} tone="gain" />
            <Text style={{ color: c.faint, fontSize: 12.5 }}>{inrShort(Number(g.saved))} of {inrShort(Number(g.target))} · {g.kind}{g.due_on ? ` · by ${g.due_on}` : ''}{perMonth ? ` · about ${inrShort(perMonth)} a month to finish` : ''}</Text>
            <View style={{ flexDirection: 'row', gap: sp.sm, alignItems: 'flex-end' }}>
              <View style={{ flex: 1 }}><Field label="Saved so far (₹)" value={upd[g.id] ?? ''} onChangeText={(v) => setUpd({ ...upd, [g.id]: v })} keyboardType="decimal-pad" placeholder={String(g.saved)} /></View>
              <Button title="Update" size="sm" kind="secondary" disabled={!upd[g.id]} onPress={() => act(supabase.from('goals').update({ saved: Number(upd[g.id]) }).eq('id', g.id))} />
              <Button title="Delete" size="sm" kind="danger" onPress={() => act(supabase.from('goals').delete().eq('id', g.id))} />
            </View>
          </Card>
        );
      })}
      <Sheet open={open} onClose={() => setOpen(false)} title="New goal">
        <Field label="Name" value={f.title} onChangeText={(v) => setF({ ...f, title: v })} maxLength={60} placeholder="e.g. Emergency reserve" />
        <Pills value={f.kind} onChange={(v) => setF({ ...f, kind: v })} options={[['savings', 'Savings'], ['investment', 'Investment'], ['portfolio', 'Portfolio']]} />
        <Field label="Target (₹)" value={f.target} onChangeText={(v) => setF({ ...f, target: v })} keyboardType="decimal-pad" />
        <Field label="Saved so far (₹)" value={f.saved} onChangeText={(v) => setF({ ...f, saved: v })} keyboardType="decimal-pad" />
        <Field label="By (optional)" value={f.due_on} onChangeText={(v) => setF({ ...f, due_on: v })} placeholder="YYYY-MM-DD" />
        <ErrorText text={err} />
        <Button title="Create goal" disabled={f.title.trim().length < 2 || !Number(f.target)} onPress={async () => { if (await act(supabase.from('goals').insert({ title: f.title.trim(), kind: f.kind, target: Number(f.target), saved: Number(f.saved) || 0, due_on: /^\d{4}-\d{2}-\d{2}$/.test(f.due_on) ? f.due_on : null }))) { setOpen(false); setF({ title: '', kind: 'savings', target: '', saved: '', due_on: '' }); } }} />
      </Sheet>
    </Screen>
  );
}
