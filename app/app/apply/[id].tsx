import { useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { Text } from 'react-native';
import { Header } from '../../src/components/Header';
import { Button, Card, ErrorText, Field, Screen } from '../../src/components/ui';
import { useUserId } from '../../src/lib/auth';
import { errorText, supabase } from '../../src/lib/supabase';
import { pickAndUploadPdf } from '../../src/lib/upload';
import { c } from '../../src/theme';

export default function Apply() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const uid = useUserId();
  const [job, setJob] = useState<{ title: string; work_mode: string; stipend: string; working_hours: string; company: { name: string } | null } | null>(null);
  const [v, setV] = useState({ full_name: '', email: '', phone: '', cover_note: '' });
  const [resume, setResume] = useState<{ path: string; name: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  useEffect(() => {
    supabase.from('jobs').select('title,work_mode,stipend,working_hours,company:companies(name)').eq('id', id).single()
      .then(({ data }) => setJob(data as unknown as typeof job));
    supabase.from('job_applications').select('id').eq('job_id', id).eq('applicant_id', uid).maybeSingle().then(({ data }) => data && setDone(true));
  }, [id, uid]);

  async function submit() {
    setBusy(true); setErr(null);
    const { error } = await supabase.from('job_applications').insert({ job_id: id, applicant_id: uid, resume_path: resume?.path ?? null, ...v });
    setBusy(false);
    if (error) setErr(errorText(error)); else setDone(true);
  }

  return (
    <Screen header={<Header variant="inner" title="Apply" />} withNav={false}>
      {job ? <Card><Text style={{ color: c.ink, fontWeight: '700', fontSize: 14.5 }}>{job.title}</Text>
        <Text style={{ color: c.muted }}>{job.company?.name} · {job.work_mode}{job.stipend ? ` · ${job.stipend}` : ''}{job.working_hours ? ` · ${job.working_hours}` : ''}</Text></Card> : null}
      {done ? <Card><Text style={{ color: c.gain, fontWeight: '600' }}>Application sent. The company has been notified.</Text></Card> : (
        <>
          <Field label="Full name" value={v.full_name} onChangeText={(t) => setV({ ...v, full_name: t })} autoComplete="name" />
          <Field label="Email" value={v.email} onChangeText={(t) => setV({ ...v, email: t })} keyboardType="email-address" autoCapitalize="none" />
          <Field label="Phone" value={v.phone} onChangeText={(t) => setV({ ...v, phone: t })} keyboardType="phone-pad" />
          <Field label="Why are you a good fit?" value={v.cover_note} onChangeText={(t) => setV({ ...v, cover_note: t })} multiline />
          <Button title={resume ? `Resume: ${resume.name}` : 'Attach resume (PDF, ≤10 MB)'} kind="ghost" onPress={async () => { try { setResume(await pickAndUploadPdf(uid)); } catch (e) { setErr(errorText(e)); } }} />
          <Text style={{ color: c.muted, fontSize: 11 }}>Your resume is private: only you and this company can open it.</Text>
          <ErrorText text={err} />
          <Button title="Submit application" onPress={submit} busy={busy} disabled={v.full_name.length < 2 || !v.email.includes('@')} />
        </>
      )}
    </Screen>
  );
}
