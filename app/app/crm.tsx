import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Text, View } from 'react-native';
import { Header } from '../src/components/Header';
import { Pills, Sheet } from '../src/components/kit';
import { Badge, Button, Card, Chip, Empty, ErrorText, Field, ListRow, Notice, PageTitle, Screen, Segmented, Shimmer, StatTile } from '../src/components/ui';
import { inrShort } from '../src/lib/format';
import { errorText, supabase } from '../src/lib/supabase';
import { parseDate, useMyCompanies } from '../src/lib/useCompany';
import { ReadOnly } from '../src/components/ReadOnly';
import { canDo } from '../src/lib/venture';
import { rows, useLoad } from '../src/lib/useLoad';
import { c, sp } from '../src/theme';

const STAGES = [['lead', 'Leads'], ['contacted', 'Contacted'], ['proposal', 'Proposal'], ['won', 'Won'], ['lost', 'Lost']] as [Stage, string][];
type Stage = 'lead' | 'contacted' | 'proposal' | 'won' | 'lost';
type Contact = { id: string; name: string; email: string; phone: string; stage: Stage; value_rupees: number; follow_up_on: string | null; notes: string };
const today = () => new Date().toISOString().slice(0, 10);

/** Founder CRM: contacts moving through a sales pipeline. Private to the company owner. */
export default function Crm() {
  const { company } = useLocalSearchParams<{ company?: string }>();
  const mine = useMyCompanies(company, 'sales');
  const co = mine.current;
  const rw = canDo(co, 'sales', 'rw');
  const [stage, setStage] = useState<Stage>('lead');
  const [sheet, setSheet] = useState<'new' | 'edit' | null>(null);
  const [sel, setSel] = useState<Contact | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [f, setF] = useState({ name: '', email: '', phone: '', value: '', follow: '', notes: '' });

  const d = useLoad(async () => {
    if (!co) return null;
    const r = rows(await supabase.from('crm_contacts').select('id,name,email,phone,stage,value_rupees,follow_up_on,notes').eq('company_id', co.id).order('created_at', { ascending: false }).limit(300)) as Contact[];
    return r.map((x) => ({ ...x, value_rupees: Number(x.value_rupees) }));
  }, [co?.id]);

  const run = async (p: PromiseLike<{ error: unknown }>) => { const { error } = await p; if (error) { setErr(errorText(error)); return false; } setErr(null); setSheet(null); setSel(null); d.reload(); return true; };
  const open = (x: Contact | null) => {
    setErr(null); setSel(x);
    setF(x ? { name: x.name, email: x.email, phone: x.phone, value: x.value_rupees ? String(x.value_rupees) : '', follow: x.follow_up_on ?? '', notes: x.notes } : { name: '', email: '', phone: '', value: '', follow: '', notes: '' });
    setSheet(x ? 'edit' : 'new');
  };
  const save = async () => {
    if (!co) return;
    const name = f.name.trim(); const val = f.value.trim() ? Number(f.value.replace(/[,\s₹]/g, '')) : 0;
    const fu = f.follow.trim() ? parseDate(f.follow.trim()) : null;
    if (!name) return setErr('Enter a name.');
    if (!Number.isFinite(val) || val < 0 || val >= 1e11) return setErr('Deal value must be a number, zero or more.');
    if (f.follow.trim() && !fu) return setErr('Follow-up date must look like 2026-12-31.');
    const row = { name, email: f.email.trim(), phone: f.phone.trim(), value_rupees: val, follow_up_on: fu, notes: f.notes.trim() };
    await run(sel ? supabase.from('crm_contacts').update(row).eq('id', sel.id) : supabase.from('crm_contacts').insert({ ...row, company_id: co.id, stage }));
  };

  if (mine.list && mine.list.length === 0) return (
    <Screen header={<Header variant="inner" />} withNav={false}><PageTitle title="Customers" />
      <Empty title={mine.hidden ? 'Not in your role' : 'No company yet'} body={mine.hidden ? 'Your role in your companies does not include this area. Ask the owner or an administrator.' : "Register a company to track customers and leads."} action={mine.hidden ? undefined : <Button title="Register a company" size="sm" onPress={() => router.push('/company/new')} />} /></Screen>);
  const all = d.data ?? [];
  const shown = all.filter((x) => x.stage === stage);
  const open_ = all.filter((x) => ['lead', 'contacted', 'proposal'].includes(x.stage)).reduce((a, x) => a + x.value_rupees, 0);
  const won = all.filter((x) => x.stage === 'won').reduce((a, x) => a + x.value_rupees, 0);
  const due = all.filter((x) => x.follow_up_on && x.follow_up_on <= today() && ['lead', 'contacted', 'proposal'].includes(x.stage)).length;
  return (
    <Screen header={<Header variant="inner" />} withNav={false}>
      <PageTitle title="Customers" subtitle={co ? `${co.name} · sales pipeline` : undefined} />
      <ReadOnly co={co} area="sales" />
      {mine.list && mine.list.length > 1 ? (
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: sp.sm }}>{mine.list.map((x) => <Chip key={x.id} label={x.name} active={x.id === co?.id} onPress={() => mine.setPick(x.id)} />)}</View>
      ) : null}
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: sp.md }}>
        <StatTile label="Open pipeline" count={open_} format={inrShort} value="" loading={!d.data} />
        <StatTile label="Won" count={won} format={inrShort} value="" tone="gain" loading={!d.data} />
        <StatTile label="Follow-ups due" count={due} format={(n) => String(Math.round(n))} value="" sub="today or earlier" loading={!d.data} />
      </View>
      <Segmented value={stage} onChange={setStage} options={STAGES.map(([k, l]) => [k, `${l} ${all.filter((x) => x.stage === k).length}`] as [Stage, string])} />
      <ErrorText text={err ?? d.err ?? mine.err} />
      {rw ? <Button title={`Add to ${STAGES.find(([k]) => k === stage)![1]}`} onPress={() => open(null)} /> : null}
      {!d.data ? <Shimmer width="100%" height={100} radius={12} /> : shown.length === 0 ? <Empty title="Nobody here" body="Add a contact, then move them along as the deal progresses." /> : (
        <Card>{shown.map((x, i) => (
          <ListRow key={x.id} first={i === 0} lead={x.name} title={x.name} subtitle={[x.email, x.phone, x.follow_up_on ? `follow up ${x.follow_up_on}` : ''].filter(Boolean).join(' · ') || 'No details yet'}
            value={x.value_rupees ? inrShort(x.value_rupees) : undefined}
            right={x.follow_up_on && x.follow_up_on <= today() && ['lead', 'contacted', 'proposal'].includes(x.stage) ? <Badge label="Follow up" tone="caution" /> : undefined}
            onPress={rw ? () => open(x) : undefined} />))}</Card>)}
      <Notice text="Private to you. Customers are not shown to anyone else on DEDRO." />

      <Sheet open={sheet !== null} onClose={() => setSheet(null)} title={sel ? 'Edit contact' : 'New contact'}>
        <Field label="Name" value={f.name} onChangeText={(t) => setF({ ...f, name: t })} maxLength={120} />
        <Field label="Email" value={f.email} onChangeText={(t) => setF({ ...f, email: t })} keyboardType="email-address" autoCapitalize="none" maxLength={200} />
        <Field label="Phone" value={f.phone} onChangeText={(t) => setF({ ...f, phone: t })} keyboardType="phone-pad" maxLength={40} />
        <Field label="Deal value (₹)" value={f.value} onChangeText={(t) => setF({ ...f, value: t })} keyboardType="decimal-pad" />
        <Field label="Follow up on (optional)" hint="YYYY-MM-DD" value={f.follow} onChangeText={(t) => setF({ ...f, follow: t })} autoCapitalize="none" />
        <Field label="Notes" value={f.notes} onChangeText={(t) => setF({ ...f, notes: t })} multiline maxLength={2000} />
        {sel ? (
          <View style={{ gap: 6 }}><Text style={{ color: c.muted, fontSize: 13, fontWeight: '600' }}>Stage</Text>
            <Pills value={sel.stage} onChange={(k) => run(supabase.from('crm_contacts').update({ stage: k }).eq('id', sel.id))} options={STAGES} /></View>
        ) : null}
        <ErrorText text={err} />
        <Button title="Save" onPress={save} />
        {sel ? <Button title="Delete contact" kind="danger" onPress={() => run(supabase.from('crm_contacts').delete().eq('id', sel.id))} /> : null}
      </Sheet>
    </Screen>
  );
}
