import { router } from 'expo-router';
import { useState } from 'react';
import { Text, View } from 'react-native';
import { Header } from '../src/components/Header';
import { Progress } from '../src/components/kit';
import { Badge, Button, Card, Chip, Empty, ErrorText, Notice, PageTitle, Screen, Shimmer, StatTile } from '../src/components/ui';
import { loadCampaigns } from '../src/lib/campaigns';
import { inrShort } from '../src/lib/format';
import { useLoad } from '../src/lib/useLoad';
import { c, sp } from '../src/theme';

/** Companies raising money. Investors pledge demo wallet money; it is held until the company closes the round. DEDRO is not a regulated intermediary. */
export default function Capital() {
  const [status, setStatus] = useState<'open' | 'closed'>('open');
  const d = useLoad(() => loadCampaigns({ status }), [status]);
  const list = d.data ?? [];
  return (
    <Screen header={<Header variant="inner" />} withNav={false}>
      <PageTitle title="Capital" subtitle="Fundraising rounds on DEDRO.">
        <Button title="Raise for my company" size="sm" kind="secondary" onPress={() => router.push('/companies')} />
        <Button title="My interest" size="sm" kind="secondary" onPress={() => router.push('/applications')} />
      </PageTitle>
      <Notice tone="caution" text="DEDRO is not a regulated intermediary. Registering interest is not an investment, and no money moves through DEDRO. Do your own checks." />
      <View style={{ flexDirection: 'row', gap: sp.sm }}><Chip label="Open" active={status === 'open'} onPress={() => setStatus('open')} /><Chip label="Closed" active={status === 'closed'} onPress={() => setStatus('closed')} /></View>
      <View style={{ flexDirection: 'row', gap: sp.md, flexWrap: 'wrap' }}>
        <StatTile label="Rounds" value={String(list.length)} />
        <StatTile label="Interest registered" value={inrShort(list.reduce((s, x) => s + x.raised, 0))} />
        <StatTile label="Investors" value={String(list.reduce((s, x) => s + x.investors, 0))} />
      </View>
      <ErrorText text={d.err} />
      {!d.data ? <Shimmer width="100%" height={200} radius={12} /> : list.length === 0 ? <Empty title="No rounds" body="Companies start fundraising from their owner tools." /> : list.map((x) => (
        <Card key={x.id} style={{ gap: sp.sm }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: sp.sm }}>
            <View style={{ flex: 1 }}><Text style={{ color: c.ink, fontWeight: '800', fontSize: 16 }}>{x.title}</Text><Text style={{ color: c.faint, fontSize: 12.5 }}>{x.company?.name} · {x.company?.industry} · closes {new Date(x.closes_on).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })}</Text></View>
            <Badge label={x.company?.stage ?? ''} tone="blue" />
          </View>
          <Progress value={x.raised / x.target_rupees} label={`${inrShort(x.raised)} of ${inrShort(x.target_rupees)}`} right={`${x.investors} investors`} />
          <Button title="View round" size="sm" kind="secondary" onPress={() => router.push(`/campaign/${x.id}`)} />
        </Card>
      ))}
    </Screen>
  );
}
