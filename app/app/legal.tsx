import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';
import { Header } from '../src/components/Header';
import { Pills, Sheet } from '../src/components/kit';
import { Badge, Button, Card, Chip, Empty, ErrorText, Field, ListRow, Notice, PageTitle, Screen, Shimmer } from '../src/components/ui';
import { errorText, supabase } from '../src/lib/supabase';
import { parseDate, useMyCompanies } from '../src/lib/useCompany';
import { ReadOnly } from '../src/components/ReadOnly';
import { canDo } from '../src/lib/venture';
import { rows, useLoad } from '../src/lib/useLoad';
import { sp } from '../src/theme';

type Kind = 'contract' | 'licence' | 'agreement' | 'ip' | 'tax' | 'other';
type L = { id: string; title: string; kind: Kind; counterparty: string; status: 'active' | 'ended'; renews_on: string | null; note: string };
const KINDS: [Kind, string][] = [['contract', 'Contract'], ['licence', 'Licence'], ['agreement', 'Agreement'], ['ip', 'IP'], ['tax', 'Tax'], ['other', 'Other']];
const days = (d: string) => Math.round((Date.parse(d + 'T00:00:00Z') - Date.parse(new Date().toISOString().slice(0, 10) + 'T00:00:00Z')) / 86400000);

/** Founder legal and compliance register with renewal reminders. Notes only, not legal advice. */
export default function Legal() {
  const { company } = useLocalSearchParams<{ company?: string }>();
  const mine = useMyCompanies(company, 'legal');
  const co = mine.current;
  const rw = canDo(co, 'legal', 'rw');
  const [sheet, setSheet] = useState(false);
  const [sel, setSel] = useState<L | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [f, setF] = useState({ title: '', kind: 'contract' as Kind, counterparty: '', renews: '', note: '' });
  const d = useLoad(async () => co ? rows(await supabase.from('legal_items').select('id,title,kind,counterparty,status,renews_on,note').eq('company_id', co.id).order('renews_on', { ascending: true, nullsFirst: false }).limit(200)) as L[] : null, [co?.id]);
  const run = async (p: PromiseLike<{ error: unknown }>) => { const { error } = await p; if (error) { setErr(errorText(error)); return false; } setErr(null); setSheet(false); d.reload(); return true; };
  const open = (x: L | null) => { setErr(null); setSel(x); setF(x ? { title: x.title, kind: x.kind, counterparty: x.counterparty, renews: x.renews_on ?? '', note: x.note } : { title: '', kind: 'contract', counterparty: '', renews: '', note: '' }); setSheet(true); };
  const save = async () => {
    if (!co) return; const dt = f.renews.trim() ? parseDate(f.renews.trim()) : null;
    if (!f.title.trim()) return setErr('Enter a title.'); if (f.renews.trim() && !dt) return setErr('Date must look like 2027-03-31.');
    const row = { title: f.title.trim(), kind: f.kind, counterparty: f.counterparty.trim(), renews_on: dt, note: f.note.trim() };
    await run(sel ? supabase.from('legal_items').update(row).eq('id', sel.id) : supabase.from('legal_items').insert({ ...row, company_id: co.id }));
  };
  if (mine.list && mine.list.length === 0) return (
    <Screen header={<Header variant="inner" />} withNav={false}><PageTitle title="Legal" />
      <Empty title={mine.hidden ? 'Not in your role' : 'No company yet'} body={mine.hidden ? 'Your role in your companies does not include this area. Ask the owner or an administrator.' : "Register a company to track its legal items."} action={mine.hidden ? undefined : <Button title="Register a company" size="sm" onPress={() => router.push('/company/new')} />} /></Screen>);
  const items = d.data ?? [];
  return (
    <Screen header={<Header variant="inner" />} withNav={false}>
      <PageTitle title="Legal and compliance" subtitle={co?.name} />
      <ReadOnly co={co} area="legal" />
      <Notice text="A register of your own contracts, licences and renewals. Not legal advice and no documents are stored." />
      {mine.list && mine.list.length > 1 ? <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: sp.sm }}>{mine.list.map((x) => <Chip key={x.id} label={x.name} active={x.id === co?.id} onPress={() => mine.setPick(x.id)} />)}</View> : null}
      <ErrorText text={err ?? d.err ?? mine.err} />
      {rw ? <Button title="Add an item" onPress={() => open(null)} /> : null}
      {!d.data ? <Shimmer width="100%" height={100} radius={12} /> : items.length === 0 ? <Empty title="Nothing tracked" body="Add contracts, licences and tax dates so renewals never surprise you." /> : (
        <Card>{items.map((x, i) => {
          const dd = x.renews_on && x.status === 'active' ? days(x.renews_on) : null;
          const badge = x.status === 'ended' ? <Badge label="Ended" tone="neutral" /> : dd === null ? undefined : dd < 0 ? <Badge label={`Overdue ${-dd}d`} tone="loss" /> : dd <= 60 ? <Badge label={`In ${dd}d`} tone="caution" /> : <Badge label={x.renews_on!} tone="neutral" />;
          return <ListRow key={x.id} first={i === 0} title={x.title} subtitle={[KINDS.find(([k]) => k === x.kind)![1], x.counterparty].filter(Boolean).join(' · ')} right={badge} onPress={rw ? () => open(x) : undefined} />;
        })}</Card>)}
      <Sheet open={sheet} onClose={() => setSheet(false)} title={sel ? 'Edit item' : 'New item'}>
        <Field label="Title" value={f.title} onChangeText={(x) => setF({ ...f, title: x })} maxLength={160} />
        <Pills value={f.kind} onChange={(k) => setF({ ...f, kind: k })} options={KINDS} />
        <Field label="With (optional)" value={f.counterparty} onChangeText={(x) => setF({ ...f, counterparty: x })} maxLength={120} />
        <Field label="Renews or expires on (optional)" hint="YYYY-MM-DD" value={f.renews} onChangeText={(x) => setF({ ...f, renews: x })} autoCapitalize="none" />
        <Field label="Note" value={f.note} onChangeText={(x) => setF({ ...f, note: x })} multiline maxLength={500} />
        <ErrorText text={err} /><Button title="Save" onPress={save} />
        {sel ? <Button title={sel.status === 'active' ? 'Mark ended' : 'Mark active'} kind="secondary" onPress={() => run(supabase.from('legal_items').update({ status: sel.status === 'active' ? 'ended' : 'active' }).eq('id', sel.id))} /> : null}
        {sel ? <Button title="Delete" kind="danger" onPress={() => run(supabase.from('legal_items').delete().eq('id', sel.id))} /> : null}
      </Sheet>
    </Screen>
  );
}
