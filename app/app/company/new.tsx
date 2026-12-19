import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { Text } from 'react-native';
import { Header } from '../../src/components/Header';
import { Avatar, Pills } from '../../src/components/kit';
import { Button, ErrorText, Field, Notice, PageTitle, Screen } from '../../src/components/ui';
import { useAuth } from '../../src/lib/auth';
import { errorText, supabase } from '../../src/lib/supabase';
import { pickImage } from '../../src/lib/upload';
import { c } from '../../src/theme';

const STAGES: [string, string][] = [['operating', 'Operating business'], ['idea', 'Idea'], ['pre-seed', 'Pre-seed'], ['seed', 'Seed'], ['series-a', 'Series A'], ['growth', 'Growth']];
/** Register a company, or edit one you own (?id=). New companies wait for an admin to approve them. */
export default function CompanyForm() {
  const { id } = useLocalSearchParams<{ id?: string }>();
  const { uid, isGuest } = useAuth();
  const [f, setF] = useState({ name: '', tagline: '', description: '', industry: '', city: '', website: '', stage: 'operating', team_size: '' });
  const [logo, setLogo] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  useEffect(() => {
    if (!id) return;
    supabase.from('companies').select('*').eq('id', id).maybeSingle().then(({ data }) => {
      if (data) { setF({ name: data.name, tagline: data.tagline, description: data.description, industry: data.industry, city: data.city, website: data.website, stage: data.stage, team_size: data.team_size ? String(data.team_size) : '' }); setLogo(data.logo_path); }
    });
  }, [id]);
  const set = (k: keyof typeof f) => (v: string) => setF({ ...f, [k]: v });
  async function save() {
    if (f.website && !/^https:\/\//.test(f.website.trim())) return setErr('Website must start with https://');
    setBusy(true); setErr(null);
    const row = { ...f, name: f.name.trim(), industry: f.industry.trim() || 'Other', website: f.website.trim(), team_size: f.team_size ? Number(f.team_size) : null, logo_path: logo };
    const res = id ? await supabase.from('companies').update(row).eq('id', id).select('id').single() : await supabase.from('companies').insert(row).select('id').single();
    setBusy(false);
    if (res.error) return setErr(errorText(res.error));
    router.replace(`/company/manage/${res.data.id}`);
  }
  if (isGuest) return <Screen header={<Header variant="inner" />} withNav={false}><Notice text="Create an account to register a company." /></Screen>;
  return (
    <Screen header={<Header variant="inner" />} withNav={false}>
      <PageTitle title={id ? 'Edit company' : 'Register a company'} subtitle={id ? undefined : 'An admin checks every company before it becomes public.'} />
      <Avatar name={f.name || 'Co'} path={logo} size={64} />
      <Button title={logo ? 'Change logo' : 'Add logo'} kind="secondary" size="sm" onPress={async () => { try { const p = await pickImage(uid, [1, 1]); if (p) setLogo(p); } catch (e) { setErr(errorText(e)); } }} />
      <Field label="Company name" value={f.name} onChangeText={set('name')} maxLength={80} />
      <Field label="Tagline" value={f.tagline} onChangeText={set('tagline')} maxLength={140} placeholder="One line about what you do" />
      <Field label="Description" value={f.description} onChangeText={set('description')} multiline maxLength={3000} />
      <Field label="Industry" value={f.industry} onChangeText={set('industry')} maxLength={40} placeholder="e.g. Fintech, Energy, Food" />
      <Field label="City" value={f.city} onChangeText={set('city')} maxLength={60} />
      <Field label="Website (optional)" value={f.website} onChangeText={set('website')} autoCapitalize="none" placeholder="https://" />
      <Field label="Team size (optional)" value={f.team_size} onChangeText={set('team_size')} keyboardType="number-pad" />
      <Text style={{ color: c.muted, fontSize: 12.5, fontWeight: '600' }}>Stage</Text>
      <Pills value={f.stage} onChange={set('stage')} options={STAGES} />
      <ErrorText text={err} />
      <Button title={id ? 'Save changes' : 'Submit for approval'} busy={busy} disabled={f.name.trim().length < 2} onPress={save} />
    </Screen>
  );
}
