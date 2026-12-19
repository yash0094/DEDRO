import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Text } from 'react-native';
import { Header } from '../../src/components/Header';
import { Progress } from '../../src/components/kit';
import { Button, Card, Empty, ErrorText, Field, Notice, PageTitle, Screen, SectionHeader, Shimmer, StatTile } from '../../src/components/ui';
import { View } from 'react-native';
import { useAuth } from '../../src/lib/auth';
import { loadCampaigns } from '../../src/lib/campaigns';
import { inrShort } from '../../src/lib/format';
import { errorText, supabase } from '../../src/lib/supabase';
import { useLoad } from '../../src/lib/useLoad';
import { c, sp } from '../../src/theme';

export default function CampaignPage() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { uid, isGuest } = useAuth();
  const [amount, setAmount] = useState('');
  const [note, setNote] = useState('');
  const [err, setErr] = useState<string | null>(null);
  const d = useLoad(async () => {
    const [list, mine] = await Promise.all([loadCampaigns({ id: String(id) }), supabase.from('campaign_interests').select('amount_rupees').eq('campaign_id', id).eq('user_id', uid).maybeSingle()]);
    return { x: list[0] ?? null, mine: mine.data as { amount_rupees: number } | null };
  }, [id, uid]);
  if (!d.data) return <Screen header={<Header variant="inner" />} withNav={false}><ErrorText text={d.err} /><Shimmer width="100%" height={200} radius={12} /></Screen>;
  const { x, mine } = d.data;
  if (!x) return <Screen header={<Header variant="inner" />} withNav={false}><Empty title="Round not found" body="It may have been removed." /></Screen>;
  const n = Math.floor(Number(amount.replace(/[^0-9]/g, '')) || 0);
  async function register() {
    if (n < x!.min_ticket) return setErr(`The minimum is ₹${x!.min_ticket.toLocaleString('en-IN')}.`);
    const { error } = await supabase.from('campaign_interests').insert({ campaign_id: id, amount_rupees: n, note: note.trim() });
    if (error) setErr(errorText(error)); else d.reload();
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
          <SectionHeader title="Your interest" />
          <Text style={{ color: c.ink, fontWeight: '700' }}>₹{Number(mine.amount_rupees).toLocaleString('en-IN')}</Text>
          <Button title="Withdraw interest" kind="danger" size="sm" onPress={async () => { await supabase.from('campaign_interests').delete().eq('campaign_id', id).eq('user_id', uid); d.reload(); }} />
        </Card>
      ) : x.status === 'open' && !isGuest ? (
        <Card style={{ gap: sp.sm }}>
          <SectionHeader title="Register interest" caption="The company sees your name, amount and note. No money moves." />
          <Field label="Amount you would consider (₹)" value={amount} onChangeText={setAmount} keyboardType="number-pad" />
          <Field label="Note (optional)" value={note} onChangeText={setNote} multiline maxLength={600} />
          <ErrorText text={err} />
          <Button title="Register interest" disabled={!n} onPress={register} />
        </Card>
      ) : null}
      <Notice tone="caution" text="Investing in startups is risky; you can lose all your money. DEDRO is not a regulated intermediary and gives no investment advice." />
    </Screen>
  );
}
