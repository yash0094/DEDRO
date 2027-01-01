import { useEffect, useState } from 'react';
import { Switch, Text, View } from 'react-native';
import { Header } from '../src/components/Header';
import { Pills } from '../src/components/kit';
import { Button, ErrorText, Field, Notice, PageTitle, Screen, Shimmer } from '../src/components/ui';
import { useAuth } from '../src/lib/auth';
import { INVESTOR_CATEGORIES } from '../src/lib/investorIdentity';
import { useWorkspaceReady } from '../src/lib/ready';
import { errorText, supabase } from '../src/lib/supabase';
import { useLoad } from '../src/lib/useLoad';
import { c, sp } from '../src/theme';

const num = (s: string) => (s.trim() === '' ? 0 : Number(s.replace(/[,\s₹]/g, '')));
/** Your investor profile. Hidden from everyone until you switch on "Visible to founders". */
export default function InvestorProfile() {
  const { uid } = useAuth();
  const ready = useWorkspaceReady() === true;
  const [f, setF] = useState({ category: '', bio: '', experience: '', credentials: '', thesis: '', sectors: '', stages: '', regions: '', min: '', max: '', visible: false });
  const [msg, setMsg] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const d = useLoad(async () => {
    const { data, error } = await supabase.from('investor_profiles').select('*').eq('user_id', uid).maybeSingle();
    if (error) throw error; return data;
  }, [uid]);
  useEffect(() => { const x = d.data; if (x) setF({ category: x.category ?? '', bio: x.bio ?? '', experience: x.experience ?? '', credentials: x.credentials ?? '', thesis: x.thesis, sectors: x.sectors, stages: x.stages, regions: x.regions, min: x.ticket_min ? String(Number(x.ticket_min)) : '', max: x.ticket_max ? String(Number(x.ticket_max)) : '', visible: x.visible }); }, [d.data]);
  const save = async () => {
    const mn = num(f.min), mx = num(f.max);
    if (!Number.isFinite(mn) || !Number.isFinite(mx) || mn < 0 || mx < 0) return setErr('Ticket sizes must be numbers, zero or more.');
    if (mx < mn) return setErr('The largest ticket cannot be below the smallest.');
    const { error } = await supabase.from('investor_profiles').upsert({ user_id: uid, ...(f.category ? { category: f.category } : {}), ...(ready ? { bio: f.bio.trim(), experience: f.experience.trim(), credentials: f.credentials.trim() } : {}), thesis: f.thesis.trim(), sectors: f.sectors.trim(), stages: f.stages.trim(), regions: f.regions.trim(), ticket_min: mn, ticket_max: mx, visible: f.visible, updated_at: new Date().toISOString() });
    if (error) { setMsg(null); return setErr(errorText(error)); }
    setErr(null); setMsg(f.visible ? 'Saved. Founders can now find you.' : 'Saved. Only you can see it.');
  };
  return (
    <Screen header={<Header variant="inner" />} withNav={false}>
      <PageTitle title="Investor profile" subtitle="What you look for" />
      {!d.data && !d.err ? <Shimmer width="100%" height={120} radius={12} /> : null}
      <Text style={{ color: c.muted, fontSize: 14, lineHeight: 20, fontWeight: '600' }}>Investor type</Text>
      <Pills value={f.category || null} onChange={(k) => setF({ ...f, category: k })} options={INVESTOR_CATEGORIES} />
      {ready ? <Field label="About you" hint="A short introduction founders will read." value={f.bio} onChangeText={(x) => setF({ ...f, bio: x })} multiline maxLength={600} /> : null}
      <Field label="Investment thesis" value={f.thesis} onChangeText={(x) => setF({ ...f, thesis: x })} multiline maxLength={1000} />
      <Field label="Sectors" hint="For example Climate, Fintech" value={f.sectors} onChangeText={(x) => setF({ ...f, sectors: x })} maxLength={200} />
      <Field label="Stages" hint="For example Pre-seed, Seed" value={f.stages} onChangeText={(x) => setF({ ...f, stages: x })} maxLength={100} />
      <Field label="Regions" value={f.regions} onChangeText={(x) => setF({ ...f, regions: x })} maxLength={100} />
      <Field label="Smallest ticket (₹)" value={f.min} onChangeText={(x) => setF({ ...f, min: x })} keyboardType="decimal-pad" />
      <Field label="Largest ticket (₹)" value={f.max} onChangeText={(x) => setF({ ...f, max: x })} keyboardType="decimal-pad" />
      {ready ? <Field label="Experience" hint="For example: 8 years in early-stage funds." value={f.experience} onChangeText={(x) => setF({ ...f, experience: x })} multiline maxLength={300} /> : null}
      {ready ? <Field label="Credentials" hint="Shown as written by you. DEDRO does not check it." value={f.credentials} onChangeText={(x) => setF({ ...f, credentials: x })} multiline maxLength={300} /> : null}
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: sp.md }}>
        <View style={{ flex: 1 }}><Text style={{ color: c.ink, fontWeight: '700' }}>Visible to founders</Text><Text style={{ color: c.faint, fontSize: 13.5, lineHeight: 20 }}>Off by default. When on, signed-in members can read this page of details and your name.</Text></View>
        <Switch value={f.visible} onValueChange={(v) => setF({ ...f, visible: v })} accessibilityLabel="Visible to founders" />
      </View>
      <ErrorText text={err ?? d.err} />
      {msg ? <Notice text={msg} /> : null}
      <Button title="Save profile" onPress={save} />
    </Screen>
  );
}
