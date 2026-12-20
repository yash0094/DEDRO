import { router } from 'expo-router';
import { View, Text } from 'react-native';
import { Progress } from './kit';
import { Badge, Button, Empty, ErrorText, ListRow, Panel, Shimmer, StatTile } from './ui';
import { useAuth } from '../lib/auth';
import { inrShort } from '../lib/format';
import { supabase } from '../lib/supabase';
import { rows, useLoad } from '../lib/useLoad';
import { c, sp } from '../theme';

type Co = { id: string; name: string; tagline: string; status: string; verified: boolean; stage: string };
type Camp = { id: string; title: string; target_rupees: number; status: string; company_id: string };
type FD = { cos: Co[]; openRoles: number; newApplicants: number; raised: number; unanswered: number; proposals: number; camps: (Camp & { raised: number })[] };

/** Founder view of Home: your companies, hiring, fundraising and the things waiting for a reply. Reads only what row-level security already shows the owner. */
export function FounderDash() {
  const { uid } = useAuth();
  const q = useLoad<FD>(async () => {
    const cos = rows(await supabase.from('companies').select('id,name,tagline,status,verified,stage').eq('owner_id', uid).order('created_at', { ascending: false })) as Co[];
    const ids = cos.map((x) => x.id);
    if (!ids.length) return { cos, openRoles: 0, newApplicants: 0, raised: 0, unanswered: 0, proposals: 0, camps: [] };
    const [jobs, camps, lst, par] = await Promise.all([
      supabase.from('jobs').select('id,is_open').in('company_id', ids),
      supabase.from('campaigns').select('id,title,target_rupees,status,company_id').in('company_id', ids).order('created_at', { ascending: false }),
      supabase.from('listings').select('id').in('company_id', ids),
      supabase.from('partnerships').select('id', { count: 'exact', head: true }).in('to_company', ids).eq('status', 'open'),
    ]);
    const jobRows = rows(jobs) as { id: string; is_open: boolean }[];
    const campRows = (rows(camps) as Camp[]).map((x) => ({ ...x, target_rupees: Number(x.target_rupees) }));
    const lids = (rows(lst) as { id: string }[]).map((x) => x.id);
    const [apps, ints, enq] = await Promise.all([
      jobRows.length ? supabase.from('applications').select('id', { count: 'exact', head: true }).in('job_id', jobRows.map((x) => x.id)).eq('status', 'applied') : Promise.resolve({ count: 0, data: null, error: null }),
      campRows.length ? supabase.from('campaign_interests').select('campaign_id,amount_rupees').in('campaign_id', campRows.map((x) => x.id)) : Promise.resolve({ data: [], error: null }),
      lids.length ? supabase.from('enquiries').select('id', { count: 'exact', head: true }).in('listing_id', lids).eq('reply', '') : Promise.resolve({ count: 0, data: null, error: null }),
    ]);
    const interest = ((ints as { data: { campaign_id: string; amount_rupees: number }[] | null }).data ?? []);
    const by = new Map<string, number>();
    for (const i of interest) by.set(i.campaign_id, (by.get(i.campaign_id) ?? 0) + Number(i.amount_rupees));
    return {
      cos, openRoles: jobRows.filter((x) => x.is_open).length, newApplicants: (apps as { count: number | null }).count ?? 0,
      raised: [...by.values()].reduce((a, b) => a + b, 0), unanswered: (enq as { count: number | null }).count ?? 0,
      proposals: par.count ?? 0, camps: campRows.map((x) => ({ ...x, raised: by.get(x.id) ?? 0 })),
    };
  }, [uid]);

  const d = q.data;
  const first = d?.cos.find((x) => x.status === 'approved') ?? d?.cos[0];
  const manage = (id?: string) => (id ? router.push(`/company/manage/${id}`) : router.push('/company/new'));
  const attention = d ? [
    d.newApplicants ? { t: `${d.newApplicants} new applicant${d.newApplicants === 1 ? '' : 's'}`, go: () => router.push('/employer') } : null,
    d.unanswered ? { t: `${d.unanswered} enquir${d.unanswered === 1 ? 'y' : 'ies'} waiting for a reply`, go: () => manage(first?.id) } : null,
    d.proposals ? { t: `${d.proposals} partnership proposal${d.proposals === 1 ? '' : 's'}`, go: () => router.push('/partnerships') } : null,
  ].filter(Boolean) as { t: string; go: () => void }[] : [];

  return (
    <>
      <ErrorText text={q.err} />
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: sp.md }}>
        <StatTile label="Companies" loading={!d} count={d?.cos.length} format={(n) => String(Math.round(n))} value="" sub={d ? `${d.cos.filter((x) => x.status === 'approved').length} approved` : ''} onPress={() => router.push('/companies')} />
        <StatTile label="Open roles" loading={!d} count={d?.openRoles} format={(n) => String(Math.round(n))} value="" sub={d?.newApplicants ? `${d.newApplicants} new applicants` : 'hiring'} onPress={() => router.push('/employer')} />
        <StatTile label="Interest raised" loading={!d} count={d?.raised} format={inrShort} value="" sub="registered, no money moves" onPress={() => router.push('/capital')} />
        <StatTile label="Needs reply" loading={!d} count={d ? d.unanswered + d.proposals : undefined} format={(n) => String(Math.round(n))} value="" sub="enquiries and proposals" onPress={() => router.push('/partnerships')} />
      </View>

      {d && d.cos.length === 0 ? (
        <Empty title="No company yet" body="Register your company to hire, raise interest from investors and list products. An admin approves it first." action={<Button title="Register a company" size="sm" onPress={() => router.push('/company/new')} />} />
      ) : null}

      <Panel id="f.actions" title="Quick actions" caption={first ? first.name : undefined}>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: sp.sm }}>
          <Button title="Post a role" size="sm" kind="secondary" disabled={!first} onPress={() => manage(first?.id)} />
          <Button title="Start fundraising" size="sm" kind="secondary" disabled={!first} onPress={() => manage(first?.id)} />
          <Button title="Post as company" size="sm" kind="secondary" disabled={!first} onPress={() => manage(first?.id)} />
          <Button title="Finance" size="sm" kind="secondary" disabled={!first} onPress={() => router.push(`/books?company=${first?.id}`)} />
          <Button title="Customers" size="sm" kind="secondary" disabled={!first} onPress={() => router.push(`/crm?company=${first?.id}`)} />
          <Button title="Projects" size="sm" kind="secondary" disabled={!first} onPress={() => router.push(`/work?company=${first?.id}`)} />
          <Button title="Host an event" size="sm" kind="secondary" onPress={() => router.push('/event/new')} />
          <Button title="Poster studio" size="sm" kind="secondary" onPress={() => router.push('/studio')} />
        </View>
      </Panel>

      <Panel id="f.attention" title="Needs your attention">
        {!d ? <Shimmer width={200} /> : attention.length === 0 ? <Text style={{ color: c.faint }}>You are all caught up.</Text> : attention.map((a, i) => (
          <ListRow key={a.t} first={i === 0} title={a.t} onPress={a.go} />))}
      </Panel>

      <Panel id="f.companies" title="My companies" action="All" onAction={() => router.push('/companies')}>
        {!d ? <Shimmer width="100%" height={50} radius={10} /> : d.cos.length === 0 ? <Text style={{ color: c.faint }}>None yet.</Text> : d.cos.slice(0, 4).map((x, i) => (
          <ListRow key={x.id} first={i === 0} lead={x.name} title={x.name} subtitle={x.tagline || x.stage}
            right={<Badge label={x.status === 'approved' ? (x.verified ? 'Verified' : 'Approved') : x.status === 'pending' ? 'Pending' : 'Rejected'} tone={x.status === 'approved' ? 'blue' : x.status === 'pending' ? 'caution' : 'loss'} />}
            onPress={() => manage(x.id)} />))}
      </Panel>

      <Panel id="f.fund" title="Fundraising" caption="Investors register interest. DEDRO moves no money." action="Capital" onAction={() => router.push('/capital')}>
        {!d ? <Shimmer width="100%" height={50} radius={10} /> : d.camps.length === 0 ? <Text style={{ color: c.faint }}>No rounds yet. Start one from your company page.</Text> : d.camps.slice(0, 3).map((x) => (
          <View key={x.id} style={{ gap: 6, paddingVertical: 6 }}>
            <Text style={{ color: c.ink, fontWeight: '700' }}>{x.title} <Text style={{ color: c.faint, fontWeight: '500' }}>· {x.status}</Text></Text>
            <Progress value={x.target_rupees ? x.raised / x.target_rupees : 0} label={`${inrShort(x.raised)} of ${inrShort(x.target_rupees)} interest`} />
          </View>))}
      </Panel>

      <Panel id="f.tools" title="Founder tools">
        <ListRow first title="Hiring pipeline" subtitle="Move candidates through stages" onPress={() => router.push('/employer')} />
        <ListRow title="Marketplace" subtitle="List products and services, answer enquiries" onPress={() => router.push('/marketplace')} />
        <ListRow title="Partnerships" subtitle="Post a request, accept or decline" onPress={() => router.push('/partnerships')} />
        <ListRow title="Ventures" subtitle="See other startups by stage" onPress={() => router.push('/ventures')} />
        <ListRow title="Academy" subtitle="Pitching to investors and more" onPress={() => router.push('/academy')} />
      </Panel>
    </>
  );
}
