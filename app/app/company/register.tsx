import { GuestNotice, useIsGuest } from '../../src/components/GuestNotice';
import { router } from 'expo-router';
import { useState } from 'react';
import { Image, Text } from 'react-native';
import { Header } from '../../src/components/Header';
import { Button, ErrorText, Field, Screen } from '../../src/components/ui';
import { useUserId } from '../../src/lib/auth';
import { errorText, mediaUrl, supabase } from '../../src/lib/supabase';
import { getCurrentCoords, type Coords } from '../../src/lib/geo';
import { pickAndUploadImage } from '../../src/lib/upload';
import { c } from '../../src/theme';

const FIELDS = [
  ['name', 'Company / startup name'], ['tagline', 'Tagline'], ['short_description', 'Short description (3–4 lines)'],
  ['problem_solved', 'What problem do you solve?'], ['description', 'Full description'], ['future_ventures', 'Future ventures'],
  ['location', 'Head office location'], ['branches', 'Branches (comma separated)'], ['established_year', 'Established year'],
  ['total_revenue', 'Total revenue in ₹ (leave empty if not disclosed)'], ['last_year_performance', "Last year's performance"],
  ['share_value_info', 'Share value / expected returns statement'], ['contact_email', 'Contact email'],
  ['contact_phone', 'Contact phone'], ['website', 'Website (https://…)'],
  ['founder_name', 'Founder name'], ['founder_title', 'Founder title'],
] as const;
const MULTI = new Set(['short_description', 'problem_solved', 'description', 'future_ventures', 'last_year_performance', 'share_value_info']);

function RegisterCompanyInner() {
  const uid = useUserId();
  const [v, setV] = useState<Record<string, string>>({});
  const [logo, setLogo] = useState<string | null>(null);
  const [spot, setSpot] = useState<Coords | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  async function submit() {
    setBusy(true); setErr(null);
    const year = v.established_year ? Number(v.established_year) : null;
    const revenue = v.total_revenue ? Number(v.total_revenue.replace(/,/g, '')) : null;
    if ((year !== null && !Number.isInteger(year)) || (revenue !== null && !Number.isFinite(revenue))) {
      setBusy(false); return setErr('Year and revenue must be numbers.');
    }
    const { data, error } = await supabase.from('companies').insert({
      owner_id: uid, name: v.name?.trim(), tagline: v.tagline ?? '', short_description: v.short_description ?? '',
      problem_solved: v.problem_solved ?? '', description: v.description ?? '', future_ventures: v.future_ventures ?? '',
      location: v.location ?? '', branches: (v.branches ?? '').split(',').map((b) => b.trim()).filter(Boolean),
      established_year: year, total_revenue: revenue, last_year_performance: v.last_year_performance ?? '',
      share_value_info: v.share_value_info ?? '', contact_email: v.contact_email ?? '', contact_phone: v.contact_phone ?? '',
      website: v.website?.trim() ?? '', logo_path: logo,
      ...(spot ? { lat: spot.lat, lng: spot.lng } : {}),
    }).select('id').single();
    if (error) { setBusy(false); return setErr(errorText(error)); }
    if (v.founder_name?.trim()) {
      await supabase.from('company_founders').insert({ company_id: data.id, name: v.founder_name.trim(), title: v.founder_title ?? '', photo_path: logo });
    }
    setBusy(false);
    router.replace(`/company/${data.id}`);
  }

  return (
    <Screen header={<Header variant="inner" title="Register your company" />} withNav={false}>
      <Text style={{ color: c.muted, lineHeight: 18.5 }}>Share accurate details: DEDRO shows them to users. A DEDRO admin reviews and approves every company before it goes public.</Text>
      {logo ? <Image source={{ uri: mediaUrl(logo) }} style={{ width: 96, height: 96, borderRadius: 48 }} /> : null}
      <Button title={logo ? 'Change logo' : 'Upload logo'} kind="ghost" onPress={async () => { try { setLogo(await pickAndUploadImage(uid, [1, 1])); } catch (e) { setErr(errorText(e)); } }} />
      <Button
        title={spot ? 'Business location saved ✓' : 'Use my current location as the business location'}
        kind="ghost"
        onPress={async () => { const p = await getCurrentCoords(); if (p) setSpot(p); else setErr('Could not read your location. Allow location access and try again.'); }}
      />
      <Text style={{ color: c.muted, fontSize: 11 }}>Stand at your business when you tap this. It lets nearby students find you under "Businesses near me".</Text>
      {FIELDS.map(([k, label]) => (
        <Field key={k} label={label} value={v[k] ?? ''} onChangeText={(t) => setV({ ...v, [k]: t })} multiline={MULTI.has(k)}
          keyboardType={k === 'established_year' || k === 'total_revenue' ? 'numeric' : k === 'contact_email' ? 'email-address' : 'default'}
          autoCapitalize={k === 'contact_email' || k === 'website' ? 'none' : 'sentences'} />
      ))}
      <ErrorText text={err} />
      <Button title="Submit for approval" onPress={submit} busy={busy} disabled={!v.name || v.name.trim().length < 2} />
    </Screen>
  );
}

export default function RegisterCompany() {
  const isGuest = useIsGuest();
  if (isGuest) return <Screen header={<Header variant="inner" title="Register your company" />} withNav={false}><GuestNotice what="register a company" /></Screen>;
  return <RegisterCompanyInner />;
}
