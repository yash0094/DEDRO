import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { Text, View } from 'react-native';
import { useAuth } from '../lib/auth';
import { rpcOk, supabase } from '../lib/supabase';
import { rows, useLoad } from '../lib/useLoad';
import { c, num, sp } from '../theme';
import { dayTime, Pills, Progress, Sheet } from './kit';
import { Badge, Button, Card, Empty, ErrorText, Field, ListRow, Notice, SectionHeader, Shimmer } from './ui';

type Status = { open: boolean; balance?: number; holder?: string; frozen?: boolean; added_month?: number; sent_today?: number;
  limits: { add_once: number; add_month: number; send_day: number; balance_max: number; withdraw_once: number } };
type Entry = { id: number; kind: 'add' | 'send' | 'receive' | 'withdraw'; amount_paise: number; balance_after: number; counterparty: string; note: string; created_at: string };
type Action = 'add' | 'send' | 'withdraw';
const rs = (paise: number) => '₹' + (Math.abs(paise) / 100).toLocaleString('en-IN', { maximumFractionDigits: 2 });
const LABEL: Record<Entry['kind'], string> = { add: 'Added money', send: 'Sent', receive: 'Received', withdraw: 'To your bank' };

/** Demo wallet. Every action goes through a database function that checks limits; this screen only asks and shows. */
export function Wallet() {
  const { uid, isGuest, profile } = useAuth();
  const params = useLocalSearchParams<{ do?: string }>();
  const w = useLoad(async () => {
    const [s, e] = await Promise.all([supabase.rpc('wallet_status'), supabase.from('wallet_entries').select('*').eq('user_id', uid).order('created_at', { ascending: false }).limit(100)]);
    if (s.error) throw s.error;
    return { st: s.data as Status, entries: rows(e) as Entry[] };
  }, [uid]);
  const [act, setAct] = useState<Action | null>(null);
  const [step, setStep] = useState<'form' | 'review' | 'done'>('form');
  const [amount, setAmount] = useState('');
  const [to, setTo] = useState('');
  const [toName, setToName] = useState('');
  const [note, setNote] = useState('');
  const [name, setName] = useState(profile?.full_name ?? '');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [filter, setFilter] = useState<'all' | Entry['kind']>('all');
  const [hide, setHide] = useState(false);

  useEffect(() => { if (params.do === 'add' || params.do === 'send' || params.do === 'withdraw') open(params.do); }, [params.do]);
  function open(a: Action) { setAct(a); setStep('form'); setAmount(''); setTo(''); setNote(''); setErr(null); }
  const n = Math.floor(Number(amount.replace(/[^0-9]/g, '')) || 0);
  const st = w.data?.st;

  async function review() {
    setErr(null);
    if (!n) return setErr('Enter an amount in rupees.');
    if (act === 'send') {
      const u = to.trim().replace(/^@/, '').toLowerCase();
      if (!u) return setErr('Enter a username.');
      const { data } = await supabase.from('profiles').select('full_name,username').eq('username', u).maybeSingle();
      if (!data) return setErr('No one has that username.');
      setTo(u); setToName(data.full_name || u);
    }
    setStep('review');
  }
  async function confirm() {
    setBusy(true); setErr(null);
    const e = act === 'add' ? await rpcOk('wallet_add', { p_rupees: n })
      : act === 'withdraw' ? await rpcOk('wallet_withdraw', { p_rupees: n })
      : await rpcOk('wallet_send', { p_username: to, p_rupees: n, p_note: note.trim() });
    setBusy(false);
    if (e) { setErr(e); setStep('form'); return; }
    setStep('done'); w.reload();
  }

  if (isGuest) return <Empty title="The wallet needs an account" body="Guests can look around. Create an account to use the demo wallet." action={<Button title="Create an account" size="sm" onPress={() => router.push('/security')} />} />;
  if (!w.data) return <><ErrorText text={w.err} /><Shimmer width="100%" height={120} radius={12} /></>;
  if (!st?.open) return (
    <Card>
      <SectionHeader title="Open your demo wallet" caption="Simulated money with real-world limits. No bank details are ever asked for." />
      <Field label="Name on the wallet" value={name} onChangeText={setName} maxLength={80} />
      <ErrorText text={err} />
      <Button title="Open wallet" busy={busy} disabled={name.trim().length < 2} onPress={async () => { setBusy(true); const e = await rpcOk('wallet_open', { p_name: name }); setBusy(false); if (e) setErr(e); else w.reload(); }} />
    </Card>
  );

  const L = st.limits;
  const quick = act === 'add' ? [10000, 50000, 100000] : act === 'withdraw' ? [5000, 25000, 100000] : [1000, 10000, 50000];
  const shown = w.data.entries.filter((x) => filter === 'all' || x.kind === filter);
  return (
    <>
      <View style={{ backgroundColor: c.surface2, borderRadius: 12, borderWidth: 1, borderColor: c.line, borderTopColor: c.amethyst, borderTopWidth: 2, padding: sp.lg, gap: sp.sm }}>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
          <Text style={{ color: c.muted, fontSize: 12, fontWeight: '800', letterSpacing: 2 }}>DEDRO WALLET</Text>
          <Badge label="Demo money" tone="caution" />
        </View>
        <Text style={{ color: c.faint, fontSize: 12.5 }} onPress={() => setHide((h) => !h)}>Available balance · tap to {hide ? 'show' : 'hide'}</Text>
        <Text style={[{ color: c.ink, fontSize: 32, fontWeight: '800', letterSpacing: -0.8 }, num]}>{hide ? '₹ ••••••' : rs(st.balance ?? 0)}</Text>
        <Text style={{ color: c.faint, fontSize: 12 }}>{st.holder}{st.frozen ? ' · Frozen' : ''}</Text>
      </View>
      <View style={{ flexDirection: 'row', gap: sp.sm }}>
        <Button title="Add" onPress={() => open('add')} style={{ flex: 1 }} />
        <Button title="Transfer" kind="secondary" onPress={() => open('send')} style={{ flex: 1 }} />
        <Button title="Withdraw" kind="secondary" onPress={() => open('withdraw')} style={{ flex: 1 }} />
      </View>

      <Card style={{ gap: sp.md }}>
        <SectionHeader title="Limits" caption="Enforced by the database, not just this screen" />
        <Progress label="Added this month" right={`${rs(st.added_month ?? 0)} of ₹${L.add_month.toLocaleString('en-IN')}`} value={(st.added_month ?? 0) / (L.add_month * 100)} />
        <Progress label="Sent today" right={`${rs(st.sent_today ?? 0)} of ₹${L.send_day.toLocaleString('en-IN')}`} value={(st.sent_today ?? 0) / (L.send_day * 100)} />
        <Progress label="Balance" right={`${rs(st.balance ?? 0)} of ₹${L.balance_max.toLocaleString('en-IN')}`} value={(st.balance ?? 0) / (L.balance_max * 100)} />
      </Card>

      <Card style={{ gap: 0 }}>
        <SectionHeader title="Payment methods" />
        <ListRow first lead="BK" title="Demo bank account ••4417" subtitle="Simulated. DEDRO never asks for real bank or card numbers." right={<Badge label="Default" />} />
      </Card>

      <Card style={{ gap: sp.sm }}>
        <SectionHeader title="Activity" caption={`${shown.length} of ${w.data.entries.length}`} action="All transactions" onAction={() => router.push('/transactions')} />
        <Pills value={filter} onChange={setFilter} options={[['all', 'All'], ['add', 'Added'], ['send', 'Sent'], ['receive', 'Received'], ['withdraw', 'Withdrawn']]} />
        {shown.length === 0 ? <Text style={{ color: c.faint, paddingVertical: sp.md }}>No activity yet. Add demo money to start.</Text> : shown.slice(0, 12).map((x, i) => (
          <ListRow key={x.id} first={i === 0} lead={x.kind === 'receive' || x.kind === 'add' ? '↓' : '↑'} title={`${LABEL[x.kind]}${x.counterparty ? ' · ' + x.counterparty : ''}`}
            subtitle={`${dayTime(x.created_at)}${x.note ? ' · ' + x.note : ''}`} value={`${x.amount_paise > 0 ? '+' : '−'}${rs(x.amount_paise)}`} tone={x.amount_paise > 0 ? 'gain' : undefined} />
        ))}
      </Card>
      <Notice text="Simulated wallet. DEDRO does not process real payments in this demo." />

      <Sheet open={!!act} onClose={() => setAct(null)} title={act === 'add' ? 'Add money' : act === 'send' ? 'Transfer' : 'Withdraw'} subtitle={`Available: ${rs(st.balance ?? 0)}`}>
        {step === 'done' ? (
          <>
            <Text style={{ color: c.gain, fontSize: 18, fontWeight: '800' }}>Done</Text>
            <Text style={{ color: c.muted }}>{act === 'add' ? `₹${n.toLocaleString('en-IN')} added.` : act === 'send' ? `₹${n.toLocaleString('en-IN')} sent to ${toName}.` : `₹${n.toLocaleString('en-IN')} marked as sent to your bank (demo, nothing is paid out).`}</Text>
            <Button title="Close" onPress={() => setAct(null)} />
          </>
        ) : step === 'review' ? (
          <>
            <Card style={{ gap: 0, backgroundColor: c.input }}>
              <ListRow first title="Amount" value={`₹${n.toLocaleString('en-IN')}`} />
              {act === 'send' ? <ListRow title="To" value={`${toName} (@${to})`} /> : null}
              {act === 'send' && note ? <ListRow title="Note" value={note} /> : null}
              <ListRow title="Fee" value="₹0" />
              <ListRow title="Balance after" value={rs((st.balance ?? 0) + (act === 'add' ? n * 100 : -n * 100))} />
            </Card>
            <ErrorText text={err} />
            <Button title={`Confirm ${act === 'add' ? 'add' : act === 'send' ? 'transfer' : 'withdrawal'}`} busy={busy} onPress={confirm} />
            <Button title="Back" kind="secondary" onPress={() => setStep('form')} />
          </>
        ) : (
          <>
            {act === 'send' ? <Field label="Recipient username" value={to} onChangeText={setTo} autoCapitalize="none" placeholder="@username" /> : null}
            <Field label="Amount (₹)" value={amount} onChangeText={setAmount} keyboardType="number-pad" placeholder="0" />
            <Pills value={null} onChange={(v: number) => setAmount(String(v))} options={[...quick.map((q) => [q, `₹${q.toLocaleString('en-IN')}`] as [number, string]), ...(act !== 'add' ? [[Math.floor((st.balance ?? 0) / 100), 'Max'] as [number, string]] : [])]} />
            {act === 'send' ? <Field label="Note (optional)" value={note} onChangeText={setNote} maxLength={140} placeholder="What is it for?" /> : null}
            <ErrorText text={err} />
            <Notice text={act === 'add' ? `Up to ₹${L.add_once.toLocaleString('en-IN')} at a time and ₹${L.add_month.toLocaleString('en-IN')} a month.` : act === 'send' ? `Up to ₹${L.send_day.toLocaleString('en-IN')} a day. You see the name before money moves.` : `Up to ₹${L.withdraw_once.toLocaleString('en-IN')} at a time.`} />
            <Button title="Review" onPress={review} disabled={!n} />
          </>
        )}
      </Sheet>
    </>
  );
}
