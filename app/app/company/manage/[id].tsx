import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Text, View } from 'react-native';
import { Header } from '../../../src/components/Header';
import { Pills, Sheet } from '../../../src/components/kit';
import { Badge, Button, Card, ErrorText, Field, ListRow, Notice, PageTitle, Screen, SectionHeader, Segmented, Shimmer } from '../../../src/components/ui';
import { useAuth } from '../../../src/lib/auth';
import { errorText, supabase } from '../../../src/lib/supabase';
import { rows, useLoad } from '../../../src/lib/useLoad';
import { c, sp } from '../../../src/theme';

type Tab = 'roles' | 'listings' | 'capital' | 'partners';
/** Owner tools for one company. Every write is checked by the database (you must own the company). */
export default function Manage() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { uid } = useAuth();
  const [tab, setTab] = useState<Tab>('roles');
  const [sheet, setSheet] = useState<Tab | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [job, setJob] = useState({ title: '', description: '', kind: 'job', work_mode: 'hybrid', location: '', pay: '' });
  const [lst, setLst] = useState({ title: '', description: '', category: 'Service', price: '' });
  const [camp, setCamp] = useState({ title: '', summary: '', target_rupees: '', min_ticket: '10000', closes_on: '' });
  const [part, setPart] = useState({ title: '', body: '', to_company: '' });
  const [replies, setReplies] = useState<Record<string, string>>({});
  const d = useLoad(async () => {
    const co = await supabase.from('companies').select('*').eq('id', id).maybeSingle();
    if (co.error) throw co.error;
    const [jobs, lis, camps, parts, others] = await Promise.all([
      supabase.from('jobs').select('id,title,is_open,work_mode,applications(count)').eq('company_id', id).order('created_at', { ascending: false }),
      supabase.from('listings').select('id,title,price,status,enquiries(id,message,reply,created_at)').eq('company_id', id).order('created_at', { ascending: false }),
      supabase.from('campaigns').select('id,title,target_rupees,status,closes_on').eq('company_id', id),
      supabase.from('partnerships').select('*').or(`from_company.eq.${id},to_company.eq.${id}`).order('created_at', { ascending: false }),
      supabase.from('companies').select('id,name').eq('status', 'approved').neq('id', id).order('name').limit(100),
    ]);
    return { co: co.data, jobs: rows(jobs) as unknown as { id: string; title: string; is_open: boolean; work_mode: string; applications: { count: number }[] }[],
      listings: rows(lis) as unknown as { id: string; title: string; price: string; status: string; enquiries: { id: string; message: string; reply: string; created_at: string }[] }[],
      camps: rows(camps) as { id: string; title: string; target_rupees: number; status: string; closes_on: string }[],
      parts: rows(parts) as { id: string; from_company: string; to_company: string | null; title: string; body: string; status: string }[],
      others: rows(others) as { id: string; name: string }[] };
  }, [id]);
  const run = async (p: PromiseLike<{ error: unknown }>, close = true) => { const { error } = await p; if (error) { setErr(errorText(error)); return false; } setErr(null); if (close) setSheet(null); d.reload(); return true; };
  if (!d.data) return <Screen header={<Header variant="inner" />} withNav={false}><ErrorText text={d.err} /><Shimmer width="100%" height={200} radius={12} /></Screen>;
  const { co } = d.data;
  if (!co || co.owner_id !== uid) return <Screen header={<Header variant="inner" />} withNav={false}><Notice text="Company not found, or it is not yours." /></Screen>;
  const approved = co.status === 'approved';
  return (
    <Screen header={<Header variant="inner" />} withNav={false}>
      <PageTitle title={co.name} badge={approved ? 'Approved' : co.status === 'pending' ? 'Waiting for approval' : 'Not approved'} subtitle="Owner tools">
        <Button title="Edit details" size="sm" kind="secondary" onPress={() => router.push(`/company/new?id=${id}`)} />
        <Button title="View public page" size="sm" kind="secondary" onPress={() => router.push(`/company/${id}`)} />
        <Button title="Post as company" size="sm" kind="secondary" disabled={!approved} onPress={() => router.push('/compose')} />
      </PageTitle>
      {!approved ? <Notice tone="caution" text="Roles, listings and fundraising become visible to others once an admin approves the company." /> : null}
      <ErrorText text={err} />
      <Segmented value={tab} onChange={setTab} options={[['roles', 'Roles'], ['listings', 'Listings'], ['capital', 'Fundraising'], ['partners', 'Partnerships']]} />

      {tab === 'roles' ? (
        <Card style={{ gap: 0 }}>
          <SectionHeader title="Roles" caption="Open or close; applicants move through six stages" action="Hiring pipeline" onAction={() => router.push('/employer')} />
          <View style={{ height: sp.sm }} />
          {d.data.jobs.map((j, i) => <ListRow key={j.id} first={i === 0} title={j.title} subtitle={`${j.work_mode} · ${j.applications?.[0]?.count ?? 0} applicants`}
            right={<Button title={j.is_open ? 'Close' : 'Reopen'} size="sm" kind="secondary" onPress={() => run(supabase.from('jobs').update({ is_open: !j.is_open }).eq('id', j.id), false)} />} />)}
          <View style={{ height: sp.md }} />
          <Button title="Post a role" onPress={() => setSheet('roles')} />
        </Card>
      ) : null}

      {tab === 'listings' ? (
        <>
          {d.data.listings.map((x) => (
            <Card key={x.id} style={{ gap: sp.sm }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: sp.sm }}>
                <Text style={{ color: c.ink, fontWeight: '700', flex: 1 }}>{x.title}</Text>
                <Badge label={x.status === 'active' ? 'Active' : 'Paused'} tone={x.status === 'active' ? 'gain' : 'neutral'} />
              </View>
              <View style={{ flexDirection: 'row', gap: sp.sm }}>
                <Button title={x.status === 'active' ? 'Pause' : 'Activate'} size="sm" kind="secondary" onPress={() => run(supabase.from('listings').update({ status: x.status === 'active' ? 'paused' : 'active' }).eq('id', x.id), false)} />
                <Button title="Delete" size="sm" kind="danger" onPress={() => run(supabase.from('listings').delete().eq('id', x.id), false)} />
              </View>
              {x.enquiries.map((q) => (
                <View key={q.id} style={{ gap: 6, borderTopWidth: 0, borderTopColor: c.lineSubtle, paddingTop: sp.sm }}>
                  <Text style={{ color: c.muted }}>“{q.message}”</Text>
                  {q.reply ? <Text style={{ color: c.gain }}>You replied: {q.reply}</Text> : (
                    <>
                      <Field label="Reply" value={replies[q.id] ?? ''} onChangeText={(v) => setReplies({ ...replies, [q.id]: v })} maxLength={1000} />
                      <Button title="Send reply" size="sm" disabled={!(replies[q.id] ?? '').trim()} onPress={() => run(supabase.from('enquiries').update({ reply: replies[q.id].trim() }).eq('id', q.id), false)} />
                    </>
                  )}
                </View>
              ))}
            </Card>
          ))}
          <Button title="Create a listing" onPress={() => setSheet('listings')} />
        </>
      ) : null}

      {tab === 'capital' ? (
        <Card style={{ gap: 0 }}>
          <SectionHeader title="Fundraising" caption="Investors pledge demo money, held until you close the round." />
          <View style={{ height: sp.sm }} />
          {d.data.camps.map((x, i) => <ListRow key={x.id} first={i === 0} title={x.title} subtitle={`Target ₹${Number(x.target_rupees).toLocaleString('en-IN')} · closes ${x.closes_on}`} onPress={() => router.push(`/campaign/${x.id}`)}
            right={<Button title={x.status === 'open' ? 'Close' : 'Reopen'} size="sm" kind="secondary" onPress={() => run(supabase.from('campaigns').update({ status: x.status === 'open' ? 'closed' : 'open' }).eq('id', x.id), false)} />} />)}
          <View style={{ height: sp.md }} />
          <Button title="Start fundraising" onPress={() => setSheet('capital')} />
        </Card>
      ) : null}

      {tab === 'partners' ? (
        <Card style={{ gap: 0 }}>
          <SectionHeader title="Partnerships" caption="Requests you sent and received" />
          <View style={{ height: sp.sm }} />
          {d.data.parts.map((x, i) => {
            const received = x.to_company === id;
            return <ListRow key={x.id} first={i === 0} title={x.title} subtitle={`${received ? 'Received' : 'Sent'}${x.to_company ? '' : ' · open request'} · ${x.status}`}
              right={received && x.status === 'open' ? <View style={{ flexDirection: 'row', gap: 6 }}>
                <Button title="Accept" size="sm" onPress={() => run(supabase.from('partnerships').update({ status: 'accepted' }).eq('id', x.id), false)} />
                <Button title="Decline" size="sm" kind="secondary" onPress={() => run(supabase.from('partnerships').update({ status: 'declined' }).eq('id', x.id), false)} /></View>
                : !received && x.status === 'open' ? <Button title="Close" size="sm" kind="secondary" onPress={() => run(supabase.from('partnerships').update({ status: 'closed' }).eq('id', x.id), false)} /> : <Badge label={x.status} />} />;
          })}
          <View style={{ height: sp.md }} />
          <Button title="Send a partnership request" onPress={() => setSheet('partners')} />
        </Card>
      ) : null}

      <Sheet open={sheet === 'roles'} onClose={() => setSheet(null)} title="Post a role">
        <Field label="Title" value={job.title} onChangeText={(v) => setJob({ ...job, title: v })} maxLength={100} />
        <Field label="Description" value={job.description} onChangeText={(v) => setJob({ ...job, description: v })} multiline maxLength={3000} />
        <Pills value={job.kind} onChange={(v) => setJob({ ...job, kind: v })} options={[['job', 'Job'], ['internship', 'Internship'], ['gig', 'Paid task']]} />
        <Pills value={job.work_mode} onChange={(v) => setJob({ ...job, work_mode: v })} options={[['remote', 'Remote'], ['onsite', 'Onsite'], ['hybrid', 'Hybrid']]} />
        <Field label="Location" value={job.location} onChangeText={(v) => setJob({ ...job, location: v })} maxLength={80} />
        <Field label="Pay (optional)" value={job.pay} onChangeText={(v) => setJob({ ...job, pay: v })} maxLength={60} placeholder="e.g. ₹8 to 12 L a year" />
        <ErrorText text={err} />
        <Button title="Post role" disabled={job.title.trim().length < 2 || job.description.trim().length < 10} onPress={async () => { if (await run(supabase.from('jobs').insert({ ...job, company_id: id }))) setJob({ ...job, title: '', description: '' }); }} />
      </Sheet>
      <Sheet open={sheet === 'listings'} onClose={() => setSheet(null)} title="Create a listing">
        <Field label="Title" value={lst.title} onChangeText={(v) => setLst({ ...lst, title: v })} maxLength={100} />
        <Field label="Description" value={lst.description} onChangeText={(v) => setLst({ ...lst, description: v })} multiline maxLength={2000} />
        <Pills value={lst.category} onChange={(v) => setLst({ ...lst, category: v })} options={[['Service', 'Service'], ['Product', 'Product']]} />
        <Field label="Price (optional)" value={lst.price} onChangeText={(v) => setLst({ ...lst, price: v })} maxLength={40} placeholder="e.g. ₹6,000 a month" />
        <ErrorText text={err} />
        <Button title="Create listing" disabled={lst.title.trim().length < 3} onPress={() => run(supabase.from('listings').insert({ ...lst, company_id: id }))} />
      </Sheet>
      <Sheet open={sheet === 'capital'} onClose={() => setSheet(null)} title="Start fundraising" subtitle="Investors pledge demo money, held until you close the round. DEDRO is not a regulated intermediary.">
        <Field label="Round name" value={camp.title} onChangeText={(v) => setCamp({ ...camp, title: v })} maxLength={100} placeholder="e.g. Seed round" />
        <Field label="Summary" value={camp.summary} onChangeText={(v) => setCamp({ ...camp, summary: v })} multiline maxLength={1500} />
        <Field label="Target (₹)" value={camp.target_rupees} onChangeText={(v) => setCamp({ ...camp, target_rupees: v })} keyboardType="number-pad" />
        <Field label="Minimum ticket (₹)" value={camp.min_ticket} onChangeText={(v) => setCamp({ ...camp, min_ticket: v })} keyboardType="number-pad" />
        <Field label="Closes on" value={camp.closes_on} onChangeText={(v) => setCamp({ ...camp, closes_on: v })} placeholder="YYYY-MM-DD" />
        <ErrorText text={err} />
        <Button title="Start" disabled={!camp.title.trim() || !Number(camp.target_rupees) || !/^\d{4}-\d{2}-\d{2}$/.test(camp.closes_on)}
          onPress={() => run(supabase.from('campaigns').insert({ company_id: id, title: camp.title.trim(), summary: camp.summary.trim(), target_rupees: Number(camp.target_rupees), min_ticket: Number(camp.min_ticket) || 10000, closes_on: camp.closes_on }))} />
      </Sheet>
      <Sheet open={sheet === 'partners'} onClose={() => setSheet(null)} title="Partnership request">
        <Field label="Title" value={part.title} onChangeText={(v) => setPart({ ...part, title: v })} maxLength={100} placeholder="e.g. Distribution partner wanted" />
        <Field label="Details" value={part.body} onChangeText={(v) => setPart({ ...part, body: v })} multiline maxLength={1500} />
        <Text style={{ color: c.muted, fontSize: 12.5, fontWeight: '600' }}>Send to</Text>
        <Pills value={part.to_company} onChange={(v) => setPart({ ...part, to_company: v })} options={[['', 'Anyone (open request)'], ...d.data.others.slice(0, 12).map((x) => [x.id, x.name] as [string, string])]} />
        <ErrorText text={err} />
        <Button title="Send" disabled={part.title.trim().length < 3} onPress={() => run(supabase.from('partnerships').insert({ from_company: id, to_company: part.to_company || null, title: part.title.trim(), body: part.body.trim() }))} />
      </Sheet>
    </Screen>
  );
}
