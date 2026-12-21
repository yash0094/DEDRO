import { useState } from 'react';
import { Text, View } from 'react-native';
import { useAuth } from '../lib/auth';
import { inrShort } from '../lib/format';
import { errorText, supabase } from '../lib/supabase';
import { monthlySip, nextSip, sipDue, type Sip } from '../lib/vault';
import { rows, useLoad } from '../lib/useLoad';
import { c, num, sp } from '../theme';
import { day, Pills, Sheet } from './kit';
import { Badge, Button, Card, Empty, ErrorText, Field, ListRow, Notice, SectionHeader, Shimmer } from './ui';

const CATS: [string, string][] = [['Mutual fund', 'Fund'], ['Equity', 'Equity'], ['Bonds', 'Bonds'], ['Commodity', 'Commodity'], ['Private company', 'Private'], ['Other', 'Other']];
type Plan = Sip & { category: string };
type Contribution = { id: string; name: string; amount: number; invested_on: string; sip_id: string };

/**
 * MONTHLY SIP: plans you set up, what they add up to, the next date, and each month's contribution.
 * A contribution is recorded by you with one tap (it becomes a normal investment). Nothing is debited automatically:
 * automatic debit needs a real payment mandate, which this demo does not have.
 */
export function SipCard({ hide, onChanged }: { hide: boolean; onChanged: () => void }) {
  const { uid, isGuest } = useAuth();
  const q = useLoad(async () => {
    const [p, i] = await Promise.all([
      supabase.from('sip_plans').select('id,name,amount,day_of_month,active,started_on,category').order('created_at'),
      supabase.from('investments').select('id,name,amount,invested_on,sip_id').not('sip_id', 'is', null).order('invested_on', { ascending: false }).limit(60),
    ]);
    return { plans: (rows(p) as Plan[]).map((x) => ({ ...x, amount: Number(x.amount) })), history: (rows(i) as Contribution[]).map((x) => ({ ...x, amount: Number(x.amount) })) };
  }, [uid]);
  const [open, setOpen] = useState(false);
  const [f, setF] = useState({ name: '', amount: '', day: '5', category: 'Mutual fund' });
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const today = new Date().toISOString().slice(0, 10);
  const d = q.data;
  const m = (n: number) => (hide ? '••••' : inrShort(n));

  async function create() {
    const amount = Number(f.amount.replace(/[^0-9.]/g, '')), dom = Math.floor(Number(f.day));
    if (f.name.trim().length < 2) return setErr('Give the plan a name.');
    if (!(amount > 0)) return setErr('Enter the monthly amount in rupees.');
    if (!(dom >= 1 && dom <= 28)) return setErr('Pick a day between 1 and 28.');
    setBusy(true); setErr(null);
    const { error } = await supabase.from('sip_plans').insert({ name: f.name.trim(), amount, day_of_month: dom, category: f.category });
    setBusy(false);
    if (error) return setErr(errorText(error));
    setOpen(false); setF({ name: '', amount: '', day: '5', category: 'Mutual fund' }); q.reload();
  }
  async function toggle(p: Plan) { const { error } = await supabase.from('sip_plans').update({ active: !p.active }).eq('id', p.id); if (error) setErr(errorText(error)); else q.reload(); }
  async function remove(p: Plan) { const { error } = await supabase.from('sip_plans').delete().eq('id', p.id); if (error) setErr(errorText(error)); else q.reload(); }
  async function record(p: Plan) {
    const { error } = await supabase.from('investments').insert({ name: p.name, category: p.category, amount: p.amount, invested_on: today, risk: 'medium', sip_id: p.id });
    if (error) return setErr(errorText(error));
    q.reload(); onChanged();
  }

  return (
    <Card style={{ gap: sp.md }}>
      <SectionHeader title="Monthly SIP" caption="Where you invest every month" action={isGuest ? undefined : '+ New plan'} onAction={() => { setErr(null); setOpen(true); }} />
      <ErrorText text={err || q.err} />
      {!d ? <Shimmer width="100%" height={80} radius={12} /> : d.plans.length === 0 ? (
        <Empty icon="coins" title="No SIP plan yet" body="Add a plan for money you invest on a fixed day each month, then record each contribution here." action={isGuest ? undefined : <Button title="New SIP plan" size="sm" onPress={() => setOpen(true)} />} />
      ) : (<>
        <View style={{ flexDirection: 'row', gap: sp.lg }}>
          <View style={{ flex: 1 }}><Text style={{ color: c.faint, fontSize: 12 }}>Every month</Text><Text style={[{ color: c.ink, fontSize: 22, fontWeight: '800' }, num]}>{m(monthlySip(d.plans))}</Text></View>
          <View style={{ flex: 1 }}><Text style={{ color: c.faint, fontSize: 12 }}>Active plans</Text><Text style={[{ color: c.ink, fontSize: 22, fontWeight: '800' }, num]}>{d.plans.filter((p) => p.active).length}</Text></View>
        </View>
        {d.plans.map((p, i) => {
          const months = d.history.filter((h) => h.sip_id === p.id).map((h) => h.invested_on.slice(0, 7));
          const due = sipDue(p, months, today);
          return (
            <ListRow key={p.id} first={i === 0} lead={p.name} title={p.name} subtitle={p.active ? `Next: ${day(nextSip(p, today))} · ${p.category}` : 'Paused'} value={m(p.amount)}
              right={<View style={{ flexDirection: 'row', gap: 6, alignItems: 'center' }}>
                {due ? <Button title="Record" size="sm" onPress={() => record(p)} /> : p.active ? <Badge label="On track" tone="gain" /> : null}
                <Button title={p.active ? 'Pause' : 'Resume'} size="sm" kind="secondary" onPress={() => toggle(p)} />
                <Button title="Delete" size="sm" kind="danger" onPress={() => remove(p)} />
              </View>} />
          );
        })}
        <Text style={{ color: c.faint, fontSize: 12, fontWeight: '800', letterSpacing: 1, marginTop: sp.sm }}>CONTRIBUTION HISTORY</Text>
        {d.history.length === 0 ? <Text style={{ color: c.faint }}>No contributions recorded yet.</Text> : d.history.slice(0, 5).map((h, i) => <ListRow key={h.id} first={i === 0} lead="↑" title={h.name} subtitle={day(h.invested_on)} value={m(h.amount)} />)}
        <Notice text="SIP debits are not automatic in this demo. Tap Record when you invest; it is saved in your investments." />
      </>)}

      <Sheet open={open} onClose={() => setOpen(false)} title="New SIP plan" subtitle="A monthly amount you plan to invest">
        <Field label="Plan name" value={f.name} onChangeText={(v) => setF({ ...f, name: v })} maxLength={80} placeholder="e.g. Index fund" />
        <Field label="Amount each month (₹)" value={f.amount} onChangeText={(v) => setF({ ...f, amount: v })} keyboardType="numeric" />
        <Field label="Day of month (1 to 28)" value={f.day} onChangeText={(v) => setF({ ...f, day: v.replace(/[^0-9]/g, '').slice(0, 2) })} keyboardType="numeric" />
        <Pills value={f.category} onChange={(v) => setF({ ...f, category: String(v) })} options={CATS} />
        <ErrorText text={err} />
        <Button title="Save plan" busy={busy} onPress={create} />
      </Sheet>
    </Card>
  );
}
