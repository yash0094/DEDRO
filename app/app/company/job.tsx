import { GuestNotice, useIsGuest } from '../../src/components/GuestNotice';
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { Image, Text } from 'react-native';
import { Header } from '../../src/components/Header';
import { Button, Chip, Empty, ErrorText, Field, Screen } from '../../src/components/ui';
import { useUserId } from '../../src/lib/auth';
import { errorText, mediaUrl, supabase } from '../../src/lib/supabase';
import { pickAndUploadImage } from '../../src/lib/upload';
import { JOB_CATEGORIES, type JobCategory } from '../../src/lib/types';
import { c } from '../../src/theme';

function NewJobInner() {
  const uid = useUserId();
  const params = useLocalSearchParams<{ company?: string }>();
  const [companies, setCompanies] = useState<{ id: string; name: string }[]>([]);
  const [companyId, setCompanyId] = useState(params.company ?? '');
  const [v, setV] = useState({ title: '', description: '', stipend: '', working_hours: '', location: '' });
  const [mode, setMode] = useState<'remote' | 'onsite' | 'hybrid'>('remote');
  const [category, setCategory] = useState<JobCategory>('day_to_day');
  const [img, setImg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  useEffect(() => {
    supabase.from('companies').select('id,name').eq('owner_id', uid).eq('status', 'approved').then(({ data }) => {
      setCompanies(data ?? []); if (!companyId && data?.[0]) setCompanyId(data[0].id);
    });
  }, [uid]);

  async function save() {
    setBusy(true);
    const row = { company_id: companyId, work_mode: mode, ad_image_path: img, ...v };
    let { error } = await supabase.from('jobs').insert({ ...row, category });
    // The category column is added in Supabase once; until then, still let the owner publish.
    if (error && /category/i.test(errorText(error))) ({ error } = await supabase.from('jobs').insert(row));
    setBusy(false);
    if (error) return setErr(errorText(error));
    router.replace('/work');
  }

  if (!companies.length) return (
    <Screen header={<Header variant="inner" title="Post an opening" />} withNav={false}>
      <Empty title="Needs an approved company" body="Openings can be posted once DEDRO approves your company." />
    </Screen>
  );

  return (
    <Screen header={<Header variant="inner" title="Post an opening" />} withNav={false}>
      {companies.map((co) => <Chip key={co.id} label={co.name} active={co.id === companyId} onPress={() => setCompanyId(co.id)} />)}
      <Text style={{ color: c.muted }}>Type of work</Text>
      {JOB_CATEGORIES.map((k) => <Chip key={k.id} label={k.label} active={category === k.id} onPress={() => setCategory(k.id)} />)}
      <Field label="Role title" value={v.title} onChangeText={(t) => setV({ ...v, title: t })} />
      <Field label="Job description" value={v.description} onChangeText={(t) => setV({ ...v, description: t })} multiline />
      <Text style={{ color: c.muted }}>Work mode</Text>
      {(['remote', 'onsite', 'hybrid'] as const).map((m) => <Chip key={m} label={m[0].toUpperCase() + m.slice(1)} active={mode === m} onPress={() => setMode(m)} />)}
      <Field label="Stipend" value={v.stipend} onChangeText={(t) => setV({ ...v, stipend: t })} placeholder="e.g. ₹10,000 / month or Unpaid" />
      <Field label="Working hours" value={v.working_hours} onChangeText={(t) => setV({ ...v, working_hours: t })} placeholder="e.g. 20 hrs / week" />
      <Field label="Location" value={v.location} onChangeText={(t) => setV({ ...v, location: t })} />
      {img ? <Image source={{ uri: mediaUrl(img) }} style={{ width: '100%', aspectRatio: 16 / 10, borderRadius: 14 }} /> : null}
      <Button title={img ? 'Change advertising image' : 'Add advertising image (optional)'} kind="ghost" onPress={async () => { try { setImg(await pickAndUploadImage(uid, [16, 10])); } catch (e) { setErr(errorText(e)); } }} />
      <ErrorText text={err} />
      <Button title="Publish opening" onPress={save} busy={busy} disabled={!v.title || v.description.length < 10} />
    </Screen>
  );
}

export default function NewJob() {
  const isGuest = useIsGuest();
  if (isGuest) return <Screen header={<Header variant="inner" title="Post an opening" />} withNav={false}><GuestNotice what="post openings" /></Screen>;
  return <NewJobInner />;
}
