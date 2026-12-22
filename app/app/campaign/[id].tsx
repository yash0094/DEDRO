import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Text } from 'react-native';
import { Header } from '../../src/components/Header';
import { Progress, ReceiptButton } from '../../src/components/kit';
import { RoundInterest, reviewOf } from '../../src/components/RoundTools';
import { Badge, Button, Card, DemoMoney, Empty, ErrorText, Field, Notice, PageTitle, Screen, SectionHeader, Shimmer, StatTile } from '../../src/components/ui';
import { View } from 'react-native';
import { useAuth } from '../../src/lib/auth';
import { isLive, loadCampaigns } from '../../src/lib/campaigns';
import { inrShort } from '../../src/lib/format';
import { errorText, rpcOk, supabase } from '../../src/lib/supabase';
import { useSeen } from '../../src/lib/recent';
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
    const f = x?.company?.owner_id ? await supabase.from('profiles').select('id,full_name,kyc_verified').eq('id', x.company.owner_id).maybeSingle() : null;
    return { x, mine: mine.data as { amount_rupees: number; settled: 'held' | 'released' | 'refunded' } | null, isOwner: !!uid && x?.company?.owner_id === uid, founder: (f?.data ?? null) as { id: string; full_name: string; kyc_verified: boolean } | null };
  }, [id, uid]);
  useSeen(uid, 'campaign', id, d.data?.x?.title);
  if (!d.data) return <Screen header={<Header variant="inner" />} withNav={false}><ErrorText text={d.err} /><Shimmer width="100%" height={200} radius={12} /></Screen>;
  const { x, mine, isOwner, founder } = d.data;
  if (!x) return <Screen header={<Header variant="inner" />} withNav={false}><Empty title="Round not found" body="It may have been removed." /></Screen>;
  const live = isLive(x);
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
      <PageTitle title={x.title} badge={!live ? reviewOf(x)[0] : x.status === 'open' ? 'Open' : 'Closed'} subtitle={`${x.company?.name} · ${x.company?.industry} · ${x.company?.stage}`}>
        <Button title="Company" size="sm" kind="secondary" onPress={() => router.push(`/company/${x.company_id}`)} />
        {isOwner ? <Button title="Owner tools" size="sm" kind="secondary" onPress={() => router.push(`/company/manage/${x.company_id}?tab=capital`)} /> : null}
      </PageTitle>
      {!live ? <Notice text={isOwner ? 'Only you and DEDRO can see this. It opens to others after the review. Edit or send it from your owner tools.' : 'Only the company and DEDRO can see this round until it is reviewed.'} /> : null}
      <Card style={{ gap: sp.md }}>
        <Progress value={x.raised / x.target_rupees} label={`${inrShort(x.raised)} pledged (demo)`} right={`target ${inrShort(x.target_rupees)}`} />
        <View style={{ flexDirection: 'row', gap: sp.sm }}>
          <StatTile label="Investors" value={String(x.investors)} style={{ minWidth: 0 }} />
          <StatTile label="Min ticket" value={inrShort(x.min_ticket)} style={{ minWidth: 0 }} />
          <StatTile label="Closes" value={new Date(x.closes_on).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })} style={{ minWidth: 0 }} />
        </View>
      </Card>
      <Card style={{ gap: sp.sm }}>
        <SectionHeader title="About this round" /><Text style={{ color: c.muted, lineHeight: 21 }}>{x.summary || 'No summary.'}</Text>
        {([['What the money is for', x.use_of_funds], ['Who pays, and for what', x.business_model], ['What could go wrong', x.risks]] as const).map(([t, v]) => v ? <View key={t} style={{ gap: 2 }}><Text style={{ color: c.ink, fontWeight: '700' }}>{t}</Text><Text style={{ color: c.muted, lineHeight: 21 }}>{v}</Text></View> : null)}
      </Card>
      {founder ? (
        <Card style={{ gap: sp.sm }}>
          <SectionHeader title="Who is behind it" />
          <Text style={{ color: c.ink, fontWeight: '700' }} onPress={() => router.push(`/person/${founder.id}`)}>{founder.full_name || 'No name'}</Text>
          <View style={{ flexDirection: 'row', gap: sp.sm, flexWrap: 'wrap' }}><Badge label={founder.kyc_verified ? 'Identity checked' : 'Identity not checked'} tone={founder.kyc_verified ? 'gain' : 'caution'} /><Badge label={x.company?.verified ? 'Company verified' : 'Company not verified'} tone={x.company?.verified ? 'gain' : 'caution'} /></View>
          <Text style={{ color: c.faint, fontSize: 12.5 }}>{x.reviewed_at ? `DEDRO read this round on ${new Date(x.reviewed_at).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })}. That is not a recommendation and not a promise that anything here is true.` : 'DEDRO has not reviewed this round.'}</Text>
        </Card>
      ) : null}
      {mine ? (
        <Card style={{ gap: sp.sm }}>
          <SectionHeader title="Your pledge" caption={mine.settled === 'held' ? 'Held safely until the company closes the round' : mine.settled === 'released' ? 'Paid to the company' : 'Refunded to your wallet'} />
          <Text style={{ color: c.ink, fontWeight: '700' }}>₹{Number(mine.amount_rupees).toLocaleString('en-IN')} <Text style={{ color: c.faint, fontWeight: '500' }}>(demo money)</Text></Text>
          <ReceiptButton title="Funding pledge" lines={[['Round', x.title], ['Company', x.company?.name ?? ''], ['Amount', `₹${Number(mine.amount_rupees).toLocaleString('en-IN')}`], ['Status', mine.settled]]} />
          <ErrorText text={err} />
          {mine.settled === 'held' && x.status === 'open' ? <Button title="Withdraw and get a refund" kind="danger" size="sm" busy={busy} onPress={withdraw} /> : null}
        </Card>
      ) : live && !isOwner && x.status === 'open' && !isGuest ? (
        <Card style={{ gap: sp.sm }}>
          <DemoMoney />
          <SectionHeader title="Pledge demo money" caption="Your pledge is held from your wallet. The company sees your name, amount and note. If the round reaches its target and the company closes it, the money goes to them; otherwise it comes back to you." />
          <Field label="Amount (₹)" value={amount} onChangeText={setAmount} keyboardType="number-pad" />
          <Field label="Note (optional)" value={note} onChangeText={setNote} multiline maxLength={600} />
          <ErrorText text={err} />
          <Button title="Pledge from my wallet" busy={busy} disabled={!n} onPress={register} />
        </Card>
      ) : null}
      {!isGuest ? <RoundInterest id={String(id)} uid={uid} isOwner={isOwner} live={live && x.status === 'open'} /> : null}
      {isOwner && live && x.status === 'open' ? (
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
