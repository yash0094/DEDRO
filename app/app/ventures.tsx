import { router } from 'expo-router';
import { useState } from 'react';
import { Text, View } from 'react-native';
import { Header } from '../src/components/Header';
import { Progress } from '../src/components/kit';
import { Badge, Card, Chip, Empty, ErrorText, PageTitle, Screen, Shimmer } from '../src/components/ui';
import { loadCampaigns } from '../src/lib/campaigns';
import { supabase } from '../src/lib/supabase';
import { rows, useLoad } from '../src/lib/useLoad';
import { c, sp } from '../src/theme';

const STAGES: [string, string][] = [['all', 'All stages'], ['idea', 'Idea'], ['pre-seed', 'Pre-seed'], ['seed', 'Seed'], ['series-a', 'Series A'], ['growth', 'Growth']];
/** Startups by stage, with funding progress, team size and interested investors. */
export default function Ventures() {
  const [stage, setStage] = useState('all');
  const d = useLoad(async () => {
    const [cos, camps] = await Promise.all([
      supabase.from('companies').select('id,name,tagline,stage,industry,team_size,verified').eq('status', 'approved').neq('stage', 'operating').order('created_at', { ascending: false }),
      loadCampaigns({ status: 'open' }),
    ]);
    return { cos: rows(cos) as { id: string; name: string; tagline: string; stage: string; industry: string; team_size: number | null; verified: boolean }[], camps };
  }, []);
  const shown = (d.data?.cos ?? []).filter((x) => stage === 'all' || x.stage === stage);
  return (
    <Screen header={<Header variant="inner" />} withNav={false}>
      <PageTitle title="Ventures" subtitle="Startups on DEDRO, by stage." />
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: sp.sm }}>{STAGES.map(([k, l]) => <Chip key={k} label={l} active={stage === k} onPress={() => setStage(k)} />)}</View>
      <ErrorText text={d.err} />
      {!d.data ? <Shimmer width="100%" height={200} radius={12} /> : shown.length === 0 ? <Empty title="No ventures yet" body="Startups set their stage when they register. Register yours from My companies." /> : (
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: sp.md }}>
          {shown.map((x) => {
            const camp = d.data!.camps.find((k) => k.company_id === x.id);
            return (
              <Card key={x.id} style={{ flexBasis: 300, flexGrow: 1, gap: sp.sm }}>
                <View style={{ flexDirection: 'row', gap: 8, alignItems: 'center' }}>
                  <Text style={{ color: c.ink, fontWeight: '800', fontSize: 16, flex: 1 }} onPress={() => router.push(`/company/${x.id}`)}>{x.name}</Text>
                  <Badge label={x.stage} tone="blue" />
                </View>
                <Text style={{ color: c.muted }} numberOfLines={2}>{x.tagline}</Text>
                <Text style={{ color: c.faint, fontSize: 12.5 }}>{x.industry}{x.team_size ? ` · team of ${x.team_size}` : ''}</Text>
                {camp ? (
                  <View style={{ gap: 6 }}>
                    <Progress value={camp.raised / camp.target_rupees} label={`${Math.round((camp.raised / camp.target_rupees) * 100)}% of ₹${camp.target_rupees.toLocaleString('en-IN')}`} right={`${camp.investors} interested`} />
                    <Text onPress={() => router.push(`/campaign/${camp.id}`)} style={{ color: c.amethystBright, fontWeight: '700' }}>View round →</Text>
                  </View>
                ) : <Text style={{ color: c.faint, fontSize: 12 }}>Not raising right now.</Text>}
              </Card>
            );
          })}
        </View>
      )}
    </Screen>
  );
}
