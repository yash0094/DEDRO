import { router } from 'expo-router';
import { useState } from 'react';
import { Text, View } from 'react-native';
import { Header } from '../src/components/Header';
import { Progress } from '../src/components/kit';
import { Badge, Button, Card, Chip, Empty, ErrorText, Notice, PageTitle, Screen, Shimmer, StatTile } from '../src/components/ui';
import { loadCampaigns } from '../src/lib/campaigns';
import { inrShort } from '../src/lib/format';
import { usePages } from '../src/lib/usePages';
import { c, sp } from '../src/theme';

/** Companies raising money. Investors pledge demo wallet money; it is held until the company closes the round. DEDRO is not a regulated intermediary. */
export default function Capital() {
  const [status, setStatus] = useState<'open' | 'closed'>('open');
  const d = usePages((from, to) => loadCampaigns({ status }, from, to), [status], 30);
  const list = d.list ?? [];
  return (
    <Screen header={<Header variant="inner" />} withNav={false}>
      <PageTitle title="Capital" subtitle="Fundraising rounds on DEDRO.">
        <Button title="Raise for my company" size="sm" kind="secondary" onPress={() => router.push('/companies')} />
        <Button title="My interest" size="sm" kind="secondary" onPress={() => router.push('/applications')} />
      </PageTitle>
      <Notice tone="caution" text="Practice only: pledges use demo money and nobody gets shares. DEDRO reads each round first, but recommends none and is not a regulated intermediary." />
      <View style={{ flexDirection: 'row', gap: sp.md, paddingVertical: sp.xs }}><Chip label="Open" active={status === 'open'} onPress={() => setStatus('open')} /><Chip label="Closed" active={status === 'closed'} onPress={() => setStatus('closed')} /></View>
      <View style={{ flexDirection: 'row', gap: sp.md, flexWrap: 'wrap' }}>
        <StatTile label={d.end ? 'Rounds' : 'Rounds shown'} value={String(list.length)} />
        <StatTile label="Pledged (demo)" value={inrShort(list.reduce((s, x) => s + x.raised, 0))} />
        <StatTile label="Investors" value={String(list.reduce((s, x) => s + x.investors, 0))} />
      </View>
      <ErrorText text={d.err} />
      {!d.list ? <Shimmer width="100%" height={200} radius={12} /> : list.length === 0 ? <Empty title="No rounds" body="Companies start fundraising from their owner tools." /> : list.map((x) => (
        <Card key={x.id} style={{ gap: sp.lg, padding: sp.xl }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: sp.sm }}>
            <View style={{ flex: 1 }}><Text style={{ color: c.ink, fontWeight: '700', fontSize: 18, lineHeight: 24 }}>{x.title}</Text><Text style={{ color: c.faint, fontSize: 13.5, lineHeight: 20 }}>{`${x.company?.name ?? ''} · ${x.company?.industry ?? ''} · closes ${new Date(x.closes_on).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })}`}</Text></View>
            <Badge label={x.company?.stage ?? ''} tone="blue" />
          </View>
          <Progress value={x.raised / x.target_rupees} label={`${inrShort(x.raised)} of ${inrShort(x.target_rupees)}`} right={`${x.investors} investors`} />
          <Button title="View round" size="sm" kind="secondary" onPress={() => router.push(`/campaign/${x.id}`)} />
        </Card>
      ))}
      {d.list && !d.end ? <Button title="Show more rounds" kind="secondary" busy={d.busy} onPress={d.more} /> : null}
    </Screen>
  );
}
