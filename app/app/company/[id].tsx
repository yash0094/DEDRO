import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Linking, Text, View } from 'react-native';
import { Header } from '../../src/components/Header';
import { Avatar, Progress } from '../../src/components/kit';
import { PostCard, POST_SELECT, type FeedPost } from '../../src/components/PostCard';
import { Badge, Button, Card, Empty, ErrorText, ListRow, Notice, Screen, SectionHeader, Segmented, Shimmer, StatTile } from '../../src/components/ui';
import { ReportLink } from '../../src/components/ReportLink';
import { useAuth } from '../../src/lib/auth';
import { loadCampaigns, type Campaign } from '../../src/lib/campaigns';
import { useSeen } from '../../src/lib/recent';
import { errorText, supabase } from '../../src/lib/supabase';
import { rows, useLoad } from '../../src/lib/useLoad';
import { c, sp } from '../../src/theme';

/** Company profile: about, roles, products, fundraising, posts. Follow or open the owner tools. */
export default function Company() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { uid, profile } = useAuth();
  const [tab, setTab] = useState<'about' | 'posts' | 'jobs' | 'products' | 'capital'>('about');
  const [err, setErr] = useState<string | null>(null);
  const d = useLoad(async () => {
    const co = await supabase.from('companies').select('*').eq('id', id).maybeSingle();
    if (co.error) throw co.error;
    if (!co.data) return { co: null, jobs: [], listings: [], camps: [] as Campaign[], posts: [], followers: 0, following: false, channel: null as string | null };
    const [jobs, lis, camps, posts, fol, me, ch] = await Promise.all([
      supabase.from('jobs').select('id,title,work_mode,location,is_open').eq('company_id', id).order('created_at', { ascending: false }),
      supabase.from('listings').select('id,title,price,category,status').eq('company_id', id),
      loadCampaigns({ company: String(id) }),
      supabase.from('posts').select(POST_SELECT).eq('company_id', id).order('created_at', { ascending: false }).limit(20),
      supabase.from('follows').select('user_id', { count: 'exact', head: true }).eq('company_id', id),
      supabase.from('follows').select('user_id').eq('company_id', id).eq('user_id', uid),
      supabase.from('communities').select('id').eq('company_id', id).maybeSingle(),   // the company's channel (update 0017); before it, none
    ]);
    return {
      co: co.data, jobs: rows(jobs) as { id: string; title: string; work_mode: string; location: string; is_open: boolean }[],
      listings: rows(lis) as { id: string; title: string; price: string; category: string; status: string }[],
      camps,
      posts: rows(posts) as unknown as FeedPost[], followers: fol.count ?? 0, following: rows(me).length > 0,
      channel: (ch.data as { id: string } | null)?.id ?? null,
    };
  }, [id, uid]);
  useSeen(uid, 'company', id, d.data?.co?.name);
  if (!d.data) return <Screen header={<Header variant="inner" />} withNav={false}><ErrorText text={d.err} /><Shimmer width="100%" height={240} radius={12} /></Screen>;
  const { co } = d.data;
  if (!co) return <Screen header={<Header variant="inner" />} withNav={false}><Empty title="Company not found" body="It may be waiting for approval or removed." /></Screen>;
  const owner = co.owner_id === uid, admin = profile?.role === 'admin';
  async function follow() {
    const res = d.data!.following ? await supabase.from('follows').delete().eq('company_id', id).eq('user_id', uid) : await supabase.from('follows').insert({ company_id: id });
    if (res.error) setErr(errorText(res.error)); else d.reload();
  }
  async function review(status: 'approved' | 'rejected', verified = co.verified) {
    const { data, error } = await supabase.rpc('admin_review_company', { p_company: id, p_decision: status, p_note: status === 'rejected' ? 'Please check the name, website and description, then send it again.' : '', p_verified: verified });
    if (error && /schema cache|PGRST202/i.test(`${error.code} ${error.message}`)) { const r = await supabase.from('companies').update({ status, verified }).eq('id', id); if (r.error) return setErr(errorText(r.error)); }      // before database update 0015
    else if (error || data !== 'ok') return setErr(errorText(error ?? String(data)));
    setErr(null); d.reload();
  }
  return (
    <Screen header={<Header variant="inner" />} withNav={false}>
      <Card style={{ gap: sp.lg, padding: sp.xl }}>
        <View style={{ flexDirection: 'row', gap: sp.md, alignItems: 'center' }}>
          <Avatar name={co.name} path={co.logo_path} size={64} />
          <View style={{ flex: 1, gap: 4 }}>
            <View style={{ flexDirection: 'row', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
              <Text style={{ color: c.ink, fontSize: 24, lineHeight: 30, fontWeight: '700' }}>{co.name}</Text>
              {co.verified ? <Badge label="Verified" tone="blue" /> : null}
              {co.status !== 'approved' ? <Badge label={co.status === 'pending' ? 'Waiting for approval' : 'Not approved'} tone="caution" /> : null}
            </View>
            <Text style={{ color: c.muted }}>{co.tagline}</Text>
            <Text style={{ color: c.faint, fontSize: 12.5 }}>{[co.industry, co.city, co.stage !== 'operating' ? co.stage : ''].filter(Boolean).join(' · ')}</Text>
          </View>
        </View>
        <View style={{ flexDirection: 'row', gap: sp.sm }}>
          <StatTile label="Followers" value={String(d.data.followers)} style={{ minWidth: 0 }} />
          <StatTile label="Open roles" value={String(d.data.jobs.filter((j) => j.is_open).length)} style={{ minWidth: 0 }} />
          <StatTile label="Team" value={co.team_size ? String(co.team_size) : '—'} style={{ minWidth: 0 }} />
        </View>
        <View style={{ flexDirection: 'row', gap: sp.sm, flexWrap: 'wrap' }}>
          {!owner ? <Button title={d.data.following ? 'Following' : 'Follow'} kind={d.data.following ? 'secondary' : 'primary'} size="sm" onPress={follow} style={{ flex: 1 }} /> : null}
          {owner ? <Button title="Manage company" size="sm" onPress={() => router.push(`/company/manage/${co.id}`)} style={{ flex: 1 }} /> : null}
          {co.website ? <Button title="Website" kind="secondary" size="sm" onPress={() => Linking.openURL(co.website).catch(() => {})} style={{ flex: 1 }} /> : null}
          {d.data.channel ? <Button title="Channel" kind="secondary" size="sm" onPress={() => router.push(`/community/${d.data!.channel}`)} style={{ flex: 1 }} />
            : owner && co.status === 'approved' ? <Button title="Open a channel" kind="secondary" size="sm" style={{ flex: 1 }} onPress={async () => {
              const { data, error } = await supabase.rpc('create_company_channel', { p_company: co.id });
              if (error) setErr(String((error as { message?: string }).message) === 'company_not_approved' ? 'Your company must be approved before it can have a channel.' : errorText(error)); else router.push(`/community/${data}`);
            }} /> : null}
        </View>
        {admin && co.status !== 'approved' ? (
          <View style={{ flexDirection: 'row', gap: sp.sm }}>
            <Button title="Approve" size="sm" onPress={() => review('approved')} style={{ flex: 1 }} />
            <Button title="Approve and verify" size="sm" kind="secondary" onPress={() => review('approved', true)} style={{ flex: 1 }} />
            <Button title="Reject" size="sm" kind="danger" onPress={() => review('rejected')} style={{ flex: 1 }} />
          </View>
        ) : null}
        <ErrorText text={err} />
      </Card>
      <Segmented value={tab} onChange={setTab} options={[['about', 'About'], ['posts', `Posts ${d.data.posts.length}`], ['jobs', `Roles ${d.data.jobs.length}`], ['products', 'Products'], ['capital', 'Capital']]} />
      {tab === 'about' ? <Card style={{ gap: sp.md, padding: sp.xl }}><SectionHeader title="About" /><Text style={{ color: c.muted, lineHeight: 24 }}>{co.description || 'No description yet.'}</Text><Notice text="Company details are written by the company. DEDRO checks that companies exist, not their financial performance." /></Card> : null}
      {tab === 'posts' ? (d.data.posts.length ? d.data.posts.map((p) => <PostCard key={p.id} post={p} bookmarked={false} onChanged={d.reload} onHide={d.reload} />) : <Empty title="No posts yet" body="Company updates appear here." />) : null}
      {tab === 'jobs' ? (d.data.jobs.length ? <Card style={{ gap: 0, paddingVertical: sp.md }}>{d.data.jobs.map((j, i) => <ListRow key={j.id} first={i === 0} title={j.title} subtitle={`${j.work_mode}${j.location ? ' · ' + j.location : ''}`} right={<Badge label={j.is_open ? 'Open' : 'Closed'} tone={j.is_open ? 'gain' : 'neutral'} />} onPress={() => router.push(`/job/${j.id}`)} />)}</Card> : <Empty title="No roles" body="This company has no open roles." />) : null}
      {tab === 'products' ? (d.data.listings.length ? <Card style={{ gap: 0, paddingVertical: sp.sm }}>{d.data.listings.map((x, i) => <ListRow key={x.id} first={i === 0} title={x.title} subtitle={x.category} value={x.price || undefined} onPress={() => router.push(`/listing/${x.id}`)} />)}</Card> : <Empty title="No listings" body="Products and services appear here." />) : null}
      {tab === 'capital' ? (d.data.camps.length ? d.data.camps.map((x) => (
        <Card key={x.id} style={{ gap: sp.sm }}>
          <SectionHeader title={x.title} caption={`Closes ${new Date(x.closes_on).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })}`} action="Open" onAction={() => router.push(`/campaign/${x.id}`)} />
          <Progress value={x.raised / x.target_rupees} label={`₹${x.raised.toLocaleString('en-IN')} pledged (demo)`} right={`of ₹${Number(x.target_rupees).toLocaleString('en-IN')}`} />
        </Card>
      )) : <Empty title="Not raising" body="This company has no open fundraising." />) : null}
      {owner ? null : <ReportLink type="company" id={String(id)} what="this company" label="Report this company" />}
    </Screen>
  );
}
