import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Text, View } from 'react-native';
import { Header } from '../src/components/Header';
import { ago, Sheet } from '../src/components/kit';
import { Badge, Button, Card, Chip, Empty, ErrorText, Field, ListRow, Notice, PageTitle, Screen, Shimmer } from '../src/components/ui';
import { useMode } from '../src/lib/mode';
import { errorText, supabase } from '../src/lib/supabase';
import { useMyCompanies } from '../src/lib/useCompany';
import { canDo } from '../src/lib/venture';
import { rows, useLoad } from '../src/lib/useLoad';
import { c, sp } from '../src/theme';

type U = { id: string; title: string; body: string; income_rupees: number | null; expense_rupees: number | null; created_at: string; company: { name: string } | null };
const inr = (n: number) => '₹' + Math.round(n).toLocaleString('en-IN');

/** Founders write investor updates; investors read updates from companies they showed interest in. */
export default function Updates() {
  const mode = useMode();
  const { company } = useLocalSearchParams<{ company?: string }>();
  const mine = useMyCompanies(company, 'updates');
  const co = mine.current;
  const founder = mode === 'founder';
  const rw = founder && canDo(co, 'updates', 'rw');
  const [sheet, setSheet] = useState(false);
  const [open, setOpen] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [f, setF] = useState({ title: '', body: '', snap: false });
  const d = useLoad(async () => {
    let qy = supabase.from('company_updates').select('id,title,body,income_rupees,expense_rupees,created_at,company:companies(name)').order('created_at', { ascending: false }).limit(100);
    if (founder) { if (!co) return null; qy = qy.eq('company_id', co.id); }
    return rows(await qy) as unknown as U[];
  }, [founder, co?.id]);

  const post = async () => {
    if (!co) return;
    if (f.title.trim().length < 3) return setErr('Give the update a title (3+ letters).');
    let income: number | null = null, expense: number | null = null;
    if (f.snap) {
      const { data } = await supabase.rpc('company_books', { p: co.id });
      const b = (data ?? {}) as { income?: number; expense?: number };
      income = Number(b.income ?? 0); expense = Number(b.expense ?? 0);
    }
    const { error } = await supabase.from('company_updates').insert({ company_id: co.id, title: f.title.trim(), body: f.body.trim(), income_rupees: income, expense_rupees: expense });
    if (error) return setErr(errorText(error));
    setErr(null); setSheet(false); setF({ title: '', body: '', snap: false }); d.reload();
  };
  const del = async (id: string) => { const { error } = await supabase.from('company_updates').delete().eq('id', id); if (error) setErr(errorText(error)); else d.reload(); };

  if (founder && mine.list && mine.list.length === 0) return (
    <Screen header={<Header variant="inner" />} withNav={false}><PageTitle title="Investor updates" />
      <Empty title={mine.hidden ? 'Not in your role' : 'No company yet'} body={mine.hidden ? 'Your role in your companies does not include investor updates. Ask the owner or an administrator.' : "Register a company to send updates to investors."} action={mine.hidden ? undefined : <Button title="Register a company" size="sm" onPress={() => router.push('/company/new')} />} /></Screen>);
  const items = d.data ?? [];
  return (
    <Screen header={<Header variant="inner" />} withNav={false}>
      <PageTitle title={founder ? 'Investor updates' : 'Company updates'} subtitle={founder ? co?.name : 'From companies you showed interest in'} />
      <Notice text={founder ? 'Only you and investors who registered interest in your fundraising can read these. The profit snapshot comes from your own ledger.' : 'You see updates only from companies where you registered interest. Figures are the founder’s own, not audited.'} />
      {founder && mine.list && mine.list.length > 1 ? <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: sp.sm }}>{mine.list.map((x) => <Chip key={x.id} label={x.name} active={x.id === co?.id} onPress={() => mine.setPick(x.id)} />)}</View> : null}
      <ErrorText text={err ?? d.err ?? mine.err} />
      {rw ? <Button title="Write an update" onPress={() => { setErr(null); setSheet(true); }} /> : null}
      {!d.data && !d.err ? <Shimmer width="100%" height={100} radius={12} /> : items.length === 0 ? (
        <Empty title={founder ? 'No updates yet' : 'Nothing yet'} body={founder ? 'Share progress with investors every month. It builds trust.' : 'Pledge to a company’s fundraising round and its updates appear here.'}
          action={founder ? undefined : <Button title="Browse capital" size="sm" onPress={() => router.push('/capital')} />} />
      ) : (
        <Card>{items.map((x, i) => (
          <View key={x.id}>
            <ListRow first={i === 0} title={x.title} subtitle={[founder ? null : x.company?.name, ago(x.created_at)].filter(Boolean).join(' · ')}
              right={x.income_rupees !== null ? <Badge label="Figures" tone="neutral" /> : undefined} onPress={() => setOpen(open === x.id ? null : x.id)} />
            {open === x.id ? (
              <View style={{ paddingHorizontal: sp.lg, paddingBottom: sp.lg, gap: sp.sm }}>
                {x.body ? <Text style={{ color: c.ink, fontSize: 14, lineHeight: 21 }}>{x.body}</Text> : null}
                {x.income_rupees !== null ? <Text style={{ color: c.muted, fontSize: 13 }}>Income {inr(x.income_rupees)} · Expenses {inr(x.expense_rupees ?? 0)} · Profit {inr(x.income_rupees - (x.expense_rupees ?? 0))}</Text> : null}
                {rw ? <Button title="Delete" kind="danger" size="sm" onPress={() => del(x.id)} /> : null}
              </View>
            ) : null}
          </View>))}</Card>)}
      <Sheet open={sheet} onClose={() => setSheet(false)} title="New update">
        <Field label="Title" value={f.title} onChangeText={(x) => setF({ ...f, title: x })} maxLength={120} />
        <Field label="What happened" value={f.body} onChangeText={(x) => setF({ ...f, body: x })} multiline maxLength={4000} />
        <Chip label={f.snap ? 'Profit snapshot attached' : 'Attach profit snapshot from my ledger'} active={f.snap} onPress={() => setF({ ...f, snap: !f.snap })} />
        <ErrorText text={err} /><Button title="Send update" onPress={post} />
      </Sheet>
    </Screen>
  );
}
