import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Text, View } from 'react-native';
import { Header } from '../src/components/Header';
import { Pills, Progress, Sheet } from '../src/components/kit';
import { Badge, Button, Card, Chip, Empty, ErrorText, Field, ListRow, Notice, PageTitle, Screen, Shimmer, StatTile } from '../src/components/ui';
import { ownership, round } from '../src/lib/captable';
import { inrShort } from '../src/lib/format';
import { errorText, supabase } from '../src/lib/supabase';
import { useMyCompanies } from '../src/lib/useCompany';
import { ReadOnly } from '../src/components/ReadOnly';
import { canDo } from '../src/lib/venture';
import { rows, useLoad } from '../src/lib/useLoad';
import { c, sp } from '../src/theme';

type Kind = 'founder' | 'investor' | 'employee_pool' | 'other';
type H = { id: string; name: string; kind: Kind; shares: number; note: string };
const KINDS: [Kind, string][] = [['founder', 'Founder'], ['investor', 'Investor'], ['employee_pool', 'Employee pool'], ['other', 'Other']];
const n = (s: string) => Number(s.replace(/[,\s₹]/g, ''));

/** Founder cap table: who owns how many shares, and what a new round would do to it. Private to the owner. */
export default function Cap() {
  const { company } = useLocalSearchParams<{ company?: string }>();
  const mine = useMyCompanies(company, 'governance');
  const co = mine.current;
  const rw = canDo(co, 'governance', 'rw');
  const [sheet, setSheet] = useState(false);
  const [sel, setSel] = useState<H | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [f, setF] = useState({ name: '', kind: 'founder' as Kind, shares: '', note: '' });
  const [sim, setSim] = useState({ invest: '', pre: '' });

  const d = useLoad(async () => {
    if (!co) return null;
    return (rows(await supabase.from('cap_holders').select('id,name,kind,shares,note').eq('company_id', co.id).order('shares', { ascending: false }).limit(200)) as H[]).map((x) => ({ ...x, shares: Number(x.shares) }));
  }, [co?.id]);
  const run = async (p: PromiseLike<{ error: unknown }>) => { const { error } = await p; if (error) { setErr(errorText(error)); return false; } setErr(null); setSheet(false); d.reload(); return true; };
  const open = (x: H | null) => { setErr(null); setSel(x); setF(x ? { name: x.name, kind: x.kind, shares: String(x.shares), note: x.note } : { name: '', kind: 'founder', shares: '', note: '' }); setSheet(true); };
  const save = async () => {
    if (!co) return; const shares = n(f.shares);
    if (!f.name.trim()) return setErr('Enter a name.');
    if (!Number.isInteger(shares) || shares <= 0 || shares >= 1e12) return setErr('Shares must be a whole number above zero.');
    const row = { name: f.name.trim(), kind: f.kind, shares, note: f.note.trim() };
    await run(sel ? supabase.from('cap_holders').update(row).eq('id', sel.id) : supabase.from('cap_holders').insert({ ...row, company_id: co.id }));
  };

  if (mine.list && mine.list.length === 0) return (
    <Screen header={<Header variant="inner" />} withNav={false}><PageTitle title="Cap table" />
      <Empty title={mine.hidden ? 'Not in your role' : 'No company yet'} body={mine.hidden ? 'Your role in your companies does not include this area. Ask the owner or an administrator.' : "Register a company to keep its cap table."} action={mine.hidden ? undefined : <Button title="Register a company" size="sm" onPress={() => router.push('/company/new')} />} /></Screen>);
  const o = ownership(d.data ?? []);
  const sm = round(o.total, n(sim.invest), n(sim.pre));
  return (
    <Screen header={<Header variant="inner" />} withNav={false}>
      <PageTitle title="Cap table" subtitle={co?.name} />
      <ReadOnly co={co} area="governance" />
      <Notice text="A record for your own planning. It is not a legal share register." />
      {mine.list && mine.list.length > 1 ? <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: sp.sm }}>{mine.list.map((x) => <Chip key={x.id} label={x.name} active={x.id === co?.id} onPress={() => mine.setPick(x.id)} />)}</View> : null}
      <ErrorText text={err ?? d.err ?? mine.err} />
      <View style={{ flexDirection: 'row', gap: sp.md, flexWrap: 'wrap' }}>
        <StatTile label="Total shares" count={o.total} format={(x) => Math.round(x).toLocaleString('en-IN')} value="" loading={!d.data} />
        <StatTile label="Holders" count={o.rows.length} format={(x) => String(Math.round(x))} value="" loading={!d.data} />
      </View>
      {rw ? <Button title="Add a holder" onPress={() => open(null)} /> : null}
      {!d.data ? <Shimmer width="100%" height={100} radius={12} /> : o.rows.length === 0 ? <Empty title="No holders yet" body="Add the founders first, then investors and the employee pool." /> : (
        <Card style={{ gap: sp.md }}>{o.rows.map((x) => (
          <View key={x.id} style={{ gap: 6 }}>
            <ListRow first title={x.name} subtitle={`${x.shares.toLocaleString('en-IN')} shares`} value={`${x.pct}%`} right={<Badge label={KINDS.find(([k]) => k === x.kind)![1]} tone="blue" />} onPress={rw ? () => open(x) : undefined} />
            <Progress value={x.pct / 100} />
          </View>))}</Card>)}

      {o.total > 0 ? (
        <Card style={{ gap: sp.sm }}>
          <Text style={{ color: c.ink, fontWeight: '800' }}>What would a new round do?</Text>
          <Field label="Money raised (₹)" value={sim.invest} onChangeText={(x) => setSim({ ...sim, invest: x })} keyboardType="decimal-pad" />
          <Field label="Valuation before the round (₹)" value={sim.pre} onChangeText={(x) => setSim({ ...sim, pre: x })} keyboardType="decimal-pad" />
          {sm ? <Text style={{ color: c.muted, lineHeight: 20 }}>New shares: {sm.newShares.toLocaleString('en-IN')} at {inrShort(sm.price)} each. The new investor would own {sm.investorPct}%; everyone else's share falls by that proportion. After the round: {inrShort(n(sim.pre) + n(sim.invest))}.</Text> : <Text style={{ color: c.faint, fontSize: 13 }}>Fill both boxes to see the effect. An illustration only.</Text>}
        </Card>) : null}

      <Sheet open={sheet} onClose={() => setSheet(false)} title={sel ? 'Edit holder' : 'Add a holder'}>
        <Field label="Name" value={f.name} onChangeText={(x) => setF({ ...f, name: x })} maxLength={120} />
        <Pills value={f.kind} onChange={(k) => setF({ ...f, kind: k })} options={KINDS} />
        <Field label="Shares" value={f.shares} onChangeText={(x) => setF({ ...f, shares: x })} keyboardType="number-pad" />
        <Field label="Note (optional)" value={f.note} onChangeText={(x) => setF({ ...f, note: x })} maxLength={300} />
        <ErrorText text={err} /><Button title="Save" onPress={save} />
        {sel ? <Button title="Remove holder" kind="danger" onPress={() => run(supabase.from('cap_holders').delete().eq('id', sel.id))} /> : null}
      </Sheet>
    </Screen>
  );
}
