import { router } from 'expo-router';
import { useState } from 'react';
import { Text, View } from 'react-native';
import { Header } from '../src/components/Header';
import { Avatar } from '../src/components/kit';
import { Button, Card, Empty, ErrorText, Field, Notice, PageTitle, Screen, Shimmer } from '../src/components/ui';
import { useAuth } from '../src/lib/auth';
import { inrShort } from '../src/lib/format';
import { supabase } from '../src/lib/supabase';
import { rows, useLoad } from '../src/lib/useLoad';
import { c, sp } from '../src/theme';

type P = { user_id: string; thesis: string; sectors: string; stages: string; regions: string; ticket_min: number; ticket_max: number; profiles: { full_name: string; avatar_path: string | null } | null };
/** Founders: investors who chose to be visible. Message them from their page. */
export default function Investors() {
  const { uid } = useAuth();
  const [q, setQ] = useState('');
  const d = useLoad(async () => (rows(await supabase.from('investor_profiles').select('user_id,thesis,sectors,stages,regions,ticket_min,ticket_max,profiles(full_name,avatar_path)').eq('visible', true).neq('user_id', uid).order('updated_at', { ascending: false }).limit(100)) as unknown as P[]), [uid]);
  const low = q.trim().toLowerCase();
  const list = (d.data ?? []).filter((x) => !low || `${x.profiles?.full_name} ${x.sectors} ${x.stages} ${x.regions} ${x.thesis}`.toLowerCase().includes(low));
  return (
    <Screen header={<Header variant="inner" />} withNav={false}>
      <PageTitle title="Find investors" subtitle="People who chose to be listed" />
      <Notice text="Introduce yourself with a short message. Investing on DEDRO is a simulation; nothing here moves real money." />
      <Field label="Search" value={q} onChangeText={setQ} placeholder="Sector, stage or region" />
      <ErrorText text={d.err} />
      {!d.data ? <Shimmer width="100%" height={120} radius={12} /> : list.length === 0 ? <Empty title="No investors listed yet" body="Investors appear here once they switch on 'Visible to founders' in their investor profile." /> : list.map((x) => (
        <Card key={x.user_id} style={{ gap: sp.sm }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: sp.md }}>
            <Avatar name={x.profiles?.full_name ?? '?'} path={x.profiles?.avatar_path} size={44} />
            <View style={{ flex: 1 }}><Text style={{ color: c.ink, fontWeight: '800' }}>{x.profiles?.full_name || 'Investor'}</Text>
              <Text style={{ color: c.faint, fontSize: 12.5 }}>{[x.sectors, x.stages, x.regions].filter(Boolean).join(' · ') || 'No focus listed'}</Text></View>
          </View>
          {x.thesis ? <Text style={{ color: c.muted, lineHeight: 20 }} numberOfLines={4}>{x.thesis}</Text> : null}
          {Number(x.ticket_max) > 0 ? <Text style={{ color: c.ink, fontSize: 13 }}>Ticket {inrShort(Number(x.ticket_min))} to {inrShort(Number(x.ticket_max))}</Text> : null}
          <Button title="View and message" size="sm" kind="secondary" onPress={() => router.push(`/person/${x.user_id}`)} />
        </Card>))}
    </Screen>
  );
}
