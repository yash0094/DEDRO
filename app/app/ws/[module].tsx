import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Text, View } from 'react-native';
import { CompanySwitcher } from '../../src/components/CompanySwitcher';
import { Header } from '../../src/components/Header';
import { Pills, Sheet, day, dayTime } from '../../src/components/kit';
import { Badge, Button, Card, Empty, ErrorText, Field, ListRow, Notice, PageTitle, Screen, Shimmer } from '../../src/components/ui';
import { useAuth } from '../../src/lib/auth';
import { inrShort } from '../../src/lib/format';
import { AI_DRAFT, cleanDraft, draftPrompt, moduleByKey, toRow, toText, words, type Field as F, type Module } from '../../src/lib/ops';
import { NEEDS_FOUNDER_UPDATE, useUpdate19 } from '../../src/lib/ready';
import { errorText, supabase } from '../../src/lib/supabase';
import { useMyCompanies } from '../../src/lib/useCompany';
import { useLoad } from '../../src/lib/useLoad';
import { canDo, type MyCo } from '../../src/lib/venture';
import { c, sp } from '../../src/theme';

type Row = Record<string, unknown> & { id: string };
type Opts = Record<string, [string, string][]>;

const isAdmin = (co: MyCo) => co.is_owner || co.role === 'director' || co.role === 'admin';
const may = (co: MyCo, who: Module['write'], lvl: 'r' | 'rw') => (who === 'member' ? true : who === 'admin' ? isAdmin(co) : canDo(co, who, lvl));
const choiceLabel = (v: unknown) => words(String(v ?? ''));

/** The choices for boxes that point at another record (a person, a vendor, an item). People outside HR get names and job titles only. */
async function loadOptions(mo: Module, co: MyCo): Promise<Opts> {
  const out: Opts = {};
  for (const x of mo.fields.filter((q) => q.ref)) {
    const { table, label } = x.ref!;
    const res = table === 'employees' && !canDo(co, 'hr', 'r')
      ? await supabase.rpc('team_directory', { p_company: co.id })
      : await supabase.from(table).select(`id,${label}`).eq('company_id', co.id).limit(1000);
    out[x.k] = ((res.data ?? []) as unknown as Row[]).map((o) => [o.id, String(o[label] ?? '')]);
  }
  return out;
}

const shown = (x: F | undefined, v: unknown, opts: Opts): string => {
  if (v === null || v === undefined || v === '') return '';
  if (x?.ref) return opts[x.k]?.find(([id]) => id === v)?.[1] ?? '';
  if (x?.t === 'date') return day(String(v));
  if (x?.t === 'datetime') return dayTime(String(v));
  if (x?.t === 'bool') return v ? x.l : '';
  if (x?.t === 'choice') return choiceLabel(v);
  return String(v);
};

/** One Founder tool: a list for the open company, and a sheet to add, change and act on a record. */
export default function Tool() {
  const { module } = useLocalSearchParams<{ module: string }>();
  const mo = moduleByKey(String(module));
  const { uid } = useAuth();
  const ready = useUpdate19();
  const mine = useMyCompanies();
  const co = mine.current;
  const canRead = !!(mo && co && mo.read.some((a) => may(co, a, 'r')));
  const canWrite = !!(mo && co && may(co, mo.write, 'rw'));
  const [open, setOpen] = useState(false);
  const [sel, setSel] = useState<Row | null>(null);
  const [v, setV] = useState<Record<string, string>>({});
  const [note, setNote] = useState('');
  const [err, setErr] = useState<string | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const d = useLoad(async () => {
    if (!mo || !co || !ready || !canRead) return null;
    const [res, opts] = await Promise.all([
      supabase.from(mo.table).select('*').eq('company_id', co.id).order(mo.order[0], { ascending: mo.order[1] }).limit(200),
      loadOptions(mo, co),
    ]);
    if (res.error) throw res.error;
    return { rows: (res.data ?? []) as Row[], opts, company: co.id, key: mo.key };
  }, [mo?.key, co?.id, ready, canRead]);

  if (!mo) return <Screen header={<Header variant="inner" />}><Empty title="Not found" body="This page does not exist." action={<Button title="Open EXECUTE" onPress={() => router.replace('/execute')} />} /></Screen>;
  const data = d.data && co && d.data.company === co.id && d.data.key === mo.key ? d.data : null;
  const opts = data?.opts ?? {};
  const field = (k: string) => mo.fields.find((x) => x.k === k);
  const text = (row: Row, k: string) => shown(field(k), row[k], opts) || (field(k) ? '' : row[k] === null || row[k] === undefined ? '' : words(String(row[k])));

  const start = (row: Row | null) => {
    setSel(row); setErr(null); setMsg(null); setNote('');
    setV(Object.fromEntries(mo.fields.map((x) => [x.k, row ? toText(x, row[x.k]) : x.def ?? ''])));
    setOpen(true);
  };
  const finish = () => { setOpen(false); setSel(null); d.reload(); };

  /** Writes return the changed row, so a change the database silently refuses is reported instead of looking saved. */
  const write = async (q: PromiseLike<{ data: unknown; error: unknown }>) => {
    setBusy(true); setErr(null);
    const { data: back, error } = await q;
    setBusy(false);
    if (error) { setErr(errorText(error)); return false; }
    if (Array.isArray(back) && back.length === 0) { setErr('Your role does not allow this, or the record is final.'); return false; }
    finish(); return true;
  };
  const call = async (fn: string, args: Record<string, unknown>) => {
    setBusy(true); setErr(null);
    const { data: back, error } = await supabase.rpc(fn, args);
    setBusy(false);
    if (error) return setErr(errorText(error));
    if (back !== 'ok') return setErr(String(back));
    finish();
  };
  const set = (patch: Record<string, unknown>) => write(supabase.from(mo.table).update(patch).eq('id', sel!.id).select('id'));

  const save = () => {
    if (!co) return;
    const { row, error } = toRow(mo, v, !!sel);
    if (!row) return setErr(error!);
    if (sel) return void set(row);
    const extra = mo.table === 'leave_requests' ? (v.employee_id ? { employee_id: v.employee_id } : { user_id: uid }) : {};
    if (mo.table === 'inventory_items') return void addItem(row, co.id);
    write(supabase.from(mo.table).insert({ ...row, ...extra, company_id: co.id }).select('id'));
  };

  /** The database starts every item at zero and only movements change it, so an opening quantity is saved as the first movement. */
  const addItem = async (row: Record<string, unknown>, company: string) => {
    const opening = Number(row.qty ?? 0);
    if (opening < 0) return setErr('Quantity cannot be below zero.');
    setBusy(true); setErr(null);
    const made = await supabase.from('inventory_items').insert({ ...row, qty: 0, company_id: company }).select('id').single();
    const moved = !made.error && opening > 0 ? await supabase.from('stock_moves').insert({ company_id: company, item_id: made.data.id, kind: 'in', change: opening, note: 'Opening quantity' }) : null;
    setBusy(false);
    if (made.error) return setErr(errorText(made.error));
    finish();
    if (moved?.error) setErr(`The item was added at zero. The opening quantity was not saved: ${errorText(moved.error)}`);
  };

  /** Puts an AI draft in the box for the person to read and change. Nothing is saved until they press Save. */
  const draft = async (x: F) => {
    const headline = (v[mo.heading] ?? '').trim();
    if (!headline) return setErr(`Fill in "${field(mo.heading)?.l}" first, so the draft has a subject.`);
    setBusy(true); setErr(null);
    const { data, error } = await supabase.functions.invoke('ai-assistant', { body: { messages: [{ role: 'user', content: draftPrompt(mo, x.l, headline) }] } });
    setBusy(false);
    const text = !error && data && !data.error ? cleanDraft(String(data.text ?? '')) : '';
    if (!text) return setErr(data?.error === 'daily_limit' ? "You've used today's AI questions. Try again tomorrow." : 'The AI is not available right now. You can write it yourself.');
    setV((old) => ({ ...old, [x.k]: old[x.k]?.trim() ? `${old[x.k]}\n\n${text}` : text }));
  };

  const status = String(sel?.status ?? '');
  const own = sel?.user_id === uid || sel?.created_by === uid;
  const actions: [string, () => void][] = [];
  if (sel && co) {
    if (mo.table === 'leave_requests' && status === 'pending') {
      if (canDo(co, 'hr', 'rw')) { actions.push(['Approve', () => call('decide_leave', { p_id: sel.id, p_approve: true, p_note: note })]); actions.push(['Decline', () => call('decide_leave', { p_id: sel.id, p_approve: false, p_note: note })]); }
      if (sel.user_id === uid || canDo(co, 'hr', 'rw')) actions.push(['Cancel request', () => call('cancel_leave', { p_id: sel.id })]);
    }
    if (mo.table === 'approval_requests' && status === 'pending') {
      if (isAdmin(co)) { actions.push(['Approve', () => call('decide_approval', { p_id: sel.id, p_approve: true, p_note: note })]); actions.push(['Decline', () => call('decide_approval', { p_id: sel.id, p_approve: false, p_note: note })]); }
      if (own || isAdmin(co)) actions.push(['Cancel request', () => call('cancel_approval', { p_id: sel.id })]);
    }
    if (mo.table === 'purchase_orders' && canWrite) {
      if (status === 'draft') actions.push(['Ask for approval', () => call('request_po_approval', { p_po: sel.id })]);
      if (status === 'approved') actions.push(['Mark ordered', () => set({ status: 'ordered' })]);
      if (status === 'ordered') actions.push(['Mark received', () => set({ status: 'received' })]);
      if (status !== 'received' && status !== 'cancelled') actions.push(['Cancel order', () => set({ status: 'cancelled' })]);
    }
    if (mo.table === 'bills' && canWrite && status === 'open') { actions.push(['Record as paid', () => set({ status: 'paid' })]); actions.push(['Void bill', () => set({ status: 'void' })]); }
    if (mo.table === 'automations' && canWrite) actions.push([sel.enabled ? 'Switch off' : 'Switch on', () => set({ enabled: !sel.enabled })]);
  }
  const editable = !sel || (!!mo.edit && canWrite);
  const removable = !!sel && !!mo.remove && canWrite;
  const fields = mo.table === 'leave_requests' && co && canDo(co, 'hr', 'rw') && !sel
    ? [{ k: 'employee_id', l: 'For (leave empty for yourself)', t: 'ref' as const, ref: { table: 'employees', label: 'full_name' } }, ...mo.fields] : mo.fields;
  const addable = mo.write === 'member' || canWrite;

  return (
    <Screen header={<Header variant="inner" />} withNav={false}>
      <PageTitle title={mo.title} subtitle={mo.desc} />
      {ready === false ? <Notice tone="caution" text={NEEDS_FOUNDER_UPDATE} /> : null}
      {mo.table === 'bills' || mo.table === 'compensation' ? <Notice text="Records only. DEDRO never moves money." /> : null}
      {mo.table === 'compliance_items' || mo.table === 'equity_events' || mo.table === 'governance_records' ? <Notice text="Your own records and reminders. Not a legal filing and not legal advice." /> : null}
      <ErrorText text={d.err ?? mine.err} />
      {!mine.list ? <Shimmer width="100%" height={120} radius={12} /> : !co ? (
        <Empty title="No company yet" body="Add a business first. Then its tools work here." icon="building" action={<Button title="Add business" onPress={() => router.push('/add-business')} />} />
      ) : (
        <>
          <CompanySwitcher />
          {!canRead ? <Empty title="Not in your role" body="Ask an owner or administrator of this company if you need it." icon="lock" /> : ready === false ? null : (
            <>
              {addable && ready ? <Button title="Add" onPress={() => start(null)} /> : null}
              {mo.table === 'automations' && canWrite && ready ? <Button title="Run now" kind="secondary" busy={busy} onPress={async () => {
                setMsg(null); const { data: done, error } = await supabase.rpc('run_automations', { p_company: co.id });
                if (error) return setErr(errorText(error)); setMsg(`Acted on ${done} item${done === 1 ? '' : 's'}.`); d.reload(); }} /> : null}
              {msg ? <Notice text={msg} /> : null}
              {!open ? <ErrorText text={err} /> : null}
              {!data ? <Shimmer width="100%" height={160} radius={12} /> : data.rows.length === 0 ? <Empty title="Nothing here yet" body={addable ? 'Tap Add to make the first record.' : 'Records appear here when someone adds them.'} /> : (
                <Card>
                  {data.rows.map((row, i) => (
                    <ListRow key={row.id} first={i === 0} title={text(row, mo.heading) || 'Record'} subtitle={(mo.lines ?? []).map((k) => text(row, k)).filter(Boolean).join(' · ')}
                      value={mo.money && row[mo.money] != null ? inrShort(Number(row[mo.money])) : undefined}
                      right={mo.status ? <Badge label={choiceLabel(row[mo.status])} tone={['approved', 'paid', 'done', 'resolved', 'received', 'on_track'].includes(String(row[mo.status])) ? 'gain' : ['rejected', 'off_track', 'blocked'].includes(String(row[mo.status])) ? 'loss' : 'neutral'} /> : undefined}
                      onPress={() => start(row)} />
                  ))}
                </Card>
              )}
              {data && data.rows.length === 200 ? <Text style={{ color: c.faint, fontSize: 12 }}>Showing the first 200.</Text> : null}
            </>
          )}
        </>
      )}

      <Sheet open={open} onClose={() => setOpen(false)} title={sel ? text(sel, mo.heading) || mo.title : `New: ${mo.title}`} subtitle={co?.name}>
        {fields.map((x) => {
          if (sel && !editable) { const s = shown(x, sel[x.k], opts); return s ? <View key={x.k}><Text style={{ color: c.faint, fontSize: 12 }}>{x.l}</Text><Text style={{ color: c.ink }}>{s}</Text></View> : null; }
          if (sel && x.createOnly) return null;
          const value = v[x.k] ?? '';
          const put = (to: string) => setV((old) => ({ ...old, [x.k]: to }));
          if (x.t === 'choice' || x.t === 'ref' || x.t === 'bool') {
            const options: [string, string][] = x.t === 'bool' ? [['yes', 'Yes'], ['', 'No']] : x.t === 'ref' ? [...(x.req ? [] : [['', 'None'] as [string, string]]), ...(opts[x.k] ?? [])] : x.o!.map((o) => [o, words(o)]);
            return (
              <View key={x.k} style={{ gap: sp.xs }}>
                <Text style={{ color: c.muted, fontSize: 12.5, fontWeight: '600' }}>{x.l}</Text>
                {x.t === 'ref' && x.req && options.length === 0 ? <Text style={{ color: c.faint, fontSize: 12.5 }}>Nothing to choose yet. Add one first.</Text> : <Pills value={value} onChange={put} options={options} />}
              </View>
            );
          }
          const box = <Field label={x.l} hint={x.hint} value={value} onChangeText={put} multiline={x.t === 'multi'} keyboardType={x.t === 'num' ? 'numbers-and-punctuation' : 'default'}
            placeholder={x.t === 'date' ? 'YYYY-MM-DD' : x.t === 'datetime' ? 'YYYY-MM-DD HH:MM' : undefined} />;
          if (AI_DRAFT[mo.key] !== x.k) return <View key={x.k}>{box}</View>;
          return (
            <View key={x.k} style={{ gap: sp.xs }}>
              {box}
              <Button title="Draft with AI" kind="secondary" size="sm" busy={busy} onPress={() => draft(x)} />
              <Text style={{ color: c.faint, fontSize: 11.5 }}>Only the headline you typed is sent to the AI. Check the draft before saving.</Text>
            </View>
          );
        })}
        {sel && status === 'pending' && (mo.table === 'leave_requests' || mo.table === 'approval_requests') ? <Field label="Note with your decision (optional)" value={note} onChangeText={setNote} maxLength={300} /> : null}
        {sel && typeof sel.decision_note === 'string' && sel.decision_note ? <Notice text={`Decision note: ${sel.decision_note}`} /> : null}
        <ErrorText text={err} />
        {editable ? <Button title="Save" busy={busy} onPress={save} /> : null}
        {actions.map(([label, go]) => <Button key={label} title={label} kind="secondary" busy={busy} onPress={go} />)}
        {removable ? <Button title="Delete" kind="danger" onPress={() => write(supabase.from(mo.table).delete().eq('id', sel!.id).select('id'))} /> : null}
      </Sheet>
    </Screen>
  );
}
