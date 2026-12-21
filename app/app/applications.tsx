import { router } from 'expo-router';
import { useState } from 'react';
import { Text, View } from 'react-native';
import { Header } from '../src/components/Header';
import { ago, Progress } from '../src/components/kit';
import { TextAction } from '../src/components/TextAction';
import { Badge, Button, Card, Empty, ErrorText, PageTitle, Screen, SectionHeader, Shimmer } from '../src/components/ui';
import { useAuth } from '../src/lib/auth';
import { purgeCleanup } from '../src/lib/cleanup';
import { errorText, rpcOk, supabase } from '../src/lib/supabase';
import { STAGE_LABEL, stageProgress, type Stage } from '../src/lib/stages';
import { rows, useLoad } from '../src/lib/useLoad';
import { c, sp } from '../src/theme';

/** One tracker for everything you applied to: roles, funding interest, and event registrations. */
export default function Applications() {
  const { uid } = useAuth();
  const [err, setErr] = useState<string | null>(null);
  const d = useLoad(async () => {
    void purgeCleanup(supabase);   // delete resume files of applications that have closed
    const [ap, ci, rg] = await Promise.all([
      supabase.from('applications').select('id,status,resume_path,created_at,job:jobs(id,title,company:companies(name))').eq('applicant_id', uid).order('updated_at', { ascending: false }),
      supabase.from('campaign_interests').select('campaign_id,amount_rupees,settled,created_at,campaign:campaigns(title,status)').eq('user_id', uid),
      supabase.from('registrations').select('event_id,created_at,event:events(title,starts_at)').eq('user_id', uid),
    ]);
    return {
      jobs: rows(ap) as unknown as { id: string; status: Stage; resume_path: string | null; created_at: string; job: { id: string; title: string; company: { name: string } | null } | null }[],
      funding: rows(ci) as unknown as { campaign_id: string; amount_rupees: number; settled: string; created_at: string; campaign: { title: string; status: string } | null }[],
      events: rows(rg) as unknown as { event_id: string; created_at: string; event: { title: string; starts_at: string } | null }[],
    };
  }, [uid]);
  const total = d.data ? d.data.jobs.length + d.data.funding.length + d.data.events.length : 0;
  return (
    <Screen header={<Header variant="inner" />} withNav={false}>
      <PageTitle title="Applications" subtitle={`${total} in progress or done`}><Button title="Find roles" size="sm" kind="secondary" onPress={() => router.push('/careers')} /></PageTitle>
      <ErrorText text={err || d.err} />
      {!d.data ? <Shimmer width="100%" height={160} radius={12} /> : total === 0 ? <Empty title="Nothing yet" body="Roles you apply to, funding you pledge to and events you book appear here." /> : (
        <>
          {d.data.jobs.length ? <SectionHeader title="Roles" /> : null}
          {d.data.jobs.map((a) => (
            <Card key={a.id} style={{ gap: sp.sm }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: sp.sm }}>
                <View style={{ flex: 1 }}><Text style={{ color: c.ink, fontWeight: '700' }} onPress={() => a.job && router.push(`/job/${a.job.id}`)}>{a.job?.title ?? 'Role'}</Text><Text style={{ color: c.faint, fontSize: 12.5 }}>{a.job?.company?.name} · applied {ago(a.created_at)}</Text></View>
                <Badge label={STAGE_LABEL[a.status]} tone={a.status === 'hired' ? 'gain' : a.status === 'rejected' ? 'loss' : 'blue'} />
              </View>
              <Progress value={stageProgress(a.status)} tone={a.status === 'hired' ? 'gain' : 'blue'} />
              <Text style={{ color: c.faint, fontSize: 12 }}>{a.resume_path ? 'Resume attached (deleted when this application closes)' : 'No resume attached (or already deleted)'}</Text>
              {a.status !== 'hired' && a.status !== 'rejected' ? <TextAction label="Withdraw" style={{ color: c.loss, fontSize: 12.5, fontWeight: '600' }} onPress={async () => { const { error } = await supabase.from('applications').delete().eq('id', a.id); if (error) return setErr(errorText(error)); setErr(null); await purgeCleanup(supabase); d.reload(); }} /> : null}
            </Card>
          ))}
          {d.data.funding.length ? <SectionHeader title="Funding pledges" /> : null}
          {d.data.funding.map((f) => (
            <Card key={f.campaign_id} style={{ gap: 6 }}>
              <Text style={{ color: c.ink, fontWeight: '700' }} onPress={() => router.push(`/campaign/${f.campaign_id}`)}>{f.campaign?.title}</Text>
              <Text style={{ color: c.faint, fontSize: 12.5 }}>₹{Number(f.amount_rupees).toLocaleString('en-IN')} pledged · {ago(f.created_at)} · {f.settled === 'held' ? 'held' : f.settled === 'released' ? 'paid to company' : 'refunded'}</Text>
              {f.settled === 'held' && f.campaign?.status === 'open' ? <TextAction label="Withdraw and refund" style={{ color: c.loss, fontSize: 12.5, fontWeight: '600' }} onPress={async () => { const e = await rpcOk('withdraw_pledge', { p_campaign: f.campaign_id }); setErr(e); d.reload(); }} /> : null}
            </Card>
          ))}
          {d.data.events.length ? <SectionHeader title="Events" /> : null}
          {d.data.events.map((e) => (
            <Card key={e.event_id} style={{ gap: 4 }}>
              <Text style={{ color: c.ink, fontWeight: '700' }} onPress={() => router.push(`/event/${e.event_id}`)}>{e.event?.title}</Text>
              <Text style={{ color: c.faint, fontSize: 12.5 }}>{e.event ? new Date(e.event.starts_at).toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' }) : ''}</Text>
            </Card>
          ))}
        </>
      )}
    </Screen>
  );
}
