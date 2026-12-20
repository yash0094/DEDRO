import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Text } from 'react-native';
import { Header } from '../../src/components/Header';
import { Progress, ReceiptButton } from '../../src/components/kit';
import { Button, Card, DemoMoney, Empty, ErrorText, Field, Notice, PageTitle, Screen, SectionHeader, Shimmer, StatTile } from '../../src/components/ui';
import { View } from 'react-native';
import { useAuth } from '../../src/lib/auth';
import { loadCampaigns } from '../../src/lib/campaigns';
import { inrShort } from '../../src/lib/format';
import { errorText, rpcOk, supabase } from '../../src/lib/supabase';
import { useLoad } from '../../src/lib/useLoad';
import { c, sp } from '../../src/theme';

export default function CampaignPage() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { uid, isGuest } = useAuth();
  const [amount, setAmount] = useState('');
  const [note, setNote] = useState('');
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const d = useLoad(async () => {
    const [list, mine] = await Promise.all([loadCampaigns({ id: String(id) }), supabase.from('campaign_interests').select('amount_rupees,settled').eq('campaign_id', id).eq('user_id', uid).maybeSingle()]);
    const x = list[0] ?? null;
    const own = x ? await supabase.from('companies').select('id').eq('id', x.company_id).eq('owner_id', uid).maybeSingle() : null;
    return { x, mine: mine.data as { amount_rupees: number; settled: 'held' | 'released' | 'refunded' } | null, isOwner: !!own?.data };
  }, [id, uid]);
  if (!d.data) return <Screen header={<Header variant="inner" />} withNav={false}><ErrorText text={d.err} /><Shimmer width="100%" height={200} radius={12} /></Screen>;
  const { x, mine, isOwner } = d.data;
  if (!x) return <Screen header={<Header variant="inner" />} withNav={false}><Empty title="Round not found" body="It may have been removed." /></Screen>;
  const n = Math.floor(Number(amount.replace(/[^0-9]/g, '')) || 0);
  async function register() {
    if (n < x!.min_ticket) return setErr(`The minimum is ₹${x!.min_ticket.toLocaleString('en-IN')}.`);
    setBusy(true); const m = await rpcOk('pledge_campaign', { p_campaign: id, p_rupees: n, p_note: note.trim() }); setBusy(false);
    if (m) setErr(m); else { setErr(null); setAmount(''); setNote(''); d.reload(); }
  }
  async function withdraw() { setBusy(true); const m = await rpcOk('withdraw_pledge', { p_campaign: id }); setBusy(false); if (m) setErr(m); else { setErr(null); d.reload(); } }
  async function closeRound() {
    setBusy(true); const { data, error } = await supabase.rpc('close_campaign', { p_campaign: id }); setBusy(false);
    if (error) return setErr(errorText(error));
    if (data === 'ok' || data === 'ok_refunded') { setErr(null); d.reload(); } else setErr(errorText(String(data)));
  }
  return (
    <Screen header={<Header variant="inner" />} withNav={false}>
      <PageTitle title={x.title} badge={x.status === 'open' ? 'Open' : 'Closed'} subtitle={`${x.company?.name} · ${x.company?.industry} · ${x.company?.stage}`}>
        <Button title="Company" size="sm" kind="secondary" onPress={() => router.push(`/company/${x.company_id}`)} />
      </PageTitle>
      <Card style={{ gap: sp.md }}>
        <Progress value={x.raised / x.target_rupees} label={`${inrShort(x.raised)} interest`} right={`target ${inrShort(x.target_rupees)}`} />
        <View style={{ flexDirection: 'row', gap: sp.sm }}>
          <StatTile label="Investors" value={String(x.investors)} style={{ minWidth: 0 }} />
          <StatTile label="Min ticket" value={inrShort(x.min_ticket)} style={{ minWidth: 0 }} />
          <StatTile label="Closes" value={new Date(x.closes_on).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })} style={{ minWidth: 0 }} />
        </View>
      </Card>
      <Card><SectionHeader title="About this round" /><Text style={{ color: c.muted, lineHeight: 21 }}>{x.summary || 'No summary.'}</Text></Card>
      {mine ? (
        <Card style={{ gap: sp.sm }}>
          <SectionHeader title="Your pledge" caption={mine.settled === 'held' ? 'Held safely until the company closes the round' : mine.settled === 'released' ? 'Paid to the company' : 'Refunded to your wallet'} />
          <Text style={{ color: c.ink, fontWeight: '700' }}>₹{Number(mine.amount_rupees).toLocaleString('en-IN')} <Text style={{ color: c.faint, fontWeight: '500' }}>(demo money)</Text></Text>
          <ReceiptButton title="Funding pledge" lines={[['Round', x.title], ['Company', x.company?.name ?? ''], ['Amount', `₹${Number(mine.amount_rupees).toLocaleString('en-IN')}`], ['Status', mine.settled]]} />
          <ErrorText text={err} />
          {mine.settled === 'held' && x.status === 'open' ? <Button title="Withdraw and get a refund" kind="danger" size="sm" busy={busy} onPress={withdraw} /> : null}
        </Card>
      ) : x.status === 'open' && !isGuest ? (
        <Card style={{ gap: sp.sm }}>
          <DemoMoney />
          <SectionHeader title="Pledge demo money" caption="Your pledge is held from your wallet. The company sees your name, amount and note. If the round reaches its target and the company closes it, the money goes to them; otherwise it comes back to you." />
          <Field label="Amount (₹)" value={amount} onChangeText={setAmount} keyboardType="number-pad" />
          <Field label="Note (optional)" value={note} onChangeText={setNote} multiline maxLength={600} />
          <ErrorText text={err} />
          <Button title="Pledge from my wallet" busy={busy} disabled={!n} onPress={register} />
        </Card>
      ) : null}
      {isOwner && x.status === 'open' ? (
        <Card style={{ gap: sp.sm }}>
          <SectionHeader title="Close this round" caption="If the target is reached, all held pledges are paid to your wallet. If not, every investor is refunded." />
          <ErrorText text={err} />
          <Button title="Close round" kind="secondary" busy={busy} onPress={closeRound} />
        </Card>
      ) : null}
      <Notice tone="caution" text="Investing in startups is risky; you can lose all your money. DEDRO is not a regulated intermediary and gives no investment advice." />
    </Screen>
  );
}
