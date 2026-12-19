import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { Image, Text, View } from 'react-native';
import { Header } from '../../src/components/Header';
import { Button, Card, ErrorText, Loading, Screen, st } from '../../src/components/ui';
import { useUserId } from '../../src/lib/auth';
import { inr } from '../../src/lib/calc';
import { errorText, mediaUrl, supabase } from '../../src/lib/supabase';
import type { Company } from '../../src/lib/types';
import { c } from '../../src/theme';

function Row({ label, value }: { label: string; value?: string | null }) {
  if (!value) return null;
  return (
    <View style={{ gap: 2 }}>
      <Text style={{ color: c.muted, fontSize: 11, fontWeight: '600' }}>{label}</Text>
      <Text style={{ color: c.ink, lineHeight: 19.5 }}>{value}</Text>
    </View>
  );
}

export default function CompanyDetail() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const uid = useUserId();
  const [co, setCo] = useState<Company | null>(null);
  const [followers, setFollowers] = useState(0);
  const [following, setFollowing] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  useEffect(() => {
    (async () => {
      const [a, b, f] = await Promise.all([
        supabase.from('companies').select('*').eq('id', id).single(),
        supabase.rpc('company_follower_count', { cid: id }),
        supabase.from('follows').select('company_id').eq('company_id', id).eq('user_id', uid).maybeSingle(),
      ]);
      if (a.error) setErr(errorText(a.error));
      setCo(a.data as Company); setFollowers(Number(b.data ?? 0)); setFollowing(!!f.data);
    })();
  }, [id, uid]);

  async function toggle() {
    const { error } = following
      ? await supabase.from('follows').delete().eq('company_id', id).eq('user_id', uid)
      : await supabase.from('follows').insert({ company_id: id, user_id: uid });
    if (error) return setErr(errorText(error));
    setFollowing(!following); setFollowers((n) => n + (following ? -1 : 1));
  }

  if (!co) return <Screen header={<Header variant="inner" />}>{err ? <ErrorText text={err} /> : <Loading />}</Screen>;
  return (
    <Screen header={<Header variant="inner" />}>
      <View style={{ flexDirection: 'row', gap: 14, alignItems: 'center' }}>
        {co.logo_path ? <Image source={{ uri: mediaUrl(co.logo_path) }} style={{ width: 72, height: 72, borderRadius: 36 }} />
          : <View style={{ width: 72, height: 72, borderRadius: 36, backgroundColor: c.amethystDeep }} />}
        <View style={{ flex: 1 }}>
          <Text style={{ color: c.ink, fontSize: 20, fontWeight: '700' }}>{co.name}{co.verified ? '  ✓' : ''}</Text>
          {co.tagline ? <Text style={{ color: c.amethystBright }}>{co.tagline}</Text> : null}
          <Text style={{ color: c.muted, fontSize: 12 }}>{followers} follower{followers === 1 ? '' : 's'}{co.status !== 'approved' ? ` · ${co.status}` : ''}</Text>
        </View>
      </View>
      <View style={{ flexDirection: 'row', gap: 10 }}>
        <Button title={following ? 'Following' : 'Connect / Follow'} kind={following ? 'ghost' : 'primary'} onPress={toggle} style={{ flex: 1 }} />
        <Button title="Invest & Earn" kind="ghost" onPress={() => router.push(`/invest/${co.id}`)} style={{ flex: 1 }} />
      </View>
      <ErrorText text={err} />
      <Card>
        <Text style={st.h2}>About</Text>
        <Row label="What problem it solves" value={co.problem_solved} />
        <Row label="Description" value={co.description} />
        <Row label="Future ventures" value={co.future_ventures} />
      </Card>
      <Card>
        <Text style={st.h2}>Facts</Text>
        <Row label="Established" value={co.established_year ? String(co.established_year) : null} />
        <Row label="Location" value={co.location} />
        <Row label="Branches" value={co.branches?.length ? co.branches.join(', ') : null} />
        <Row label="Total revenue (as reported by the company)" value={co.total_revenue != null ? inr(Number(co.total_revenue)) : null} />
        <Row label="Last year's performance" value={co.last_year_performance} />
        <Row label="Share value and returns (company's own statement)" value={co.share_value_info} />
      </Card>
      <Card>
        <Text style={st.h2}>Contact</Text>
        <Row label="Email" value={co.contact_email} />
        <Row label="Phone" value={co.contact_phone} />
        <Row label="Website" value={co.website} />
      </Card>
      {co.short_description ? <Text style={{ color: c.muted, lineHeight: 19.5 }}>{co.short_description}</Text> : null}
      <Text style={{ color: c.muted, fontSize: 11 }}>Figures are provided by the company. DEDRO verifies identity, not financial performance. This is not investment advice.</Text>
    </Screen>
  );
}
