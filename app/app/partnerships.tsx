import { router } from 'expo-router';
import { Header } from '../src/components/Header';
import { ago } from '../src/components/kit';
import { Badge, Button, Card, Empty, ErrorText, ListRow, PageTitle, Screen, Shimmer } from '../src/components/ui';
import { supabase } from '../src/lib/supabase';
import { rows, useLoad } from '../src/lib/useLoad';
import { sp } from '../src/theme';

/** Open partnership requests from companies. Reply and manage yours from My companies. */
export default function Partnerships() {
  const d = useLoad(async () => rows(await supabase.from('partnerships').select('id,title,body,status,created_at,to_company,from:companies!partnerships_from_company_fkey(id,name)').order('created_at', { ascending: false }).limit(100)) as unknown as
    { id: string; title: string; body: string; status: string; created_at: string; to_company: string | null; from: { id: string; name: string } | null }[], []);
  return (
    <Screen header={<Header variant="inner" />} withNav={false}>
      <PageTitle title="Partnerships" subtitle="Requests between companies on DEDRO."><Button title="Post a request" size="sm" kind="secondary" onPress={() => router.push('/companies')} /></PageTitle>
      <ErrorText text={d.err} />
      {!d.data ? <Shimmer width="100%" height={160} radius={12} /> : d.data.length === 0 ? <Empty title="No requests yet" body="Companies post partnership requests from their owner tools." /> : (
        <Card style={{ gap: 0, paddingVertical: sp.sm }}>
          {d.data.map((x, i) => <ListRow key={x.id} first={i === 0} lead={x.from?.name ?? 'Co'} title={x.title} subtitle={`${x.from?.name ?? ''} · ${x.to_company ? 'direct request' : 'open to anyone'} · ${ago(x.created_at)}${x.body ? '\n' + x.body.slice(0, 120) : ''}`}
            onPress={() => x.from && router.push(`/company/${x.from.id}`)} right={<Badge label={x.status} tone={x.status === 'accepted' ? 'gain' : x.status === 'open' ? 'blue' : 'neutral'} />} />)}
        </Card>
      )}
    </Screen>
  );
}
