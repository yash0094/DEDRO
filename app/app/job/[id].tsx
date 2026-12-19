import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Text } from 'react-native';
import { Header } from '../../src/components/Header';
import { Progress } from '../../src/components/kit';
import { Badge, Button, Card, Empty, ErrorText, Field, Notice, PageTitle, Screen, SectionHeader, Shimmer } from '../../src/components/ui';
import { useAuth } from '../../src/lib/auth';
import { errorText, supabase } from '../../src/lib/supabase';
import { STAGE_LABEL, stageProgress, type Stage } from '../../src/lib/stages';
import { useLoad } from '../../src/lib/useLoad';
import { c } from '../../src/theme';

/** One role: details, apply with a note, or follow your application's stage. */
export default function Job() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { uid, isGuest } = useAuth();
  const [note, setNote] = useState('');
  const [err, setErr] = useState<string | null>(null);
  const d = useLoad(async () => {
    const [j, a] = await Promise.all([
      supabase.from('jobs').select('*, company:companies(id,name,owner_id)').eq('id', id).maybeSingle(),
      supabase.from('applications').select('id,status').eq('job_id', id).eq('applicant_id', uid).maybeSingle(),
    ]);
    if (j.error) throw j.error;
    return { job: j.data, app: a.data as { id: string; status: Stage } | null };
  }, [id, uid]);
  if (!d.data) return <Screen header={<Header variant="inner" />} withNav={false}><ErrorText text={d.err} /><Shimmer width="100%" height={200} radius={12} /></Screen>;
  const { job, app } = d.data;
  if (!job) return <Screen header={<Header variant="inner" />} withNav={false}><Empty title="Role not found" body="It may be closed." /></Screen>;
  const mine = job.company?.owner_id === uid;
  async function apply() {
    const { error } = await supabase.from('applications').insert({ job_id: id, note: note.trim() });
    if (error) setErr(errorText(error)); else d.reload();
  }
  return (
    <Screen header={<Header variant="inner" />} withNav={false}>
      <PageTitle title={job.title} badge={job.is_open ? 'Open' : 'Closed'} subtitle={[job.company?.name, job.work_mode, job.location, job.pay].filter(Boolean).join(' · ')}>
        <Button title="Company" size="sm" kind="secondary" onPress={() => router.push(`/company/${job.company?.id}`)} />
      </PageTitle>
      <Card><SectionHeader title="About the role" /><Text style={{ color: c.muted, lineHeight: 21 }}>{job.description}</Text></Card>
      {mine ? <Notice text="This is your company's role. See applicants in the hiring pipeline." /> : app ? (
        <Card>
          <SectionHeader title="Your application" />
          <Badge label={STAGE_LABEL[app.status]} tone={app.status === 'hired' ? 'gain' : app.status === 'rejected' ? 'loss' : 'blue'} />
          <Progress value={stageProgress(app.status)} tone={app.status === 'hired' ? 'gain' : 'blue'} />
          <Button title="Withdraw application" kind="danger" size="sm" onPress={async () => { await supabase.from('applications').delete().eq('id', app.id); d.reload(); }} />
        </Card>
      ) : job.is_open ? (
        <Card>
          <SectionHeader title="Apply" caption="The company sees your profile and this note." />
          {isGuest ? <Notice text="Create an account to apply." /> : (
            <>
              <Field label="Why you (optional)" value={note} onChangeText={setNote} multiline maxLength={1500} />
              <ErrorText text={err} />
              <Button title="Apply now" onPress={apply} />
            </>
          )}
        </Card>
      ) : <Notice text="This role is closed." />}
    </Screen>
  );
}
