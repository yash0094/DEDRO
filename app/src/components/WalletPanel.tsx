import { router, useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useState, type ReactNode } from 'react';
import { Pressable, Text, View } from 'react-native';
import { useAuth } from '../lib/auth';
import { errorText, supabase } from '../lib/supabase';
import { c, t } from '../theme';
import { GuestNotice } from './GuestNotice';
import { IconAdd, IconBank, IconPeople, IconScan, IconSend } from './WalletIcons';
import { Button, Card, ErrorText, Field } from './ui';

type Entry = { id: number; amount_paise: number; kind: string; note: string; created_at: string; is_demo: boolean };
type Status = { balance: number; loaded: number; sent_beneficiary: number; sent_other: number; kyc: 'none' | 'verified'; frozen: boolean };
type Ben = { beneficiary_id: string; profile: { username: string | null; full_name: string } | null };
type Mode = 'none' | 'add' | 'send' | 'confirm' | 'withdraw' | 'people';

// Same limits the real wallet will have. The database enforces them; this is only for display.
const LIMITS = { load: 50000, sendBeneficiary: 100000, sendOther: 10000 };

const MESSAGES: Record<string, string> = {
  sign_in_required: 'Please sign in with an account (not guest) to use the wallet.',
  kyc_required: 'Complete KYC first.',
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
const LABEL: Record<string, string> = { load: 'Money added', send: 'Sent', receive: 'Received', withdraw: 'To your bank' };

function Tile({ label, onPress, children }: { label: string; onPress: () => void; children: ReactNode }) {
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={label} style={{ flex: 1, alignItems: 'center', gap: 8 }}>
      <View style={{ width: 56, height: 56, borderRadius: 18, backgroundColor: c.surface2, borderWidth: 1, borderColor: c.line, alignItems: 'center', justifyContent: 'center' }}>{children}</View>
      <Text style={{ ...t.caption1, color: c.ink, textAlign: 'center' }} numberOfLines={2}>{label}</Text>
    </Pressable>
  );
}

/**
 * DEDRO Wallet (DEMO money, real rules). Lives inside the Portfolio tab.
 * Layout: purple balance card, quick actions (scan, send, add, to bank), this month's limits, recent activity.
 */
export function WalletPanel({ payTo }: { payTo?: string }) {
  const { userId, isGuest } = useAuth();
  const [st, setSt] = useState<Status | null>(null);
  const [entries, setEntries] = useState<Entry[]>([]);
  const [bens, setBens] = useState<Ben[]>([]);
  const [holder, setHolder] = useState<string | null>(null);
  const [username, setUsername] = useState<string | null>(null);
  const [show, setShow] = useState(false);
  const [mode, setMode] = useState<Mode>('none');
  const [amount, setAmount] = useState('');
  const [to, setTo] = useState('');
  const [toName, setToName] = useState('');
  const [note, setNote] = useState('');
  const [kycName, setKycName] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [ok, setOk] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!userId || isGuest) return;
    const [s, e, b, acc, me] = await Promise.all([
      supabase.rpc('wallet_status'),
      supabase.from('wallet_entries').select('id,amount_paise,kind,note,created_at,is_demo').order('created_at', { ascending: false }).limit(20),
      supabase.from('wallet_beneficiaries').select('beneficiary_id, profile:profiles!wallet_beneficiaries_beneficiary_id_fkey(username,full_name)').order('created_at', { ascending: false }),
      supabase.from('wallet_accounts').select('kyc_name').eq('user_id', userId).maybeSingle(),
      supabase.from('profiles').select('username').eq('id', userId).maybeSingle(),
    ]);
    if (s.error) setErr(errorText(s.error)); else setSt(s.data as Status);
    setEntries((e.data ?? []) as Entry[]);
    setBens((b.data ?? []) as unknown as Ben[]);
    setHolder(acc.data?.kyc_name ?? null);
    setUsername(me.data?.username ?? null);
  }, [userId, isGuest]);
  useFocusEffect(useCallback(() => { load(); }, [load]));

  // A scanned QR sends us here with the person's username already filled in.
  useEffect(() => {
    if (payTo) { setTo(payTo); setMode('send'); setErr(null); setOk(null); }
  }, [payTo]);

  const pick = (m: Mode) => { setMode((cur) => (cur === m ? 'none' : m)); setErr(null); setOk(null); };
  const n = Math.floor(Number(amount));
  const left = (limit: number, used: number) => rupees(Math.max(0, limit * 100 - used));
  const kycDone = st?.kyc === 'verified';

  async function run(call: PromiseLike<{ data: unknown; error: unknown }>, done: string, after?: () => void) {
    setErr(null); setOk(null); setBusy(true);
    const res = await call;
    setBusy(false);
    if (res.error) { setErr(errorText(res.error)); return false; }
    if (res.data !== 'ok') { setErr(MESSAGES[String(res.data)] ?? 'Something went wrong. Try again.'); return false; }
    setOk(done); after?.(); load();
    return true;
  }

  // Name check before sending, like UPI: you see who you are paying before the money moves.
  async function review() {
    setErr(null); setOk(null);
    const u = to.trim().replace(/^@/, '').toLowerCase();
    if (!u) { setErr('Enter a username or scan a QR.'); return; }
    if (!n || n < 1) { setErr('Enter an amount in rupees.'); return; }
    setBusy(true);
    const { data, error } = await supabase.from('profiles').select('full_name,username').eq('username', u).maybeSingle();
    setBusy(false);
    if (error) { setErr(errorText(error)); return; }
    if (!data) { setErr(MESSAGES.user_not_found); return; }
    if (data.username === username) { setErr(MESSAGES.not_yourself); return; }
    setTo(u); setToName(data.full_name || u); setMode('confirm');
  }

  if (isGuest) return <GuestNotice what="use the wallet" />;

  const hero = (
    <View style={{ backgroundColor: c.amethyst, borderRadius: 24, padding: 20, gap: 14 }}>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
        <Text style={{ ...t.headline, color: c.white }}>DEDRO Wallet</Text>
        <View style={{ backgroundColor: '#FFFFFF33', borderRadius: 999, paddingHorizontal: 10, paddingVertical: 3 }}>
          <Text style={{ ...t.caption1, color: c.white, fontWeight: '600' }}>DEMO MONEY</Text>
        </View>
      </View>
      <Pressable onPress={() => setShow((v) => !v)} accessibilityRole="button" accessibilityLabel={show ? 'Hide balance' : 'Show balance'}>
        <Text style={{ ...t.footnote, color: '#FFFFFFCC' }}>Balance</Text>
        <Text style={{ ...t.largeTitle, color: c.white }}>{show ? (st ? rupees(st.balance) : '…') : '₹ ••••••'}</Text>
        <Text style={{ ...t.caption1, color: '#FFFFFFCC' }}>{show ? 'Tap to hide' : 'Tap to show balance'}</Text>
      </Pressable>
      {kycDone ? (
        <View style={{ gap: 2, borderTopWidth: 1, borderTopColor: '#FFFFFF33', paddingTop: 12 }}>
          <Text style={{ ...t.subhead, color: c.white }}>{holder}</Text>
          <Text style={{ ...t.footnote, color: '#FFFFFFCC' }}>DEDRO ID: {username ? `${username}@dedro` : '—'}</Text>
          <Text style={{ ...t.footnote, color: '#FFFFFFCC' }}>Bank: Demo Bank ••••0000 (practice, not a real account)</Text>
        </View>
      ) : null}
      {st?.frozen ? <Text style={{ ...t.footnote, color: c.white, fontWeight: '600' }}>This wallet is frozen.</Text> : null}
    </View>
  );

  if (st && !kycDone) {
    return (
      <View style={{ gap: 14 }}>
        {hero}
        <Card>
          <Text style={{ ...t.headline, color: c.ink }}>Set up your wallet</Text>
          <Text style={{ ...t.subhead, color: c.muted }}>A real wallet needs identity checks (KYC). In this demo, confirm your full name. The app never asks for ID numbers.</Text>
          <Field label="Full name" value={kycName} onChangeText={setKycName} autoComplete="name" />
          <ErrorText text={err} />
          <Button title="Complete demo KYC" busy={busy} onPress={() => run(supabase.rpc('wallet_complete_kyc', { p_full_name: kycName }), 'KYC done.')} />
        </Card>
      </View>
    );
  }

  return (
    <View style={{ gap: 14 }}>
      {hero}

      <Card>
        <View style={{ flexDirection: 'row', gap: 8 }}>
          <Tile label="Scan QR" onPress={() => router.push('/scan')}><IconScan color={c.amethystBright} /></Tile>
          <Tile label="Send money" onPress={() => pick('send')}><IconSend color={c.amethystBright} /></Tile>
          <Tile label="Add money" onPress={() => pick('add')}><IconAdd color={c.amethystBright} /></Tile>
          <Tile label="To my bank" onPress={() => pick('withdraw')}><IconBank color={c.amethystBright} /></Tile>
        </View>
        <View style={{ flexDirection: 'row', gap: 8, marginTop: 6 }}>
          <Tile label="Beneficiaries" onPress={() => pick('people')}><IconPeople color={c.amethystBright} /></Tile>
          <Tile label="My QR" onPress={() => router.push('/scan?tab=mine')}><IconScan color={c.white} /></Tile>
          <View style={{ flex: 1 }} /><View style={{ flex: 1 }} />
        </View>
      </Card>

      {mode === 'people' ? (
        <Card>
          <Text style={{ ...t.headline, color: c.ink }}>Beneficiaries</Text>
          <Text style={{ ...t.footnote, color: c.muted }}>Send up to ₹1,00,000 a month to saved people. Others: ₹10,000 a month.</Text>
          {bens.length === 0 ? <Text style={{ ...t.subhead, color: c.muted }}>No one saved yet.</Text> : bens.map((b) => (
            <View key={b.beneficiary_id} style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingVertical: 4 }}>
              <Text style={{ ...t.subhead, color: c.ink, flex: 1 }}>{b.profile?.full_name || 'Member'}{b.profile?.username ? `  @${b.profile.username}` : ''}</Text>
              <Pressable onPress={() => b.profile?.username && run(supabase.rpc('wallet_remove_beneficiary', { p_username: b.profile.username }), 'Removed.')}>
                <Text style={{ ...t.subhead, color: c.loss, fontWeight: '600' }}>Remove</Text>
              </Pressable>
            </View>
          ))}
          <Field label="Add by username" value={to} onChangeText={setTo} autoCapitalize="none" placeholder="e.g. rahul_k" />
          <ErrorText text={err} />
          {ok ? <Text style={{ ...t.subhead, color: c.gain, fontWeight: '600' }}>{ok}</Text> : null}
          <Button title="Save beneficiary" busy={busy} onPress={() => run(supabase.rpc('wallet_add_beneficiary', { p_username: to.trim().replace(/^@/, '') }), 'Saved.', () => setTo(''))} />
        </Card>
      ) : null}

      {mode === 'add' || mode === 'withdraw' || mode === 'send' ? (
        <Card>
          <Text style={{ ...t.headline, color: c.ink }}>{mode === 'add' ? 'Add demo money' : mode === 'send' ? 'Send money' : 'Send to my bank'}</Text>
          {mode === 'send' ? <Field label="Username" value={to} onChangeText={setTo} autoCapitalize="none" placeholder="e.g. rahul_k" /> : null}
          <Field label="Amount in rupees" value={amount} onChangeText={(x) => setAmount(x.replace(/[^0-9]/g, ''))} keyboardType="number-pad" />
          {mode === 'send' ? <Field label="Note (optional)" value={note} onChangeText={setNote} maxLength={80} /> : null}
          <Text style={{ ...t.caption1, color: c.muted }}>
            {mode === 'add' ? `Left to add this month: ${st ? left(LIMITS.load, st.loaded) : '…'}. Wallet holds up to ₹1,00,000.`
              : mode === 'send' ? `Left this month: ${st ? left(LIMITS.sendBeneficiary, st.sent_beneficiary) : '…'} to saved beneficiaries, ${st ? left(LIMITS.sendOther, st.sent_other) : '…'} to others.`
              : 'Money goes back to your own bank account only, any time. Demo: nothing is paid out.'}
          </Text>
          <ErrorText text={err} />
          {ok ? <Text style={{ ...t.subhead, color: c.gain, fontWeight: '600' }}>{ok}</Text> : null}
          <Button title={mode === 'add' ? 'Add demo money' : mode === 'send' ? 'Review' : 'Send to my bank'} busy={busy} onPress={() => {
            if (mode === 'send') { review(); return; }
            if (!n || n < 1) { setErr('Enter an amount in rupees.'); return; }
            if (mode === 'add') run(supabase.rpc('wallet_load', { p_rupees: n }), `Added ${rupees(n * 100)}.`, () => setAmount(''));
            else run(supabase.rpc('wallet_withdraw', { p_rupees: n }), `${rupees(n * 100)} marked as sent to your bank (demo, nothing is paid out).`, () => setAmount(''));
          }} />
        </Card>
      ) : null}

      {mode === 'confirm' ? (
        <Card style={{ borderColor: c.amethyst }}>
          <Text style={{ ...t.footnote, color: c.muted }}>You are sending</Text>
          <Text style={{ ...t.title1, color: c.ink }}>{rupees(n * 100)}</Text>
          <Text style={{ ...t.headline, color: c.ink }}>to {toName}</Text>
          <Text style={{ ...t.footnote, color: c.muted }}>{to}@dedro{note ? ` · ${note}` : ''}</Text>
          <Text style={{ ...t.caption1, color: c.muted }}>Check the name. Money sent to the wrong person cannot be taken back by DEDRO.</Text>
          <ErrorText text={err} />
          <Button title={`Pay ${rupees(n * 100)}`} busy={busy} onPress={async () => {
            const done = await run(supabase.rpc('wallet_send', { p_username: to, p_rupees: n, p_note: note }), `Sent ${rupees(n * 100)} to ${toName}.`, () => { setAmount(''); setNote(''); setTo(''); });
            if (done) setMode('none');
          }} />
          <Button title="Back" kind="ghost" onPress={() => setMode('send')} />
        </Card>
      ) : null}

      {mode === 'none' && ok ? <Text style={{ ...t.subhead, color: c.gain, fontWeight: '600' }}>{ok}</Text> : null}

      <Card>
        <Text style={{ ...t.headline, color: c.ink }}>Recent activity</Text>
        {entries.length === 0 ? <Text style={{ ...t.subhead, color: c.muted }}>No transactions yet.</Text> : entries.map((x) => (
          <View key={x.id} style={{ flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 6 }}>
            <View style={{ flex: 1 }}>
              <Text style={{ ...t.subhead, color: c.ink }}>{LABEL[x.kind] ?? x.kind}{x.note && x.kind !== 'load' && x.kind !== 'withdraw' ? ` · ${x.note}` : ''}</Text>
              <Text style={{ ...t.caption1, color: c.muted }}>{new Date(x.created_at).toLocaleString('en-IN')}{x.is_demo ? ' · demo' : ''}</Text>
            </View>
            <Text style={{ ...t.headline, color: x.amount_paise > 0 ? c.gain : c.ink }}>{x.amount_paise > 0 ? '+' : '−'}{rupees(x.amount_paise)}</Text>
          </View>
        ))}
      </Card>
    </View>
  );
}
