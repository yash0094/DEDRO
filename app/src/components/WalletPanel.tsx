import { router, useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useState, type ReactNode } from 'react';
import { Pressable, Text, View } from 'react-native';
import { useAuth } from '../lib/auth';
import { errorText, supabase } from '../lib/supabase';
import { c, t } from '../theme';
import { GuestNotice } from './GuestNotice';
import { IconAdd, IconBank, IconPeople, IconScan, IconSend } from './WalletIcons';
import { GradientCard } from './Gradient';
import { Button, Card, ErrorText, Field } from './ui';

type Entry = { id: number; amount_paise: number; kind: string; note: string; created_at: string; is_demo: boolean };
type Status = { balance: number; loaded: number; sent_beneficiary: number; sent_other: number; kyc: 'none' | 'verified'; frozen: boolean };
type Ben = { beneficiary_id: string; profile: { username: string | null; full_name: string } | null };
type Tab = 'activity' | 'people' | 'limits';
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
const LABEL: Record<string, string> = { load: 'Money added', send: 'Sent', receive: 'Received', withdraw: 'To your bank', hold: 'Held safely', release: 'Payment received', refund: 'Refund' };

function Tile({ label, onPress, children }: { label: string; onPress: () => void; children: ReactNode }) {
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={label} style={{ flex: 1, alignItems: 'center', gap: 8 }}>
      <View style={{ width: 60, height: 60, borderRadius: 30, backgroundColor: c.amethyst, alignItems: 'center', justifyContent: 'center', shadowColor: c.amethyst, shadowOpacity: 0.5, shadowRadius: 10, shadowOffset: { width: 0, height: 4 }, elevation: 6 }}>{children}</View>
      <Text style={{ ...t.footnote, color: c.ink, fontWeight: '600', textAlign: 'center' }} numberOfLines={2}>{label}</Text>
    </Pressable>
  );
}

function Bar({ label, used, limit }: { label: string; used: number; limit: number }) {
  const pct = Math.min(1, used / (limit * 100));
  return (
    <View style={{ gap: 6 }}>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
        <Text style={{ ...t.subhead, color: c.ink }}>{label}</Text>
        <Text style={{ ...t.footnote, color: c.muted }}>{rupees(used)} of {rupees(limit * 100)}</Text>
      </View>
      <View style={{ height: 8, borderRadius: 4, backgroundColor: c.surface2, overflow: 'hidden' }}>
        <View style={{ width: `${Math.max(2, pct * 100)}%`, height: 8, borderRadius: 4, backgroundColor: pct > 0.85 ? c.loss : c.amethystBright }} />
      </View>
    </View>
  );
}

const dayLabel = (iso: string) => {
  const d = new Date(iso), n = new Date();
  const same = (a: Date, b: Date) => a.toDateString() === b.toDateString();
  const y = new Date(n); y.setDate(n.getDate() - 1);
  return same(d, n) ? 'Today' : same(d, y) ? 'Yesterday' : d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
};
const ICON: Record<string, string> = { load: '+', send: '↗', receive: '↙', withdraw: '🏦', hold: '🔒', release: '↙', refund: '↩' };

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
  const [tab, setTab] = useState<Tab>('activity');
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
    <GradientCard colors={['#B58CFF', '#7A45F0', '#2E1470']} style={{ padding: 22, gap: 18 }}>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
        <Text style={{ ...t.headline, color: c.white, letterSpacing: 1.5 }}>DEDRO  WALLET</Text>
        <View style={{ backgroundColor: '#FFFFFF2E', borderRadius: 999, paddingHorizontal: 10, paddingVertical: 4 }}>
          <Text style={{ ...t.caption1, color: c.white, fontWeight: '600', letterSpacing: 0.8 }}>DEMO MONEY</Text>
        </View>
      </View>
      <Pressable onPress={() => setShow((v) => !v)} accessibilityRole="button" accessibilityLabel={show ? 'Hide balance' : 'Show balance'}>
        <Text style={{ ...t.footnote, color: '#FFFFFFD9' }}>Available balance</Text>
        <Text style={{ fontSize: 38.5, lineHeight: 46, fontWeight: '700', letterSpacing: 0.4, color: c.white }}>{show ? (st ? rupees(st.balance) : '…') : '₹ ••••••'}</Text>
        <Text style={{ ...t.caption1, color: '#FFFFFFB3' }}>{show ? 'Tap to hide' : 'Tap to show balance'}</Text>
      </Pressable>
      {kycDone ? (
        <View style={{ backgroundColor: '#0000002E', borderRadius: 16, padding: 14, gap: 10 }}>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
            <View style={{ flex: 1 }}>
              <Text style={{ ...t.caption2, color: '#FFFFFFB3', letterSpacing: 1 }}>ACCOUNT HOLDER</Text>
              <Text style={{ ...t.headline, color: c.white }} numberOfLines={1}>{(holder ?? '').toUpperCase()}</Text>
            </View>
            <View style={{ alignItems: 'flex-end' }}>
              <Text style={{ ...t.caption2, color: '#FFFFFFB3', letterSpacing: 1 }}>KYC</Text>
              <Text style={{ ...t.subhead, color: '#7CFFC0', fontWeight: '600' }}>✓ Verified</Text>
            </View>
          </View>
          <View style={{ height: 1, backgroundColor: '#FFFFFF26' }} />
          <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
            <View style={{ flex: 1 }}>
              <Text style={{ ...t.caption2, color: '#FFFFFFB3', letterSpacing: 1 }}>DEDRO ID</Text>
              <Text style={{ ...t.subhead, color: c.white }}>{username ? `${username}@dedro` : '—'}</Text>
            </View>
            <View style={{ flex: 1, alignItems: 'flex-end' }}>
              <Text style={{ ...t.caption2, color: '#FFFFFFB3', letterSpacing: 1 }}>LINKED BANK</Text>
              <Text style={{ ...t.subhead, color: c.white }}>Demo Bank ••0000</Text>
            </View>
          </View>
        </View>
      ) : null}
      {st?.frozen ? <Text style={{ ...t.footnote, color: c.white, fontWeight: '600' }}>This wallet is frozen.</Text> : null}
    </GradientCard>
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

      <View style={{ flexDirection: 'row', gap: 4, paddingVertical: 6 }}>
        <Tile label="Scan QR" onPress={() => router.push('/scan')}><IconScan color={c.white} /></Tile>
        <Tile label="Send" onPress={() => pick('send')}><IconSend color={c.white} /></Tile>
        <Tile label="Add money" onPress={() => pick('add')}><IconAdd color={c.white} /></Tile>
        <Tile label="To bank" onPress={() => pick('withdraw')}><IconBank color={c.white} /></Tile>
        <Tile label="My QR" onPress={() => router.push('/scan?tab=mine')}><IconScan color={c.white} size={22} /></Tile>
      </View>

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

      <View style={{ flexDirection: 'row', backgroundColor: c.surface, borderRadius: 14, padding: 4, borderWidth: 1, borderColor: c.line }}>
        {(['activity', 'people', 'limits'] as Tab[]).map((k) => (
          <Pressable key={k} onPress={() => { setTab(k); setErr(null); setOk(null); }} style={{ flex: 1, paddingVertical: 9, borderRadius: 10, alignItems: 'center', backgroundColor: tab === k ? c.amethyst : 'transparent' }}>
            <Text style={{ ...t.subhead, fontWeight: '600', color: tab === k ? c.white : c.muted }}>{k === 'activity' ? 'Activity' : k === 'people' ? 'People' : 'Limits'}</Text>
          </Pressable>
        ))}
      </View>

      {tab === 'limits' && st ? (
        <Card>
          <Bar label="Added this month" used={st.loaded} limit={LIMITS.load} />
          <Bar label="Sent to saved people" used={st.sent_beneficiary} limit={LIMITS.sendBeneficiary} />
          <Bar label="Sent to others" used={st.sent_other} limit={LIMITS.sendOther} />
          <Bar label="Wallet balance" used={st.balance} limit={100000} />
          <Text style={{ ...t.caption1, color: c.muted }}>Same limits as the real wallet. Resets on the 1st of each month (IST).</Text>
        </Card>
      ) : null}

      {tab === 'people' ? (
        <Card>
          <Text style={{ ...t.footnote, color: c.muted }}>Saved people can receive up to ₹1,00,000 a month. Others: ₹10,000 a month.</Text>
          {bens.length === 0 ? <Text style={{ ...t.subhead, color: c.muted }}>No one saved yet.</Text> : bens.map((b) => (
            <View key={b.beneficiary_id} style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 6 }}>
              <View style={{ width: 40, height: 40, borderRadius: 20, backgroundColor: c.amethystDeep, alignItems: 'center', justifyContent: 'center' }}>
                <Text style={{ ...t.headline, color: c.white }}>{(b.profile?.full_name || b.profile?.username || '?').charAt(0).toUpperCase()}</Text>
              </View>
              <View style={{ flex: 1 }}>
                <Text style={{ ...t.subhead, color: c.ink, fontWeight: '600' }}>{b.profile?.full_name || 'Member'}</Text>
                <Text style={{ ...t.caption1, color: c.muted }}>{b.profile?.username ? `${b.profile.username}@dedro` : ''}</Text>
              </View>
              <Pressable onPress={() => { if (b.profile?.username) { setTo(b.profile.username); setMode('send'); } }}><Text style={{ ...t.subhead, color: c.amethystBright, fontWeight: '600' }}>Pay</Text></Pressable>
              <Pressable onPress={() => b.profile?.username && run(supabase.rpc('wallet_remove_beneficiary', { p_username: b.profile.username }), 'Removed.')}><Text style={{ ...t.subhead, color: c.loss }}>Remove</Text></Pressable>
            </View>
          ))}
          <Field label="Add by username" value={to} onChangeText={setTo} autoCapitalize="none" placeholder="e.g. rahul_k" />
          <ErrorText text={err} />
          {ok ? <Text style={{ ...t.subhead, color: c.gain, fontWeight: '600' }}>{ok}</Text> : null}
          <Button title="Save beneficiary" busy={busy} onPress={() => run(supabase.rpc('wallet_add_beneficiary', { p_username: to.trim().replace(/^@/, '') }), 'Saved.', () => setTo(''))} />
        </Card>
      ) : null}

      {tab === 'activity' ? (
        <Card>
          {entries.length === 0 ? <Text style={{ ...t.subhead, color: c.muted }}>No transactions yet. Add demo money to start.</Text> : entries.map((x, i) => (
            <View key={x.id}>
              {i === 0 || dayLabel(entries[i - 1].created_at) !== dayLabel(x.created_at) ? <Text style={{ ...t.caption1, color: c.muted, letterSpacing: 0.8, marginTop: i === 0 ? 0 : 10, marginBottom: 4 }}>{dayLabel(x.created_at).toUpperCase()}</Text> : null}
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 8 }}>
                <View style={{ width: 40, height: 40, borderRadius: 20, backgroundColor: x.amount_paise > 0 ? '#16452F' : c.amethystDeep, alignItems: 'center', justifyContent: 'center' }}>
                  <Text style={{ ...t.headline, color: x.amount_paise > 0 ? c.gain : c.white }}>{ICON[x.kind] ?? '•'}</Text>
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={{ ...t.subhead, color: c.ink, fontWeight: '600' }}>{LABEL[x.kind] ?? x.kind}</Text>
                  <Text style={{ ...t.caption1, color: c.muted }} numberOfLines={1}>{x.note && x.kind !== 'load' && x.kind !== 'withdraw' ? `${x.note} · ` : ''}{new Date(x.created_at).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' })}{x.is_demo ? ' · demo' : ''}</Text>
                </View>
                <Text style={{ ...t.headline, color: x.amount_paise > 0 ? c.gain : c.ink }}>{x.amount_paise > 0 ? '+' : '−'}{rupees(x.amount_paise)}</Text>
              </View>
            </View>
          ))}
        </Card>
      ) : null}
    </View>
  );
}
