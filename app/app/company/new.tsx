import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { Text } from 'react-native';
import { Header } from '../../src/components/Header';
import { Avatar, Pills } from '../../src/components/kit';
import { Button, ErrorText, Field, Notice, PageTitle, Screen } from '../../src/components/ui';
import { useAuth } from '../../src/lib/auth';
import { errorText, supabase } from '../../src/lib/supabase';
import { pickImage } from '../../src/lib/upload';
import { RELATIONS, selectCompany, useCompanies } from '../../src/lib/venture';
import { c } from '../../src/theme';

const STAGES: [string, string][] = [['operating', 'Operating business'], ['idea', 'Idea'], ['pre-seed', 'Pre-seed'], ['seed', 'Seed'], ['series-a', 'Series A'], ['growth', 'Growth']];
/** Register a company, or edit one you own (?id=). New companies wait for an admin to approve them. */
export default function CompanyForm() {
  const { id, name: preName } = useLocalSearchParams<{ id?: string; name?: string }>();
  const { uid, isGuest } = useAuth();
  const [f, setF] = useState({ name: typeof preName === 'string' ? preName.slice(0, 80) : '', tagline: '', description: '', industry: '', city: '', website: '', stage: 'operating', team_size: '' });
  // Optional business details, and where this company sits in your group. Sent only when filled, so the form still works before the group update is installed.
  const [x, setX] = useState({ legal_name: '', country: '', address: '', registration_no: '', title: '', pct: '' });
  const [ext, setExt] = useState(false); // true when the database has the group fields
  const [parent, setParent] = useState<string | null>(null);
  const [rel, setRel] = useState<string | null>(null);
  const owned = (useCompanies().data ?? []).filter((co) => co.is_owner && co.id !== id);
  const [logo, setLogo] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  useEffect(() => {
    if (!id) return;
    supabase.from('companies').select('*').eq('id', id).maybeSingle().then(({ data }) => {
      if (data) {
        setX((o) => ({ ...o, legal_name: data.legal_name ?? '', country: data.country ?? '', address: data.address ?? '', registration_no: data.registration_no ?? '' }));
        setExt('legal_name' in data);
        setParent(data.parent_company_id ?? null); setRel(data.relation ?? null);
        setF({ name: data.name, tagline: data.tagline, description: data.description, industry: data.industry, city: data.city, website: data.website, stage: data.stage, team_size: data.team_size ? String(data.team_size) : '' }); setLogo(data.logo_path); }
    });
  }, [id]);
  const set = (k: keyof typeof f) => (v: string) => setF({ ...f, [k]: v });
  const setx = (k: keyof typeof x) => (v: string) => setX({ ...x, [k]: v });
  async function save() {
    if (f.website && !/^https:\/\//.test(f.website.trim())) return setErr('Website must start with https://');
    const pct = x.pct.trim() === '' ? null : Number(x.pct);
    if (pct !== null && (!Number.isFinite(pct) || pct < 0 || pct > 100)) return setErr('Ownership must be a number from 0 to 100');
    if (parent && !rel) return setErr('Choose how this company relates to its parent');
    setBusy(true); setErr(null);
    const extra: Record<string, unknown> = {};
    for (const k of ['legal_name', 'country', 'address', 'registration_no'] as const) if (x[k].trim() || ext) extra[k] = x[k].trim();
    if (parent && rel) { extra.parent_company_id = parent; extra.relation = rel; } else if (ext) { extra.parent_company_id = null; extra.relation = null; }
    const row = { ...f, ...extra, name: f.name.trim(), industry: f.industry.trim() || 'Other', website: f.website.trim(), team_size: f.team_size ? Number(f.team_size) : null, logo_path: logo };
    const res = id ? await supabase.from('companies').update(row).eq('id', id).select('id').single() : await supabase.from('companies').insert(row).select('id').single();
    if (res.error) { setBusy(false); return setErr(errorText(res.error)); }
    // your own job title and stated ownership (shown to others only once the company is verified)
    if (!id && (x.title.trim() || pct !== null)) await supabase.rpc('set_my_company_profile', { p_company: res.data.id, p_title: x.title.trim() || null, p_pct: pct });
    setBusy(false);
    if (!id) selectCompany(res.data.id);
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
      <Text style={{ color: c.muted, fontSize: 14, lineHeight: 20, fontWeight: '600' }}>Stage</Text>
      <Pills value={f.stage} onChange={set('stage')} options={STAGES} />
      <Text style={{ color: c.ink, fontSize: 16, lineHeight: 22, fontWeight: '700', marginTop: 12 }}>Business details (optional)</Text>
      <Field label="Legal name" value={x.legal_name} onChangeText={setx('legal_name')} maxLength={120} placeholder="As registered, if different from the name above" />
      <Field label="Country" value={x.country} onChangeText={setx('country')} maxLength={60} />
      <Field label="Registered address" value={x.address} onChangeText={setx('address')} maxLength={200} />
      <Field label="Business registration number" value={x.registration_no} onChangeText={setx('registration_no')} maxLength={60} autoCapitalize="characters" />
      <Notice text="Registration number means the company's own registration only. Never enter a personal ID number here." />
      {!id ? (
        <>
          <Text style={{ color: c.ink, fontSize: 16, lineHeight: 22, fontWeight: '700', marginTop: 12 }}>Your role here (optional)</Text>
          <Field label="Your title" value={x.title} onChangeText={setx('title')} maxLength={60} placeholder="e.g. Founder and CEO" />
          <Field label="Your ownership %" value={x.pct} onChangeText={setx('pct')} keyboardType="decimal-pad" placeholder="Shown to others only after DEDRO verifies the company" />
        </>
      ) : null}
      {owned.length ? (
        <>
          <Text style={{ color: c.ink, fontSize: 14, fontWeight: '800', marginTop: 6 }}>Part of a group? (optional)</Text>
          <Pills value={parent} onChange={(v) => setParent(parent === v ? null : v)} options={owned.map((co) => [co.id, co.name] as [string, string])} />
          {parent ? <Pills value={rel} onChange={setRel} options={RELATIONS} /> : null}
        </>
      ) : null}
      <ErrorText text={err} />
      <Button title={id ? 'Save changes' : 'Submit for approval'} busy={busy} disabled={f.name.trim().length < 2} onPress={save} />
    </Screen>
  );
}
