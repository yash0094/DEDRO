import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Text } from 'react-native';
import { Header } from '../../src/components/Header';
import { Progress } from '../../src/components/kit';
import { Badge, Button, Card, Empty, ErrorText, Field, Notice, PageTitle, Screen, SectionHeader, Shimmer } from '../../src/components/ui';
import { useAuth } from '../../src/lib/auth';
import { purgeCleanup } from '../../src/lib/cleanup';
import { type Picked } from '../../src/lib/docs';
import { pickResume } from '../../src/lib/resume';
import { errorText, supabase } from '../../src/lib/supabase';
import { STAGE_LABEL, stageProgress, type Stage } from '../../src/lib/stages';
import { useSeen } from '../../src/lib/recent';
import { useLoad } from '../../src/lib/useLoad';
import { c } from '../../src/theme';

/** One role: details, apply with a note, or follow your application's stage. */
export default function Job() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { uid, isGuest } = useAuth();
  const [note, setNote] = useState('');
  const [err, setErr] = useState<string | null>(null);
  const [resume, setResume] = useState<Picked | null>(null);
  const d = useLoad(async () => {
    void purgeCleanup(supabase);   // delete any resume file of mine whose application has closed
    const [j, a] = await Promise.all([
      supabase.from('jobs').select('*, company:companies(id,name,owner_id)').eq('id', id).maybeSingle(),
      supabase.from('applications').select('id,status,resume_path').eq('job_id', id).eq('applicant_id', uid).maybeSingle(),
    ]);
    if (j.error) throw j.error;
    return { job: j.data, app: a.data as { id: string; status: Stage; resume_path: string | null } | null };
  }, [id, uid]);
  useSeen(uid, 'job', id, d.data?.job?.title);
  if (!d.data) return <Screen header={<Header variant="inner" />} withNav={false}><ErrorText text={d.err} /><Shimmer width="100%" height={200} radius={12} /></Screen>;
  const { job, app } = d.data;
  if (!job) return <Screen header={<Header variant="inner" />} withNav={false}><Empty title="Role not found" body="It may be closed." /></Screen>;
  const mine = job.company?.owner_id === uid;
  async function attach() {
    setErr(null);
    try { const p = await pickResume(uid!); if (p) { if (resume) await supabase.storage.from('private-docs').remove([resume.path]); setResume(p); } } catch (e) { setErr(errorText(e)); }
  }
  async function unattach() { if (resume) await supabase.storage.from('private-docs').remove([resume.path]); setResume(null); }
  async function apply() {
    const { error } = await supabase.from('applications').insert({ job_id: id, note: note.trim(), resume_path: resume?.path ?? null });
    if (error) { setErr(errorText(error)); return; }          // the file stays attached so they can try again
    setResume(null); d.reload();
  }
  async function withdraw() { if (!app) return; const { error } = await supabase.from('applications').delete().eq('id', app.id); if (error) return setErr(errorText(error)); await purgeCleanup(supabase); d.reload(); }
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
          <Text style={{ color: c.faint, fontSize: 12.5 }}>{app.resume_path ? 'Your resume is attached. The company can open it only while your application is open. It is deleted when the application closes.' : 'No resume attached.'}</Text>
          <Button title="Withdraw application" kind="danger" size="sm" onPress={withdraw} />
        </Card>
      ) : job.is_open ? (
        <Card>
          <SectionHeader title="Apply" caption="The company sees your profile and this note." />
          {isGuest ? <Notice text="Create an account to apply." /> : (
            <>
              <Field label="Why you (optional)" value={note} onChangeText={setNote} multiline maxLength={1500} />
              {resume ? (
                <Text style={{ color: c.ink, fontSize: 13.5 }}>Resume: {resume.name} · <Text onPress={unattach} style={{ color: c.loss, fontWeight: '600' }}>Remove</Text></Text>
              ) : <Button title="Attach resume (PDF or Word, optional)" kind="secondary" size="sm" onPress={attach} />}
              <Text style={{ color: c.faint, fontSize: 12.5 }}>Only this company can open your resume, and only while your application is open. It is deleted when the application closes.</Text>
              <ErrorText text={err} />
              <Button title="Apply now" onPress={apply} />
            </>
          )}
        </Card>
      ) : <Notice text="This role is closed." />}
    </Screen>
  );
}
