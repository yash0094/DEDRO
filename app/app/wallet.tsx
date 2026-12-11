import { useCallback, useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { useFocusEffect } from 'expo-router';
import { Header } from '../src/components/Header';
import { GuestNotice, useIsGuest } from '../src/components/GuestNotice';
import { Button, Card, Chip, ErrorText, Field, Screen } from '../src/components/ui';
import { errorText, supabase } from '../src/lib/supabase';
import { c } from '../src/theme';

type Entry = { id: number; amount_paise: number; kind: string; note: string; created_at: string; is_demo: boolean };
type Status = { balance: number; loaded: number; sent_beneficiary: number; sent_other: number; kyc: 'none' | 'verified'; frozen: boolean };
type Ben = { beneficiary_id: string; profile: { username: string | null; full_name: string } | null };

// Same limits the real wallet will have. Change them in the database function, not here (this is only for display).
const LIMITS = { hold: 100000, load: 50000, sendBeneficiary: 100000, sendOther: 10000 };

const MESSAGES: Record<string, string> = {
  sign_in_required: 'Please sign in with an account (not guest) to use the wallet.',
  kyc_required: 'Complete KYC first (the step above).',
  frozen: 'This wallet is frozen. Please contact support.',
  bad_amount: 'Enter a whole rupee amount in the allowed range.',
  bad_name: 'Enter your full name as on your ID.',
  monthly_load_limit: 'Limit reached: you can add up to ₹50,000 a month.',
  balance_limit: 'Limit reached: the wallet can hold up to ₹1,00,000.',
  user_not_found: 'No one has that username. Check the spelling.',
  not_yourself: 'You cannot use your own username here.',
  not_enough: 'Not enough balance.',
  monthly_send_limit_beneficiary: 'Limit reached: ₹1,00,000 a month to saved beneficiaries.',
  monthly_send_limit_other: 'Limit reached: ₹10,000 a month to people who are not saved beneficiaries. Save them as a beneficiary to send more.',
  receiver_full: 'That wallet is full right now.',
  receiver_not_ready: 'That person has not completed wallet KYC yet.',
  too_many_beneficiaries: 'You can save up to 20 beneficiaries.',
};
const rupees = (p: number) => `₹${(Math.abs(p) / 100).toLocaleString('en-IN')}`;
const LABEL: Record<string, string> = { load: 'Added', send: 'Sent', receive: 'Received', withdraw: 'To your bank' };
type Mode = 'add' | 'send' | 'withdraw' | 'people';

/** Wallet with DEMO money. Rules are the real ones (KYC, limits, beneficiaries, own-bank withdrawal, freeze). Only the money is fake. */
export default function Wallet() {
  const guest = useIsGuest();
  const [st, setSt] = useState<Status | null>(null);
  const [entries, setEntries] = useState<Entry[]>([]);
  const [bens, setBens] = useState<Ben[]>([]);
  const [mode, setMode] = useState<Mode>('add');
  const [amount, setAmount] = useState('');
  const [to, setTo] = useState('');
  const [note, setNote] = useState('');
  const [kycName, setKycName] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [ok, setOk] = useState<string | null>(null);

  const load = useCallback(async () => {
    const [s, e, b] = await Promise.all([
      supabase.rpc('wallet_status'),
      supabase.from('wallet_entries').select('id,amount_paise,kind,note,created_at,is_demo').order('created_at', { ascending: false }).limit(30),
      supabase.from('wallet_beneficiaries').select('beneficiary_id, profile:profiles!wallet_beneficiaries_beneficiary_id_fkey(username,full_name)').order('created_at', { ascending: false }),
    ]);
    if (s.error) setErr(errorText(s.error)); else setSt(s.data as Status);
    setEntries((e.data ?? []) as Entry[]);
    setBens((b.data ?? []) as unknown as Ben[]);
  }, []);
  useFocusEffect(useCallback(() => { if (!guest) load(); }, [load, guest]));

  async function run(call: PromiseLike<{ data: unknown; error: unknown }>, done: string, after?: () => void) {
    setErr(null); setOk(null); setBusy(true);
    const res = await call;
    setBusy(false);
    if (res.error) { setErr(errorText(res.error)); return; }
    if (res.data !== 'ok') { setErr(MESSAGES[String(res.data)] ?? 'Something went wrong. Try again.'); return; }
    setOk(done); after?.(); load();
  }
  const n = Math.floor(Number(amount));
  const needAmount = () => { if (!n || n < 1) { setErr('Enter an amount in rupees.'); return false; } return true; };
  const kycDone = st?.kyc === 'verified';
  const left = (limit: number, used: number) => rupees(Math.max(0, limit * 100 - used));
  const pick = (m: Mode) => { setMode(m); setErr(null); setOk(null); };

  return (
    <Screen header={<Header variant="inner" title="Wallet (demo)" />} withNav={false}>
      <Card style={{ borderColor: c.amethyst }}>
        <Text style={{ color: c.muted, fontWeight: '700' }}>DEMO MONEY — NOT REAL</Text>
        <Text style={{ color: c.ink, fontSize: 34, fontWeight: '800' }}>{st ? rupees(st.balance) : '…'}</Text>
        <Text style={{ color: c.muted }}>Practice wallet with the same rules as the real one. No real money moves.</Text>
        {st?.frozen ? <Text style={{ color: c.loss, fontWeight: '700' }}>This wallet is frozen.</Text> : null}
      </Card>

      {guest ? <GuestNotice what="use the wallet" /> : st && !kycDone ? (
        <Card>
          <Text style={{ color: c.ink, fontWeight: '800' }}>Step 1: KYC</Text>
          <Text style={{ color: c.muted }}>A real wallet needs identity checks. In this demo, just confirm your full name. We never ask for ID numbers in the app.</Text>
          <Field label="Full name" value={kycName} onChangeText={setKycName} autoComplete="name" />
          <ErrorText text={err} />
          <Button title="Complete demo KYC" busy={busy} onPress={() => run(supabase.rpc('wallet_complete_kyc', { p_full_name: kycName }), 'KYC done.')} />
        </Card>
      ) : st ? (
        <>
          <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap' }}>
            <Chip label="Add" active={mode === 'add'} onPress={() => pick('add')} />
            <Chip label="Send" active={mode === 'send'} onPress={() => pick('send')} />
            <Chip label="To my bank" active={mode === 'withdraw'} onPress={() => pick('withdraw')} />
            <Chip label="Beneficiaries" active={mode === 'people'} onPress={() => pick('people')} />
          </View>

          {mode === 'people' ? (
            <Card>
              <Text style={{ color: c.ink, fontWeight: '800' }}>Saved beneficiaries</Text>
              <Text style={{ color: c.muted }}>Send up to ₹1,00,000 a month to saved people. Others: ₹10,000 a month.</Text>
              {bens.length === 0 ? <Text style={{ color: c.muted }}>No one saved yet.</Text> : bens.map((b) => (
                <View key={b.beneficiary_id} style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingVertical: 4 }}>
                  <Text style={{ color: c.ink }}>{b.profile?.full_name || 'Member'}{b.profile?.username ? `  @${b.profile.username}` : ''}</Text>
                  <Pressable onPress={() => b.profile?.username && run(supabase.rpc('wallet_remove_beneficiary', { p_username: b.profile.username }), 'Removed.')}>
                    <Text style={{ color: c.loss, fontWeight: '700' }}>Remove</Text>
                  </Pressable>
                </View>
              ))}
              <Field label="Add by username" value={to} onChangeText={setTo} autoCapitalize="none" placeholder="e.g. rahul_k" />
              <ErrorText text={err} />
              {ok ? <Text style={{ color: c.gain, fontWeight: '700' }}>{ok}</Text> : null}
              <Button title="Save beneficiary" busy={busy} onPress={() => run(supabase.rpc('wallet_add_beneficiary', { p_username: to.trim().replace(/^@/, '') }), 'Saved.', () => setTo(''))} />
            </Card>
          ) : (
            <Card>
              {mode === 'send' ? <Field label="Username" value={to} onChangeText={setTo} autoCapitalize="none" placeholder="e.g. rahul_k" /> : null}
              <Field label="Amount in rupees" value={amount} onChangeText={(t) => setAmount(t.replace(/[^0-9]/g, ''))} keyboardType="number-pad" />
              {mode === 'send' ? <Field label="Note (optional)" value={note} onChangeText={setNote} maxLength={80} /> : null}
              <Text style={{ color: c.muted, fontSize: 12 }}>
                {mode === 'add' ? `Left to add this month: ${left(LIMITS.load, st.loaded)}. Wallet holds up to ₹1,00,000.`
                  : mode === 'send' ? `Left this month: ${left(LIMITS.sendBeneficiary, st.sent_beneficiary)} to saved beneficiaries, ${left(LIMITS.sendOther, st.sent_other)} to others.`
                  : 'Money goes back to your own bank account only. Any time.'}
              </Text>
              <ErrorText text={err} />
              {ok ? <Text style={{ color: c.gain, fontWeight: '700' }}>{ok}</Text> : null}
              <Button title={mode === 'add' ? 'Add demo money' : mode === 'send' ? 'Send' : 'Withdraw to my bank'} busy={busy} onPress={() => {
                if (!needAmount()) return;
                if (mode === 'add') run(supabase.rpc('wallet_load', { p_rupees: n }), `Added ${rupees(n * 100)}.`, () => setAmount(''));
                else if (mode === 'send') run(supabase.rpc('wallet_send', { p_username: to.trim().replace(/^@/, ''), p_rupees: n, p_note: note }), `Sent ${rupees(n * 100)}.`, () => { setAmount(''); setNote(''); });
                else run(supabase.rpc('wallet_withdraw', { p_rupees: n }), `${rupees(n * 100)} marked as sent to your bank (demo, nothing is paid out).`, () => setAmount(''));
              }} />
            </Card>
          )}

          <Card>
            <Text style={{ color: c.ink, fontWeight: '800' }}>Recent activity</Text>
            {entries.length === 0 ? <Text style={{ color: c.muted }}>Nothing yet.</Text> : entries.map((x) => (
              <View key={x.id} style={{ flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 4 }}>
                <View style={{ flex: 1 }}>
                  <Text style={{ color: c.ink }}>{LABEL[x.kind] ?? x.kind}{x.note && x.kind !== 'load' && x.kind !== 'withdraw' ? ` · ${x.note}` : ''}{x.is_demo ? ' (demo)' : ''}</Text>
                  <Text style={{ color: c.muted, fontSize: 12 }}>{new Date(x.created_at).toLocaleString('en-IN')}</Text>
                </View>
                <Text style={{ color: x.amount_paise > 0 ? c.gain : c.ink, fontWeight: '800' }}>{x.amount_paise > 0 ? '+' : '−'}{rupees(x.amount_paise)}</Text>
              </View>
            ))}
          </Card>
        </>
      ) : <ErrorText text={err} />}
    </Screen>
  );
}
