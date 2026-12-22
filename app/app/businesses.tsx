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
import { plain, usePages, useSettled } from '../src/lib/usePages';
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
  const typed = useSettled(plain(q));
  const side = useLoad(async () => {
    const [fo, fa] = await Promise.all([supabase.from('follows').select('company_id').eq('user_id', uid), supabase.rpc('company_facets')]);
    let f = fa.data as { industries: string[]; cities: string[] } | null;
    if (fa.error) { const some = rows(await supabase.from('companies').select('industry,city').eq('status', 'approved').limit(500)); f = { industries: [...new Set(some.map((x) => x.industry as string).filter(Boolean))], cities: [...new Set(some.map((x) => x.city as string).filter(Boolean))] }; }
    return { follows: new Set(rows(fo).map((x) => x.company_id as string)), industries: f?.industries ?? [], cities: f?.cities ?? [] };
  }, [uid]);
  // The database searches and filters all companies, page by page. "Near me" is measured there too (street level where a company gave its place).
  const d = usePages(async (from, to) => {
    if (me) {
      const near = await supabase.rpc('companies_near', { p_lat: me[0], p_lng: me[1], p_limit: to - from + 1, p_offset: from });
      if (!near.error && (near.data?.length || from > 0)) return near.data as Co[];      // nobody gave a street place yet: fall through to the list, measured city to city
    }
    const ask = (cols: string) => {
      let r = supabase.from('companies').select(cols).eq('status', 'approved');
      if (industry !== 'All') r = r.eq('industry', industry);
      if (city !== 'All') r = r.eq('city', city);
      if (verified) r = r.eq('verified', true);
      if (typed) r = r.or(`name.ilike.%${typed}%,tagline.ilike.%${typed}%,industry.ilike.%${typed}%`);
      return r.order('name').order('id').range(from, to);
    };
    let res = await ask('id,name,tagline,industry,city,verified,logo_path,lat,lng');
    if (res.error?.code === '42703') res = await ask('id,name,tagline,industry,city,verified,logo_path');      // before database update 0008
    return rows(res) as unknown as Co[];
  }, [me, industry, city, verified, typed], 40);
  const industries = ['All', ...(side.data?.industries ?? [])], cities = ['All', ...(side.data?.cities ?? [])], follows = side.data?.follows ?? new Set<string>();
  const [all, setAll] = useState(false);
  const away = (x: Co) => (me ? (x.lat != null && x.lng != null ? km(me, [x.lat, x.lng]) : kmToCity(me, x.city)) : null);
  const shown = (d.list ?? []).filter((x) => !me || ((industry === 'All' || x.industry === industry) && (city === 'All' || x.city === city) && (!verified || x.verified) && (!typed || `${x.name} ${x.tagline} ${x.industry}`.toLowerCase().includes(typed.toLowerCase()))))
    .sort((a, b) => (me ? (away(a) ?? 1e9) - (away(b) ?? 1e9) : 0));
  async function follow(id: string, on: boolean) {
    const res = on ? await supabase.from('follows').delete().eq('company_id', id).eq('user_id', uid) : await supabase.from('follows').insert({ company_id: id });
    if (res.error) setErr(errorText(res.error)); else { setErr(null); side.reload(); }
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
        {(all ? industries : industries.slice(0, 13)).map((x) => <Chip key={x} label={x === 'All' ? 'All industries' : x} active={industry === x} onPress={() => setIndustry(x)} />)}
        {industries.length > 13 ? <Chip label={all ? 'Fewer' : `${industries.length - 13} more`} active={false} onPress={() => setAll(!all)} /> : null}
      </View>
      {cities.length > 2 ? <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: sp.sm }}>{cities.map((x) => <Chip key={x} label={x === 'All' ? 'All cities' : x} active={city === x} onPress={() => setCity(x)} />)}</View> : null}
      <ErrorText text={err || d.err || side.err} />
      {!d.list ? <Shimmer width="100%" height={200} radius={12} /> : shown.length === 0 ? <Empty title="No companies match" body="Try another filter, or register your own company." /> : (
        <Card style={{ gap: 0, paddingVertical: sp.sm }}>
          {shown.map((x, i) => {
            const on = follows.has(x.id);
            return <ListRow key={x.id} first={i === 0} lead={x.name} title={x.name} subtitle={[x.industry, x.city, away(x) !== null ? (away(x) === 0 ? 'in your city' : `${away(x)} km away`) : '', x.tagline].filter(Boolean).join(' · ')} onPress={() => router.push(`/company/${x.id}`)}
              right={<View style={{ flexDirection: 'row', gap: 6, alignItems: 'center' }}>{x.verified ? <Badge label="Verified" tone="blue" /> : null}<Button title={on ? 'Following' : 'Follow'} size="sm" kind={on ? 'secondary' : 'primary'} onPress={() => follow(x.id, on)} /></View>} />;
          })}
        </Card>
      )}
      {d.list?.length && !d.end ? <Button title="Show more companies" kind="secondary" busy={d.busy} onPress={d.more} /> : null}
    </Screen>
  );
}
