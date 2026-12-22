import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Text, View } from 'react-native';
import { Header } from '../src/components/Header';
import { Pills, Sheet } from '../src/components/kit';
import { Badge, Button, Card, Chip, Empty, ErrorText, Field, ListRow, Notice, PageTitle, Screen, Segmented, Shimmer, StatTile } from '../src/components/ui';
import { inr } from '../src/lib/calc';
import { inrShort } from '../src/lib/format';
import { errorText, supabase } from '../src/lib/supabase';
import { parseAmount, parseDate, useMyCompanies } from '../src/lib/useCompany';
import { ReadOnly } from '../src/components/ReadOnly';
import { canDo } from '../src/lib/venture';
import { rows, useLoad } from '../src/lib/useLoad';
import { c, sp } from '../src/theme';

type Tab = 'overview' | 'ledger' | 'invoices';
type Entry = { id: string; kind: 'income' | 'expense'; amount_rupees: number; category: string; note: string; on_date: string; invoice_id: string | null };
type Inv = { id: string; number: string; amount_rupees: number; due_on: string; status: 'draft' | 'sent' | 'paid' | 'void'; contact_id: string | null; crm_contacts: { name: string } | null };
type Books = { income: number; expense: number; receivable: number; overdue: number; pipeline: number };
const today = () => new Date().toISOString().slice(0, 10);
const TONE = { draft: 'neutral', sent: 'blue', paid: 'gain', void: 'loss' } as const;

/** Founder finance: a simple ledger and invoices for one of your companies. Bookkeeping notes only, no payments move. */
export default function Books() {
  const { company } = useLocalSearchParams<{ company?: string }>();
  const mine = useMyCompanies(company, 'finance');
  const co = mine.current;
  const rw = canDo(co, 'finance', 'rw');
  const [tab, setTab] = useState<Tab>('overview');
  const [sheet, setSheet] = useState<'entry' | 'invoice' | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [e, setE] = useState({ kind: 'income' as 'income' | 'expense', amount: '', category: '', note: '', date: '' });
  const [v, setV] = useState({ number: '', amount: '', due: '', contact: '' });

  const d = useLoad(async () => {
    if (!co) return null;
    const [b, l, i, ct] = await Promise.all([
      supabase.rpc('company_books', { p: co.id }),
      supabase.from('ledger').select('id,kind,amount_rupees,category,note,on_date,invoice_id').eq('company_id', co.id).order('on_date', { ascending: false }).order('created_at', { ascending: false }).limit(100),
      supabase.from('invoices').select('id,number,amount_rupees,due_on,status,contact_id,crm_contacts(name)').eq('company_id', co.id).order('created_at', { ascending: false }).limit(100),
      supabase.from('crm_contacts').select('id,name').eq('company_id', co.id).order('name').limit(50),
    ]);
    if (b.error) throw b.error;
    const n = (x: unknown) => Number(x ?? 0);
    const bk = (b.data ?? {}) as Partial<Books>;
    return {
      books: { income: n(bk.income), expense: n(bk.expense), receivable: n(bk.receivable), overdue: n(bk.overdue), pipeline: n(bk.pipeline) },
      ledger: (rows(l) as Entry[]).map((x) => ({ ...x, amount_rupees: n(x.amount_rupees) })),
      invoices: (rows(i) as unknown as Inv[]).map((x) => ({ ...x, amount_rupees: n(x.amount_rupees) })),
      contacts: rows(ct) as { id: string; name: string }[],
    };
  }, [co?.id]);

  const run = async (p: PromiseLike<{ error: unknown }>) => { const { error } = await p; if (error) { setErr(errorText(error)); return false; } setErr(null); setSheet(null); d.reload(); return true; };

  const addEntry = async () => {
    const amt = parseAmount(e.amount); const date = e.date.trim() ? parseDate(e.date.trim()) : today();
    if (!co) return;
    if (!amt) return setErr('Enter an amount above zero.');
    if (!date) return setErr('Date must look like 2026-12-31.');
    if (await run(supabase.from('ledger').insert({ company_id: co.id, kind: e.kind, amount_rupees: amt, category: e.category.trim() || 'General', note: e.note.trim(), on_date: date })))
      setE({ kind: e.kind, amount: '', category: '', note: '', date: '' });
  };
  const addInvoice = async () => {
    if (!co || !d.data) return;
    const amt = parseAmount(v.amount); const due = v.due.trim() ? parseDate(v.due.trim()) : null;
    const number = v.number.trim() || `INV-${d.data.invoices.length + 1}`;
    if (!amt) return setErr('Enter an amount above zero.');
    if (v.due.trim() && !due) return setErr('Due date must look like 2026-12-31.');
    const row: Record<string, unknown> = { company_id: co.id, number, amount_rupees: amt, contact_id: v.contact || null };
    if (due) row.due_on = due;
    if (await run(supabase.from('invoices').insert(row))) setV({ number: '', amount: '', due: '', contact: '' });
  };
  const setStatus = (id: string, status: string) => run(supabase.from('invoices').update({ status }).eq('id', id));

  if (mine.list && mine.list.length === 0) return (
    <Screen header={<Header variant="inner" />} withNav={false}><PageTitle title="Finance" />
      <Empty title={mine.hidden ? 'Not in your role' : 'No company yet'} body={mine.hidden ? 'Your role in your companies does not include this area. Ask the owner or an administrator.' : "Register a company to keep its books."} action={mine.hidden ? undefined : <Button title="Register a company" size="sm" onPress={() => router.push('/company/new')} />} /></Screen>);
  const bk = d.data?.books;
  return (
    <Screen header={<Header variant="inner" />} withNav={false}>
      <PageTitle title="Finance" subtitle={co ? co.name : undefined} />
      <ReadOnly co={co} area="finance" />
      <Notice text="Bookkeeping notes only. DEDRO does not move money, send invoices or file tax." />
      {mine.list && mine.list.length > 1 ? (
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: sp.sm }}>{mine.list.map((x) => <Chip key={x.id} label={x.name} active={x.id === co?.id} onPress={() => mine.setPick(x.id)} />)}</View>
      ) : null}
      <Segmented value={tab} onChange={setTab} options={[['overview', 'Overview'], ['ledger', 'Ledger'], ['invoices', 'Invoices']]} />
      <ErrorText text={err ?? d.err ?? mine.err} />
      {!d.data ? <Shimmer width="100%" height={120} radius={12} /> : null}

      {d.data && tab === 'overview' ? (
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: sp.md }}>
          <StatTile label="Income" count={bk!.income} format={inrShort} value="" tone="gain" />
          <StatTile label="Expenses" count={bk!.expense} format={inrShort} value="" />
          <StatTile label="Profit" count={bk!.income - bk!.expense} format={inrShort} value="" sub="income minus expenses" tone={bk!.income - bk!.expense >= 0 ? 'gain' : 'loss'} />
          <StatTile label="To collect" count={bk!.receivable} format={inrShort} value="" sub={bk!.overdue ? `${bk!.overdue} overdue` : 'sent invoices'} onPress={() => setTab('invoices')} />
          <StatTile label="Sales pipeline" count={bk!.pipeline} format={inrShort} value="" sub="open leads" onPress={() => router.push(`/crm?company=${co?.id}`)} />
        </View>
      ) : null}

      {d.data && tab === 'ledger' ? (
        <>
          {rw ? <Button title="Add income or expense" onPress={() => { setErr(null); setSheet('entry'); }} /> : null}
          {d.data.ledger.length === 0 ? <Empty title="Nothing recorded" body="Add your first income or expense." /> : (
            <Card>{d.data.ledger.map((x, i) => (
              <ListRow key={x.id} first={i === 0} title={x.category} subtitle={`${x.on_date}${x.note ? ' · ' + x.note : ''}`}
                value={`${x.kind === 'income' ? '+' : '−'}${inr(Number(x.amount_rupees))}`} tone={x.kind === 'income' ? 'gain' : 'loss'}
                right={x.invoice_id ? <Badge label="Invoice" tone="blue" /> : rw ? <Button title="Delete" size="sm" kind="secondary" onPress={() => run(supabase.from('ledger').delete().eq('id', x.id))} /> : undefined} />))}
            </Card>)}
        </>
      ) : null}

      {d.data && tab === 'invoices' ? (
        <>
          {rw ? <Button title="New invoice" onPress={() => { setErr(null); setSheet('invoice'); }} /> : null}
          {d.data.invoices.length === 0 ? <Empty title="No invoices" body="Create one, mark it sent, then paid. Paid invoices add income to the ledger." /> : d.data.invoices.map((x) => (
            <Card key={x.id} style={{ gap: sp.sm }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: sp.sm }}>
                <Text style={{ color: c.ink, fontWeight: '700', flex: 1 }}>{x.number} · {inr(Number(x.amount_rupees))}</Text>
                <Badge label={x.status === 'sent' && x.due_on < today() ? 'Overdue' : x.status[0].toUpperCase() + x.status.slice(1)} tone={x.status === 'sent' && x.due_on < today() ? 'caution' : TONE[x.status]} />
              </View>
              <Text style={{ color: c.faint, fontSize: 12.5 }}>{x.crm_contacts?.name ?? 'No customer'} · due {x.due_on}</Text>
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: sp.sm }}>
                {rw && x.status === 'draft' ? <Button title="Mark sent" size="sm" onPress={() => setStatus(x.id, 'sent')} /> : null}
                {rw && x.status === 'sent' ? <Button title="Mark paid" size="sm" onPress={() => setStatus(x.id, 'paid')} /> : null}
                {rw && (x.status === 'draft' || x.status === 'sent') ? <Button title="Void" size="sm" kind="secondary" onPress={() => setStatus(x.id, 'void')} /> : null}
                {rw && x.status === 'draft' ? <Button title="Delete" size="sm" kind="danger" onPress={() => run(supabase.from('invoices').delete().eq('id', x.id))} /> : null}
              </View>
            </Card>))}
        </>
      ) : null}

      <Sheet open={sheet === 'entry'} onClose={() => setSheet(null)} title="Add to ledger">
        <Pills value={e.kind} onChange={(k) => setE({ ...e, kind: k })} options={[['income', 'Income'], ['expense', 'Expense']]} />
        <Field label="Amount (₹)" value={e.amount} onChangeText={(t) => setE({ ...e, amount: t })} keyboardType="decimal-pad" placeholder="5000" />
        <Field label="Category" value={e.category} onChangeText={(t) => setE({ ...e, category: t })} placeholder="Rent, Sales, Software" maxLength={60} />
        <Field label="Note (optional)" value={e.note} onChangeText={(t) => setE({ ...e, note: t })} maxLength={300} />
        <Field label="Date (optional)" hint="YYYY-MM-DD. Blank means today." value={e.date} onChangeText={(t) => setE({ ...e, date: t })} placeholder={today()} autoCapitalize="none" />
        <ErrorText text={err} />
        <Button title="Save entry" onPress={addEntry} />
      </Sheet>
      <Sheet open={sheet === 'invoice'} onClose={() => setSheet(null)} title="New invoice" subtitle="Starts as a draft.">
        <Field label="Invoice number (optional)" value={v.number} onChangeText={(t) => setV({ ...v, number: t })} placeholder={`INV-${(d.data?.invoices.length ?? 0) + 1}`} maxLength={40} autoCapitalize="characters" />
        <Field label="Amount (₹)" value={v.amount} onChangeText={(t) => setV({ ...v, amount: t })} keyboardType="decimal-pad" />
        <Field label="Due date (optional)" hint="YYYY-MM-DD. Blank means 14 days." value={v.due} onChangeText={(t) => setV({ ...v, due: t })} autoCapitalize="none" />
        {d.data && d.data.contacts.length ? (
          <View style={{ gap: 6 }}><Text style={{ color: c.muted, fontSize: 13, fontWeight: '600' }}>Customer (optional)</Text>
            <Pills value={v.contact || null} onChange={(k) => setV({ ...v, contact: v.contact === k ? '' : String(k) })} options={d.data.contacts.map((x) => [x.id, x.name] as [string, string])} /></View>
        ) : null}
        <ErrorText text={err} />
        <Button title="Create invoice" onPress={addInvoice} />
      </Sheet>
    </Screen>
  );
}
