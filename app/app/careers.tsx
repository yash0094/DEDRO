import { router } from 'expo-router';
import { useState } from 'react';
import { TextInput, View } from 'react-native';
import { Header } from '../src/components/Header';
import { ago } from '../src/components/kit';
import { Badge, Button, Card, Chip, Empty, ErrorText, ListRow, PageTitle, Screen, Shimmer } from '../src/components/ui';
import { useAuth } from '../src/lib/auth';
import { errorText, supabase } from '../src/lib/supabase';
import { rows, useLoad } from '../src/lib/useLoad';
import { c, r, sp } from '../src/theme';

type J = { id: string; title: string; kind: string; work_mode: string; location: string; pay: string; created_at: string; company: { name: string } | null };
/** Find roles: search, filter by type and work mode, save. */
export default function Careers() {
  const { uid } = useAuth();
  const [q, setQ] = useState('');
  const [mode, setMode] = useState('all');
  const [kind, setKind] = useState('all');
  const [saved, setSaved] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const d = useLoad(async () => {
    const [jobs, sv, ap] = await Promise.all([
      supabase.from('jobs').select('id,title,kind,work_mode,location,pay,created_at,company:companies(name)').eq('is_open', true).order('created_at', { ascending: false }).limit(200),
      supabase.from('saved_jobs').select('job_id').eq('user_id', uid),
      supabase.from('applications').select('job_id').eq('applicant_id', uid),
    ]);
    return { jobs: rows(jobs) as unknown as J[], saved: new Set(rows(sv).map((x) => x.job_id as string)), applied: new Set(rows(ap).map((x) => x.job_id as string)) };
  }, [uid]);
  const shown = (d.data?.jobs ?? []).filter((j) => (mode === 'all' || j.work_mode === mode) && (kind === 'all' || j.kind === kind) && (!saved || d.data!.saved.has(j.id))
    && (!q.trim() || `${j.title} ${j.company?.name} ${j.location}`.toLowerCase().includes(q.trim().toLowerCase())));
  async function toggle(id: string) {
    const on = d.data!.saved.has(id);
    const res = on ? await supabase.from('saved_jobs').delete().eq('job_id', id).eq('user_id', uid) : await supabase.from('saved_jobs').insert({ job_id: id });
    if (res.error) setErr(errorText(res.error)); else d.reload();
  }
  return (
    <Screen header={<Header variant="inner" />} withNav={false}>
      <PageTitle title="Careers" subtitle="Open roles at approved companies.">
        <Button title="My applications" size="sm" kind="secondary" onPress={() => router.push('/applications')} />
        <Button title="I'm hiring" size="sm" kind="secondary" onPress={() => router.push('/companies')} />
      </PageTitle>
      <TextInput value={q} onChangeText={setQ} placeholder="Search roles, companies, cities" placeholderTextColor={c.faint} accessibilityLabel="Search roles"
        style={{ minHeight: 46, borderRadius: r.sm + 2, borderWidth: 0, borderColor: c.line, backgroundColor: c.input, color: c.ink, paddingHorizontal: 14, fontSize: 15 }} />
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: sp.sm }}>
        {[['all', 'Any mode'], ['remote', 'Remote'], ['hybrid', 'Hybrid'], ['onsite', 'Onsite']].map(([k, l]) => <Chip key={k} label={l} active={mode === k} onPress={() => setMode(k)} />)}
      </View>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: sp.sm }}>
        {[['all', 'All types'], ['job', 'Jobs'], ['internship', 'Internships'], ['gig', 'Paid tasks']].map(([k, l]) => <Chip key={k} label={l} active={kind === k} onPress={() => setKind(k)} />)}
        <Chip label="Saved" active={saved} onPress={() => setSaved(!saved)} />
      </View>
      <ErrorText text={err || d.err} />
      {!d.data ? <Shimmer width="100%" height={200} radius={12} /> : shown.length === 0 ? <Empty title="No roles match" body="Try another filter." /> : (
        <Card style={{ gap: 0, paddingVertical: sp.sm }}>
          {shown.map((j, i) => (
            <ListRow key={j.id} first={i === 0} lead={j.company?.name ?? 'J'} title={j.title} subtitle={[j.company?.name, j.work_mode, j.location, j.pay, ago(j.created_at)].filter(Boolean).join(' · ')} onPress={() => router.push(`/job/${j.id}`)}
              right={<View style={{ flexDirection: 'row', gap: 6, alignItems: 'center', flexWrap: 'wrap', justifyContent: 'flex-end', flexShrink: 1 }}>{d.data!.applied.has(j.id) ? <Badge label="Applied" tone="gain" /> : null}<Button title={d.data!.saved.has(j.id) ? 'Saved' : 'Save'} size="sm" kind="secondary" onPress={() => toggle(j.id)} /></View>} />
          ))}
        </Card>
      )}
    </Screen>
  );
}
