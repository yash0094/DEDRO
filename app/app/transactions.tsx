import { useState } from 'react';
import { Text, TextInput, View } from 'react-native';
import { Header } from '../src/components/Header';
import { dayTime, Pills, Sheet } from '../src/components/kit';
import { Button, Card, Empty, ErrorText, Field, ListRow, PageTitle, Screen, Shimmer } from '../src/components/ui';
import { useAuth } from '../src/lib/auth';
import { csv } from '../src/lib/calc';
import { download } from '../src/lib/download';
import { loadEntries, type Entry } from '../src/lib/finance';
import { useLoad } from '../src/lib/useLoad';
import { c, r, sp } from '../src/theme';

const LABEL: Record<Entry['kind'], string> = { add: 'Added', send: 'Sent', receive: 'Received', withdraw: 'Withdrawn' };
const rs = (p: number) => '₹' + (Math.abs(p) / 100).toLocaleString('en-IN', { maximumFractionDigits: 2 });

/** Every wallet movement: search, filter by type, a custom date range, detail and CSV download. */
export default function Transactions() {
  const { uid } = useAuth();
  const [q, setQ] = useState('');
  const [kind, setKind] = useState<'all' | Entry['kind']>('all');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [open, setOpen] = useState<Entry | null>(null);
  const d = useLoad(() => loadEntries(uid), [uid]);
  const list = (d.data ?? []).filter((x) => (kind === 'all' || x.kind === kind) && (!from || x.created_at.slice(0, 10) >= from) && (!to || x.created_at.slice(0, 10) <= to)
    && (!q.trim() || `${x.counterparty} ${x.note}`.toLowerCase().includes(q.trim().toLowerCase())));
  const inflow = list.filter((x) => x.amount_paise > 0).reduce((s, x) => s + x.amount_paise, 0);
  const outflow = list.filter((x) => x.amount_paise < 0).reduce((s, x) => s + x.amount_paise, 0);
  const exportCsv = () => download(`dedro-transactions-${new Date().toISOString().slice(0, 10)}.csv`,
    csv([['Date', 'Type', 'Counterparty', 'Note', 'Amount (INR)', 'Balance after (INR)'], ...list.map((x) => [x.created_at, LABEL[x.kind], x.counterparty, x.note, x.amount_paise / 100, x.balance_after / 100])]), 'text/csv');
  return (
    <Screen header={<Header variant="inner" />} withNav={false}>
      <PageTitle title="Transactions" badge="Demo money" subtitle={`${list.length} shown · in ${rs(inflow)} · out ${rs(outflow)}`}>
        <Button title="Download CSV" size="sm" kind="secondary" disabled={!list.length} onPress={exportCsv} />
      </PageTitle>
      <TextInput value={q} onChangeText={setQ} placeholder="Search by person or note" placeholderTextColor={c.faint} accessibilityLabel="Search transactions"
        style={{ minHeight: 46, borderRadius: r.sm + 2, borderWidth: 1, borderColor: c.line, backgroundColor: c.input, color: c.ink, paddingHorizontal: 14, fontSize: 15 }} />
      <Pills value={kind} onChange={setKind} options={[['all', 'All'], ['add', 'Added'], ['send', 'Sent'], ['receive', 'Received'], ['withdraw', 'Withdrawn']]} />
      <View style={{ flexDirection: 'row', gap: sp.sm }}>
        <View style={{ flex: 1 }}><Field label="From" value={from} onChangeText={setFrom} placeholder="YYYY-MM-DD" /></View>
        <View style={{ flex: 1 }}><Field label="To" value={to} onChangeText={setTo} placeholder="YYYY-MM-DD" /></View>
      </View>
      <ErrorText text={d.err} />
      {!d.data ? <Shimmer width="100%" height={200} radius={12} /> : list.length === 0 ? <Empty title="No transactions" body="Wallet activity appears here." /> : (
        <Card style={{ gap: 0, paddingVertical: sp.sm }}>
          {list.map((x, i) => <ListRow key={x.id} first={i === 0} lead={x.amount_paise > 0 ? '↓' : '↑'} title={`${LABEL[x.kind]}${x.counterparty ? ' · ' + x.counterparty : ''}`} subtitle={`${dayTime(x.created_at)}${x.note ? ' · ' + x.note : ''}`}
            value={`${x.amount_paise > 0 ? '+' : '−'}${rs(x.amount_paise)}`} tone={x.amount_paise > 0 ? 'gain' : undefined} onPress={() => setOpen(x)} />)}
        </Card>
      )}
      <Sheet open={!!open} onClose={() => setOpen(null)} title={open ? LABEL[open.kind] : ''} subtitle={open ? dayTime(open.created_at) : ''}>
        {open ? <Card style={{ gap: 0, backgroundColor: c.input }}>
          <ListRow first title="Amount" value={`${open.amount_paise > 0 ? '+' : '−'}${rs(open.amount_paise)}`} />
          <ListRow title="Counterparty" value={open.counterparty || '—'} />
          <ListRow title="Note" value={open.note || '—'} />
          <ListRow title="Balance after" value={rs(open.balance_after)} />
          <ListRow title="Reference" value={`DED-${open.id}`} />
        </Card> : null}
        <Text style={{ color: c.faint, fontSize: 12 }}>Simulated transaction. No real money moved.</Text>
      </Sheet>
    </Screen>
  );
}
