import { useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { Text, View } from 'react-native';
import { GuestNotice, useIsGuest } from '../src/components/GuestNotice';
import { Header } from '../src/components/Header';
import { Button, Card, Chip, Empty, ErrorText, Field, Loading, Screen } from '../src/components/ui';
import { useUserId } from '../src/lib/auth';
import { moneyMessage } from '../src/lib/money';
import { errorText, supabase } from '../src/lib/supabase';
import { c, t } from '../src/theme';

type Campaign = { id: string; created_by: string; title: string; description: string; target_rupees: number; ends_at: string; status: 'open' | 'funded' | 'refunded' };
type Progress = { raised_paise: number; backers: number; mine: number };
const rupees = (p: number) => `₹${(p / 100).toLocaleString('en-IN')}`;

/**
 * Fundraising with DEMO money. All-or-nothing: backers' money is held safely.
 * Target reached by the end date -> the owner is paid. Not reached -> everyone is refunded.
 * (Real-money fundraising needs legal approval first. This is a practice version of the same flow.)
 */
export default function Fundraise() {
  const uid = useUserId();
  const guest = useIsGuest();
  const [list, setList] = useState<Campaign[] | null>(null);
  const [prog, setProg] = useState<Record<string, Progress>>({});
  const [make, setMake] = useState(false);
  const [f, setF] = useState({ title: '', description: '', target: '', days: '14' });
  const [amt, setAmt] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [ok, setOk] = useState<string | null>(null);

  const load = useCallback(async () => {
    const { data, error } = await supabase.from('campaigns').select('*').order('created_at', { ascending: false }).limit(30);
    if (error) setErr(errorText(error));
    const rows = (data ?? []) as Campaign[];
    setList(rows);
    const entries = await Promise.all(rows.map(async (r) => [r.id, (await supabase.rpc('campaign_progress', { p_campaign: r.id })).data as Progress] as const));
    setProg(Object.fromEntries(entries));
  }, []);
  useFocusEffect(useCallback(() => { if (!guest) load(); }, [guest, load]));

  async function call(key: string, fn: string, args: Record<string, unknown>, done: string) {
    setBusy(key); setErr(null); setOk(null);
    const { data, error } = await supabase.rpc(fn, args);
    setBusy(null);
    if (error) return setErr(errorText(error));
    const code = String(data);
    if (code === 'ok' || code === 'funded' || code === 'refunded') { setOk(code === 'funded' ? 'Target reached: the owner has been paid.' : code === 'refunded' ? 'Target not reached: everyone was refunded.' : done); load(); return true; }
    setErr(moneyMessage(code));
  }

  if (guest) return <Screen header={<Header variant="inner" title="Fundraising" />} withNav={false}><GuestNotice what="back or start a campaign" /></Screen>;

  return (
    <Screen header={<Header variant="inner" title="Fundraising" />} withNav={false}>
      <Card style={{ borderColor: c.amethyst }}>
        <Text style={{ ...t.footnote, color: c.muted }}>Practice version with demo money. All or nothing: if the target is not reached by the end date, everyone gets their money back.</Text>
      </Card>
      <Button title={make ? 'Close form' : 'Start a campaign'} kind={make ? 'ghost' : 'primary'} onPress={() => setMake(!make)} />
      {make ? (
        <Card>
          <Field label="Title" value={f.title} onChangeText={(x) => setF({ ...f, title: x })} maxLength={80} />
          <Field label="What is it for?" value={f.description} onChangeText={(x) => setF({ ...f, description: x })} multiline maxLength={1000} />
          <Field label="Target in rupees (1,000 to 50,000)" value={f.target} onChangeText={(x) => setF({ ...f, target: x.replace(/[^0-9]/g, '') })} keyboardType="number-pad" />
          <Field label="Days to run (1 to 60)" value={f.days} onChangeText={(x) => setF({ ...f, days: x.replace(/[^0-9]/g, '') })} keyboardType="number-pad" />
          <Button title="Start campaign" busy={busy === 'new'} onPress={async () => {
            const done = await call('new', 'campaign_create', { p_title: f.title, p_description: f.description, p_target: Number(f.target), p_days: Number(f.days) }, 'Campaign started.');
            if (done) { setMake(false); setF({ title: '', description: '', target: '', days: '14' }); }
          }} />
        </Card>
      ) : null}
      <ErrorText text={err} />
      {ok ? <Text style={{ color: c.gain, fontWeight: '600' }}>{ok}</Text> : null}

      {list === null ? <Loading /> : list.length === 0 ? <Empty title="No campaigns yet" body="Start the first one." /> : list.map((x) => {
        const p = prog[x.id] ?? { raised_paise: 0, backers: 0, mine: 0 };
        const pct = Math.min(1, p.raised_paise / (x.target_rupees * 100));
        const ended = new Date(x.ends_at) <= new Date();
        const mine = x.created_by === uid;
        return (
          <Card key={x.id}>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 8 }}>
              <Text style={{ ...t.headline, color: c.ink, flex: 1 }}>{x.title}</Text>
              <Chip label={x.status === 'open' ? (ended ? 'Ended' : 'Open') : x.status === 'funded' ? 'Funded' : 'Refunded'} active={x.status === 'funded'} onPress={() => {}} />
            </View>
            {x.description ? <Text style={{ ...t.subhead, color: c.muted }}>{x.description}</Text> : null}
            <View style={{ height: 8, borderRadius: 4, backgroundColor: c.surface2, overflow: 'hidden' }}>
              <View style={{ width: `${Math.max(2, pct * 100)}%`, height: 8, backgroundColor: pct >= 1 ? c.gain : c.amethystBright }} />
            </View>
            <Text style={{ ...t.footnote, color: c.muted }}>{rupees(p.raised_paise)} of ₹{x.target_rupees.toLocaleString('en-IN')} · {p.backers} backers · {ended ? 'ended' : 'ends'} {new Date(x.ends_at).toLocaleDateString('en-IN')}</Text>
            {x.status === 'open' && !ended && !mine && p.mine === 0 ? (
              <View style={{ flexDirection: 'row', gap: 8, alignItems: 'flex-end' }}>
                <View style={{ flex: 1 }}><Field label="Back with (₹100 to ₹10,000)" value={amt[x.id] ?? ''} onChangeText={(v) => setAmt({ ...amt, [x.id]: v.replace(/[^0-9]/g, '') })} keyboardType="number-pad" /></View>
                <Button title="Back it" busy={busy === x.id} onPress={() => call(x.id, 'campaign_pledge', { p_campaign: x.id, p_rupees: Number(amt[x.id] ?? 0) }, 'Thank you. Your money is held safely until the campaign ends.')} />
              </View>
            ) : null}
            {x.status === 'open' && p.mine > 0 ? (
              <>
                <Text style={{ ...t.subhead, color: c.gain }}>You backed ₹{p.mine}. It is held safely.</Text>
                <Button title="Take my pledge back" kind="ghost" busy={busy === x.id} onPress={() => call(x.id, 'campaign_unpledge', { p_campaign: x.id }, 'Pledge returned to your wallet.')} />
              </>
            ) : null}
            {x.status === 'open' && ended ? <Button title="Finish campaign (pay out or refund)" busy={busy === x.id} onPress={() => call(x.id, 'campaign_settle', { p_campaign: x.id }, 'Done.')} /> : null}
          </Card>
        );
      })}
    </Screen>
  );
}
