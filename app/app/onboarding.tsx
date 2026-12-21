import { Redirect, router } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { Glyph } from '../src/components/icons';
import { KycForm } from '../src/components/KycForm';
import { LogoMark } from '../src/components/Logo';
import { Pills } from '../src/components/kit';
import { Button, Chip, ErrorText, Field, Notice, Screen } from '../src/components/ui';
import { useAuth } from '../src/lib/auth';
import { MODES, setMode, type Mode } from '../src/lib/mode';
import { errorText, supabase } from '../src/lib/supabase';
import { c, r, sp } from '../src/theme';

const INTERESTS = ['Jobs', 'Internships', 'Events', 'Learning', 'Networking', 'Startup ideas'];
const SECTORS = ['Fintech', 'Climate', 'Health', 'Edtech', 'SaaS', 'AI', 'Consumer', 'Mobility', 'Agritech', 'Other'];
const STAGES = ['Idea', 'Pre-seed', 'Seed', 'Series A', 'Growth'];
const TICKETS: [string, string, number, number][] = [['s', 'Under ₹1 lakh', 10000, 100000], ['m', '₹1 to 10 lakh', 100000, 1000000], ['l', '₹10 to 50 lakh', 1000000, 5000000], ['xl', '₹50 lakh or more', 5000000, 50000000]];
const CO_STAGES: [string, string][] = [['idea', 'Idea'], ['pre-seed', 'Pre-seed'], ['seed', 'Seed'], ['series-a', 'Series A'], ['growth', 'Growth'], ['operating', 'Running business']];
const toggle = (list: string[], x: string, max = 10) => (list.includes(x) ? list.filter((y) => y !== x) : list.length < max ? [...list, x] : list);

/** First sign-in: pick User, Investor or Founder, give only the details that role needs, then KYC (can be skipped). */
export default function Onboarding() {
  const { uid, profile, isGuest, refreshProfile } = useAuth();
  const started = useRef(!!profile?.account_type);
  const [step, setStep] = useState<'role' | 'details' | 'kyc'>('role');
  const [role, setRole] = useState<Mode | null>(null);
  const [f, setF] = useState({ name: profile?.full_name ?? '', city: profile?.location ?? '', interests: [] as string[], sectors: [] as string[], stages: [] as string[],
    ticket: 'm', visible: true, coName: '', coIndustry: 'Other', coStage: 'idea', coLine: '' });
  const [hasCompanies, setHasCompanies] = useState(0);
  const [companyMade, setCompanyMade] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  useEffect(() => { if (profile && !f.name) setF((o) => ({ ...o, name: profile.full_name, city: o.city || profile.location })); }, [profile]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (role !== 'founder' || !uid) return;
    supabase.from('companies').select('id', { count: 'exact', head: true }).eq('owner_id', uid).then(({ count }) => setHasCompanies(count ?? 0));
  }, [role, uid]);

  if (isGuest || started.current) return <Redirect href="/" />;

  const saveDetails = async () => {
    if (!role || !uid) return;
    if (f.name.trim().length < 2) return setErr('Enter your name.');
    if (role === 'founder' && !hasCompanies && !companyMade && f.coName.trim() && f.coName.trim().length < 2) return setErr('Company name needs at least 2 letters.');
    setBusy(true); setErr(null);
    try {
      if (role === 'investor') {
        const t = TICKETS.find((x) => x[0] === f.ticket)!;
        const { error } = await supabase.from('investor_profiles').upsert({ user_id: uid, sectors: f.sectors.join(', '), stages: f.stages.join(', '), ticket_min: t[2], ticket_max: t[3], visible: f.visible, updated_at: new Date().toISOString() });
        if (error) throw error;
      }
      if (role === 'founder' && !hasCompanies && !companyMade && f.coName.trim()) {
        const { error } = await supabase.from('companies').insert({ name: f.coName.trim(), industry: f.coIndustry, stage: f.coStage, tagline: f.coLine.trim(), city: f.city.trim().slice(0, 60) });
        if (error) throw error;
        setCompanyMade(true);
      }
      const { error } = await supabase.from('profiles').update({
        full_name: f.name.trim().slice(0, 80), location: f.city.trim().slice(0, 80), account_type: role,
        ...(role === 'user' && f.interests.length ? { open_to: f.interests } : {}),
      }).eq('id', uid);
      if (error) throw error;
      // Everyone starts as a Member. Choosing Investor or Founder switches that environment on (the call is skipped quietly until the database update is installed).
      if (role !== 'user') await supabase.rpc('activate_mode', { p_mode: role, p_category: '' });
      await refreshProfile(); // the new environment must be on the profile before it opens
      setMode(role);
      setStep('kyc');
    } catch (e) { setErr(errorText(e)); }
    setBusy(false);
  };
  const finish = async () => { await refreshProfile(); router.replace('/'); };

  const dots = ['role', 'details', 'kyc'].indexOf(step);
  return (
    <Screen withNav={false}>
      <View style={{ alignItems: 'center', gap: 8, marginTop: sp.md }}>
        <LogoMark size={44} />
        <Text style={{ color: c.amethystBright, fontSize: 10, letterSpacing: 2.4, fontWeight: '700' }}>THE INTEGRATED WORLD OF BUSINESS</Text>
        <View style={{ flexDirection: 'row', gap: 6, marginTop: 4 }} accessibilityLabel={`Step ${dots + 1} of 3`}>
          {[0, 1, 2].map((i) => <View key={i} style={{ width: i === dots ? 22 : 8, height: 8, borderRadius: 4, backgroundColor: i <= dots ? c.amethyst : c.active }} />)}
        </View>
      </View>

      {step === 'role' ? (<>
        <View style={{ gap: 4 }}>
          <Text accessibilityRole="header" style={{ color: c.ink, fontSize: 22, fontWeight: '800' }}>How will you use DEDRO?</Text>
          <Text style={{ color: c.muted, fontSize: 13.5 }}>Pick one. You can change it later in Settings › Account.</Text>
        </View>
        {MODES.map(([k, l, ds, ic]) => {
          const on = role === k;
          return (
            <Pressable key={k} onPress={() => setRole(k)} accessibilityRole="radio" accessibilityState={{ checked: on }} accessibilityLabel={`${l}. ${ds}`}
              style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: sp.md, padding: sp.lg, borderRadius: r.md, backgroundColor: on ? c.active : pressed ? c.elevated : c.surface })}>
              <View style={{ width: 48, height: 48, borderRadius: 14, backgroundColor: on ? c.amethyst : c.active, alignItems: 'center', justifyContent: 'center' }}>
                <Glyph name={ic} size={24} color={on ? c.obsidian : c.amethystBright} />
              </View>
              <View style={{ flex: 1, gap: 3 }}>
                <Text style={{ color: c.ink, fontSize: 17, fontWeight: '800' }}>{l}</Text>
                <Text style={{ color: c.muted, fontSize: 13, lineHeight: 18 }}>{ds}</Text>
              </View>
              <View style={{ width: 22, height: 22, borderRadius: 11, backgroundColor: on ? c.amethyst : c.input, alignItems: 'center', justifyContent: 'center' }}>
                {on ? <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: c.obsidian }} /> : null}
              </View>
            </Pressable>
          );
        })}
        <Button title="Continue" onPress={() => role && setStep('details')} disabled={!role} />
      </>) : null}

      {step === 'details' && role ? (<>
        <View style={{ gap: 4 }}>
          <Text accessibilityRole="header" style={{ color: c.ink, fontSize: 22, fontWeight: '800' }}>A few details</Text>
          <Text style={{ color: c.muted, fontSize: 13.5 }}>Only what {role === 'investor' ? 'an investor' : `a ${role}`} needs. You can change all of it later.</Text>
        </View>
        <Field label="Your name" value={f.name} onChangeText={(x) => setF({ ...f, name: x })} maxLength={80} autoComplete="name" />
        <Field label="City" value={f.city} onChangeText={(x) => setF({ ...f, city: x })} maxLength={60} placeholder="Bengaluru" />

        {role === 'user' ? (<>
          <Text style={{ color: c.muted, fontSize: 12.5, fontWeight: '600' }}>What are you here for?</Text>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: sp.sm }}>
            {INTERESTS.map((x) => <Chip key={x} label={x} active={f.interests.includes(x)} onPress={() => setF({ ...f, interests: toggle(f.interests, x, 6) })} />)}
          </View>
        </>) : null}

        {role === 'investor' ? (<>
          <Text style={{ color: c.muted, fontSize: 12.5, fontWeight: '600' }}>Sectors you like</Text>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: sp.sm }}>
            {SECTORS.map((x) => <Chip key={x} label={x} active={f.sectors.includes(x)} onPress={() => setF({ ...f, sectors: toggle(f.sectors, x) })} />)}
          </View>
          <Text style={{ color: c.muted, fontSize: 12.5, fontWeight: '600' }}>Stages</Text>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: sp.sm }}>
            {STAGES.map((x) => <Chip key={x} label={x} active={f.stages.includes(x)} onPress={() => setF({ ...f, stages: toggle(f.stages, x) })} />)}
          </View>
          <Text style={{ color: c.muted, fontSize: 12.5, fontWeight: '600' }}>Usual ticket size</Text>
          <Pills value={f.ticket} onChange={(t) => setF({ ...f, ticket: t })} options={TICKETS.map(([k, l]) => [k, l] as [string, string])} />
          <Chip label={f.visible ? 'Founders can find me ✓' : 'Hidden from founders'} active={f.visible} onPress={() => setF({ ...f, visible: !f.visible })} />
        </>) : null}

        {role === 'founder' ? (hasCompanies || companyMade ? (
          <Notice text={companyMade ? 'Your company is saved and waiting for admin approval.' : `You already have ${hasCompanies} compan${hasCompanies === 1 ? 'y' : 'ies'}. Manage them from Business.`} />
        ) : (<>
          <Text style={{ color: c.ink, fontSize: 15, fontWeight: '700', marginTop: sp.sm }}>Your company <Text style={{ color: c.faint, fontWeight: '500', fontSize: 13 }}>(optional, add later if you like)</Text></Text>
          <Field label="Company name" value={f.coName} onChangeText={(x) => setF({ ...f, coName: x })} maxLength={80} />
          {f.coName.trim() ? (<>
            <Text style={{ color: c.muted, fontSize: 12.5, fontWeight: '600' }}>Industry</Text>
            <Pills value={f.coIndustry} onChange={(x) => setF({ ...f, coIndustry: x })} options={SECTORS.map((x) => [x, x] as [string, string])} />
            <Text style={{ color: c.muted, fontSize: 12.5, fontWeight: '600' }}>Stage</Text>
            <Pills value={f.coStage} onChange={(x) => setF({ ...f, coStage: x })} options={CO_STAGES} />
            <Field label="One line about it (optional)" value={f.coLine} onChangeText={(x) => setF({ ...f, coLine: x })} maxLength={140} placeholder="What you do, for whom" />
            <Text style={{ color: c.faint, fontSize: 12 }}>A DEDRO admin approves new companies before others can see them.</Text>
          </>) : null}
        </>)) : null}

        <ErrorText text={err} />
        <Button title="Save and continue" onPress={saveDetails} busy={busy} />
        <Button title="Back" kind="secondary" onPress={() => { setErr(null); setStep('role'); }} />
      </>) : null}

      {step === 'kyc' ? (<>
        <View style={{ gap: 4 }}>
          <Text accessibilityRole="header" style={{ color: c.ink, fontSize: 22, fontWeight: '800' }}>Verify your identity</Text>
          <Text style={{ color: c.muted, fontSize: 13.5, lineHeight: 19 }}>Recommended{role === 'investor' || role === 'founder' ? ` for ${role}s` : ''}. Verified people get a KYC badge, so others know they are real. Takes a minute.</Text>
        </View>
        <KycForm onDone={finish} skip={finish} />
      </>) : null}
    </Screen>
  );
}
