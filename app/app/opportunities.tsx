import { router } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';
import { Header } from '../src/components/Header';
import { Badge, Card, Chip, Empty, ErrorText, ListRow, PageTitle, Screen, Shimmer } from '../src/components/ui';
import { loadCampaigns } from '../src/lib/campaigns';
import { supabase } from '../src/lib/supabase';
import { rows, useLoad } from '../src/lib/useLoad';
import { sp } from '../src/theme';

type O = { id: string; kind: 'Role' | 'Event' | 'Funding' | 'Partnership'; title: string; sub: string; closes: string | null; href: string };
/** One board for roles, events, funding rounds and open partnership requests, soonest closing first. */
export default function Opportunities() {
  const [k, setK] = useState<O['kind'] | 'all'>('all');
  const d = useLoad(async () => {
    const [jobs, evs, camps, parts] = await Promise.all([
      supabase.from('jobs').select('id,title,closes_on,work_mode,company:companies(name)').eq('is_open', true).limit(50),
      supabase.from('events').select('id,title,starts_at,venue').gte('starts_at', new Date().toISOString()).limit(50),
      loadCampaigns({ status: 'open' }),
      supabase.from('partnerships').select('id,title,from:companies!partnerships_from_company_fkey(id,name)').is('to_company', null).eq('status', 'open').limit(50),
    ]);
    const out: O[] = [
      ...(rows(jobs) as unknown as { id: string; title: string; closes_on: string | null; work_mode: string; company: { name: string } | null }[]).map((x) => ({ id: x.id, kind: 'Role' as const, title: x.title, sub: `${x.company?.name} · ${x.work_mode}`, closes: x.closes_on, href: `/job/${x.id}` })),
      ...(rows(evs) as { id: string; title: string; starts_at: string; venue: string }[]).map((x) => ({ id: x.id, kind: 'Event' as const, title: x.title, sub: x.venue || 'Event', closes: x.starts_at, href: `/event/${x.id}` })),
      ...camps.map((x) => ({ id: x.id, kind: 'Funding' as const, title: x.title, sub: x.company?.name ?? '', closes: x.closes_on, href: `/campaign/${x.id}` })),
      ...(rows(parts) as unknown as { id: string; title: string; from: { id: string; name: string } | null }[]).map((x) => ({ id: x.id, kind: 'Partnership' as const, title: x.title, sub: x.from?.name ?? '', closes: null, href: `/company/${x.from?.id}` })),
    ];
    return out.sort((a, b) => (a.closes ?? '9999').localeCompare(b.closes ?? '9999'));
  }, []);
  const shown = (d.data ?? []).filter((x) => k === 'all' || x.kind === k);
  const days = (iso: string | null) => (iso ? Math.max(0, Math.ceil((new Date(iso).getTime() - Date.now()) / 864e5)) : null);
  return (
    <Screen header={<Header variant="inner" />} withNav={false}>
      <PageTitle title="Opportunities" subtitle="Roles, events, funding and partnerships in one place." />
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: sp.sm }}>{(['all', 'Role', 'Event', 'Funding', 'Partnership'] as const).map((x) => <Chip key={x} label={x === 'all' ? 'All' : x + 's'} active={k === x} onPress={() => setK(x)} />)}</View>
      <ErrorText text={d.err} />
      {!d.data ? <Shimmer width="100%" height={200} radius={12} /> : shown.length === 0 ? <Empty title="Nothing open right now" body="New roles, events and rounds appear here." /> : (
        <Card style={{ gap: 0, paddingVertical: sp.md }}>
          {shown.map((x, i) => { const n = days(x.closes); return <ListRow key={x.kind + x.id} first={i === 0} title={x.title} subtitle={`${x.sub}${n !== null ? ` · ${n} day${n === 1 ? '' : 's'} left` : ''}`} onPress={() => router.push(x.href as never)} right={<Badge label={x.kind} tone="blue" />} />; })}
        </Card>
      )}
    </Screen>
  );
}
