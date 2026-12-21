import { router } from 'expo-router';
import { useState } from 'react';
import { TextInput, View } from 'react-native';
import { Header } from '../src/components/Header';
import { Badge, Button, Card, Chip, Empty, ErrorText, ListRow, PageTitle, Screen, Shimmer } from '../src/components/ui';
import { useAuth } from '../src/lib/auth';
import { errorText, supabase } from '../src/lib/supabase';
import { whereAmI } from '../src/lib/locate';
import { km, kmToCity } from '../src/lib/places';
import { rows, useLoad } from '../src/lib/useLoad';
import { c, r, sp } from '../src/theme';

type Co = { id: string; name: string; tagline: string; industry: string; city: string; verified: boolean; logo_path: string | null; lat?: number | null; lng?: number | null };

/** Company directory: search, filter by industry and city, verified only, follow. */
export default function Businesses() {
  const { uid } = useAuth();
  const [q, setQ] = useState('');
  const [industry, setIndustry] = useState('All');
  const [city, setCity] = useState('All');
  const [verified, setVerified] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [me, setMe] = useState<[number, number] | null>(null);
  const [locating, setLocating] = useState(false);
  async function nearMe() {
    if (me) { setMe(null); return; }
    setLocating(true);
    const w = await whereAmI();
    setLocating(false);
    if (typeof w === 'string') setErr(w === 'denied' ? 'Location is switched off. Allow it in your browser or phone settings, or pick a city below.' : 'Could not find your location. Pick a city below instead.');
    else { setErr(null); setMe(w); setCity('All'); }
  }
  const d = useLoad(async () => {
    // lat/lng give a street-level "near me"; if that column is not there yet, fall back to the plain list.
    const list = (cols: string) => supabase.from('companies').select(cols).eq('status', 'approved').order('name').limit(300);
    let [cos, fo] = await Promise.all([list('id,name,tagline,industry,city,verified,logo_path,lat,lng'), supabase.from('follows').select('company_id').eq('user_id', uid)]);
    if (cos.error?.code === '42703') cos = await list('id,name,tagline,industry,city,verified,logo_path');
    return { cos: rows(cos) as unknown as Co[], follows: new Set(rows(fo).map((x) => x.company_id as string)) };
  }, [uid]);
  const cos = d.data?.cos ?? [];
  const industries = ['All', ...new Set(cos.map((x) => x.industry).filter(Boolean))];
  const cities = ['All', ...new Set(cos.map((x) => x.city).filter(Boolean))];
  const away = (x: Co) => (me ? (x.lat != null && x.lng != null ? km(me, [x.lat, x.lng]) : kmToCity(me, x.city)) : null);
  const shown = cos.filter((x) => (industry === 'All' || x.industry === industry) && (city === 'All' || x.city === city) && (!verified || x.verified)
    && (!q.trim() || `${x.name} ${x.tagline}`.toLowerCase().includes(q.trim().toLowerCase())))
    .sort((a, b) => (me ? (away(a) ?? 1e9) - (away(b) ?? 1e9) : 0));
  async function follow(id: string, on: boolean) {
    const res = on ? await supabase.from('follows').delete().eq('company_id', id).eq('user_id', uid) : await supabase.from('follows').insert({ company_id: id });
    if (res.error) setErr(errorText(res.error)); else d.reload();
  }
  return (
    <Screen header={<Header variant="inner" />} withNav={false}>
      <PageTitle title="Businesses" subtitle="Companies approved by DEDRO admins.">
        <Button title="Register a company" size="sm" onPress={() => router.push('/company/new')} />
      </PageTitle>
      <TextInput value={q} onChangeText={setQ} placeholder="Search companies" placeholderTextColor={c.faint} accessibilityLabel="Search companies"
        style={{ minHeight: 46, borderRadius: r.sm + 2, borderWidth: 0, borderColor: c.line, backgroundColor: c.input, color: c.ink, paddingHorizontal: 14, fontSize: 15 }} />
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: sp.sm }}>
        <Chip label={locating ? 'Finding you…' : me ? 'Near me ✓' : 'Near me'} active={!!me} onPress={nearMe} />
        <Chip label="Verified only" active={verified} onPress={() => setVerified(!verified)} />
        {industries.map((x) => <Chip key={x} label={x === 'All' ? 'All industries' : x} active={industry === x} onPress={() => setIndustry(x)} />)}
      </View>
      {cities.length > 2 ? <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: sp.sm }}>{cities.map((x) => <Chip key={x} label={x === 'All' ? 'All cities' : x} active={city === x} onPress={() => setCity(x)} />)}</View> : null}
      <ErrorText text={err || d.err} />
      {!d.data ? <Shimmer width="100%" height={200} radius={12} /> : shown.length === 0 ? <Empty title="No companies match" body="Try another filter, or register your own company." /> : (
        <Card style={{ gap: 0, paddingVertical: sp.sm }}>
          {shown.map((x, i) => {
            const on = d.data!.follows.has(x.id);
            return <ListRow key={x.id} first={i === 0} lead={x.name} title={x.name} subtitle={[x.industry, x.city, away(x) !== null ? (away(x) === 0 ? 'in your city' : `${away(x)} km away`) : '', x.tagline].filter(Boolean).join(' · ')} onPress={() => router.push(`/company/${x.id}`)}
              right={<View style={{ flexDirection: 'row', gap: 6, alignItems: 'center' }}>{x.verified ? <Badge label="Verified" tone="blue" /> : null}<Button title={on ? 'Following' : 'Follow'} size="sm" kind={on ? 'secondary' : 'primary'} onPress={() => follow(x.id, on)} /></View>} />;
          })}
        </Card>
      )}
    </Screen>
  );
}
