import { router } from 'expo-router';
import { Header } from '../src/components/Header';
import { Badge, Button, Card, Empty, ErrorText, ListRow, PageTitle, Screen, Shimmer } from '../src/components/ui';
import { useAuth } from '../src/lib/auth';
import { supabase } from '../src/lib/supabase';
import { rows, useLoad } from '../src/lib/useLoad';
import { sp } from '../src/theme';

/** Companies you own. Each opens its owner tools: roles, applicants, listings, fundraising, partnerships. */
export default function MyCompanies() {
  const { uid } = useAuth();
  const d = useLoad(async () => rows(await supabase.from('companies').select('id,name,status,verified,industry').eq('owner_id', uid).order('created_at')) as { id: string; name: string; status: string; verified: boolean; industry: string }[], [uid]);
  return (
    <Screen header={<Header variant="inner" />} withNav={false}>
      <PageTitle title="My companies" subtitle="Register, hire, sell and raise from here.">
        <Button title="Register a company" size="sm" onPress={() => router.push('/company/new')} />
        <Button title="Hiring pipeline" size="sm" kind="secondary" onPress={() => router.push('/employer')} />
      </PageTitle>
      <ErrorText text={d.err} />
      {!d.data ? <Shimmer width="100%" height={120} radius={12} /> : d.data.length === 0 ? <Empty title="No companies yet" body="Register your company. Once an admin approves it, you can post roles, list products and raise." /> : (
        <Card style={{ gap: 0, paddingVertical: sp.sm }}>
          {d.data.map((x, i) => <ListRow key={x.id} first={i === 0} lead={x.name} title={x.name} subtitle={x.industry} onPress={() => router.push(`/company/manage/${x.id}`)}
            right={<Badge label={x.status === 'approved' ? (x.verified ? 'Verified' : 'Approved') : x.status === 'pending' ? 'Waiting' : 'Rejected'} tone={x.status === 'approved' ? 'gain' : x.status === 'pending' ? 'caution' : 'loss'} />} />)}
        </Card>
      )}
    </Screen>
  );
}
