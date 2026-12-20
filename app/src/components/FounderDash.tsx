import { router } from 'expo-router';
import { Pressable, View, Text } from 'react-native';
import { Progress } from './kit';
import { Badge, Button, ErrorText, ListRow, Panel, Shimmer } from './ui';
import { Glyph } from './icons';
import { useAuth } from '../lib/auth';
import { inrShort } from '../lib/format';
import { supabase } from '../lib/supabase';
import { rows, useLoad } from '../lib/useLoad';
import { c, r, sp } from '../theme';

type Co = { id: string; name: string; tagline: string; status: string; verified: boolean; stage: string };
type Camp = { id: string; title: string; target_rupees: number; status: string; company_id: string };
type FD = { cos: Co[]; openRoles: number; newApplicants: number; raised: number; unanswered: number; proposals: number; camps: (Camp & { raised: number })[] };

/** Loads the founder Home numbers once; Home passes the result to FounderHero and FounderDash. Reads only what row-level security already shows the owner. */
export function useFounderData(on: boolean) {
  const { uid } = useAuth();
  return useLoad<FD | null>(async () => {
    if (!on || !uid) return null;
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
      campRows.length ? supabase.from('campaign_interests').select('campaign_id,amount_rupees').neq('settled', 'refunded').in('campaign_id', campRows.map((x) => x.id)) : Promise.resolve({ data: [], error: null }),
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
  }, [uid, on]);
}
type Q = ReturnType<typeof useFounderData>;

/** Founder Home top card: interest registered, three counts and four round actions. */
export function FounderHero({ q }: { q: Q }) {
  const d = q.data;
  const first = d?.cos.find((x) => x.status === 'approved') ?? d?.cos[0];
  const co = first ? `?company=${first.id}` : '';
  const stats: [string, string, string][] = [
    ['Companies', d ? String(d.cos.length) : '…', '/companies'],
    ['Open roles', d ? String(d.openRoles) : '…', '/employer'],
    ['Needs reply', d ? String(d.unanswered + d.proposals) : '…', '/partnerships'],
  ];
  const acts: [string, string, string][] = [['Update', 'mail', '/updates' + co], ['Finance', 'coins', '/books' + co], ['Hire', 'brief', '/employer'], ['Docs', 'folder', '/documents' + co]];
  return (
    <View style={{ backgroundColor: c.surface, borderRadius: r.md, padding: sp.lg, gap: sp.md }}>
      <ErrorText text={q.err} />
      <Pressable onPress={() => router.push('/capital')} accessibilityRole="button" accessibilityLabel="Interest registered, open capital" style={{ gap: 2 }}>
        <Text style={{ color: c.faint, fontSize: 12, fontWeight: '700', letterSpacing: 1.2 }} numberOfLines={1}>{first ? first.name.toUpperCase() : 'FOUNDER'} · INTEREST REGISTERED</Text>
        {!d ? <Shimmer width={160} height={30} /> : <Text style={{ color: c.ink, fontSize: 30, fontWeight: '800', letterSpacing: -0.6, fontVariant: ['tabular-nums'] }}>{inrShort(d.raised)}</Text>}
        <Text style={{ color: c.faint, fontSize: 12.5 }}>{d ? `${d.camps.length} round${d.camps.length === 1 ? '' : 's'} · investors pledge demo money, held until you close the round` : ' '}</Text>
      </Pressable>
      {d && d.cos.length === 0 ? (
        <Button title="Register your company" onPress={() => router.push('/company/new')} />
      ) : (<>
        <View style={{ flexDirection: 'row', gap: sp.sm }}>
          {stats.map(([l, v, h]) => (
            <Pressable key={l} onPress={() => router.push(h as never)} accessibilityRole="button" accessibilityLabel={`${l}: ${v}`}
              style={({ pressed }) => ({ flex: 1, borderRadius: r.sm + 2, backgroundColor: pressed ? c.elevated : c.input, paddingVertical: 10, paddingHorizontal: 12, gap: 2 })}>
              <Text style={{ color: c.faint, fontSize: 11 }} numberOfLines={1}>{l}</Text>
              <Text style={{ color: c.ink, fontSize: 15, fontWeight: '800', fontVariant: ['tabular-nums'] }}>{v}</Text>
            </Pressable>
          ))}
        </View>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
          {acts.map(([l, ic, h]) => (
            <Pressable key={l} onPress={() => router.push(h as never)} accessibilityRole="button" accessibilityLabel={l} style={{ alignItems: 'center', gap: 6, width: 68 }}>
              {({ pressed }) => (<>
                <View style={{ width: 46, height: 46, borderRadius: 23, backgroundColor: pressed ? c.elevated : c.active, alignItems: 'center', justifyContent: 'center' }}><Glyph name={ic} size={20} color={c.amethystBright} /></View>
                <Text style={{ color: c.muted, fontSize: 11.5, fontWeight: '600' }}>{l}</Text>
              </>)}
            </Pressable>
          ))}
        </View>
      </>)}
    </View>
  );
}

/** Founder Home lower part: what needs you, your companies, fundraising and tools. */
export function FounderDash({ q }: { q: Q }) {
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
      <Panel id="f.attention" title="Needs your attention">
        {!d ? <Shimmer width={200} /> : attention.length === 0 ? <Text style={{ color: c.faint }}>You are all caught up.</Text> : attention.map((a, i) => (
          <ListRow key={a.t} first={i === 0} icon="bell" title={a.t} onPress={a.go} />))}
      </Panel>

      <Panel id="f.companies" title="My companies" action="All" onAction={() => router.push('/companies')}>
        {!d ? <Shimmer width="100%" height={50} radius={10} /> : d.cos.length === 0 ? <Text style={{ color: c.faint }}>None yet.</Text> : d.cos.slice(0, 4).map((x, i) => (
          <ListRow key={x.id} first={i === 0} lead={x.name} title={x.name} subtitle={x.tagline || x.stage}
            right={<Badge label={x.status === 'approved' ? (x.verified ? 'Verified' : 'Approved') : x.status === 'pending' ? 'Pending' : 'Rejected'} tone={x.status === 'approved' ? 'blue' : x.status === 'pending' ? 'caution' : 'loss'} />}
            onPress={() => manage(x.id)} />))}
      </Panel>

      <Panel id="f.fund" title="Fundraising" caption="Investors pledge demo money, held until you close the round." action="Capital" onAction={() => router.push('/capital')}>
        {!d ? <Shimmer width="100%" height={50} radius={10} /> : d.camps.length === 0 ? <Text style={{ color: c.faint }}>No rounds yet. Start one from your company page.</Text> : d.camps.slice(0, 3).map((x) => (
          <View key={x.id} style={{ gap: 6, paddingVertical: 6 }}>
            <Text style={{ color: c.ink, fontWeight: '700' }}>{x.title} <Text style={{ color: c.faint, fontWeight: '500' }}>· {x.status}</Text></Text>
            <Progress value={x.target_rupees ? x.raised / x.target_rupees : 0} label={`${inrShort(x.raised)} of ${inrShort(x.target_rupees)} interest`} />
          </View>))}
      </Panel>

      <Panel id="f.tools" title="Founder tools">
        <ListRow first icon="building" title="Manage company" subtitle="Post a role, start fundraising, post as company" onPress={() => manage(first?.id)} />
        <ListRow icon="brief" title="Hiring pipeline" subtitle="Move candidates through stages" onPress={() => router.push('/employer')} />
        <ListRow icon="cart" title="Marketplace" subtitle="List products and services, answer enquiries" onPress={() => router.push('/marketplace')} />
        <ListRow icon="handshake" title="Partnerships" subtitle="Post a request, accept or decline" onPress={() => router.push('/partnerships')} />
        <ListRow icon="cal" title="Host an event" subtitle="Create an event people can book" onPress={() => router.push('/event/new')} />
        <ListRow icon="spark" title="Poster studio" subtitle="Posters and brand tools" onPress={() => router.push('/studio')} />
        <ListRow icon="cap" title="Academy" subtitle="Pitching to investors and more" onPress={() => router.push('/academy')} />
      </Panel>
    </>
  );
}
