import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { Pressable, Switch, Text, View } from 'react-native';
import { Header } from '../src/components/Header';
import { Glyph } from '../src/components/icons';
import { ModeSheet } from '../src/components/ModeSheet';
import { activeModes, MODES, useMode } from '../src/lib/mode';
import { Avatar } from '../src/components/kit';
import { Badge, Button, Card, Chip, ErrorText, Field, ListRow, Notice, PageTitle, Screen, SectionHeader } from '../src/components/ui';
import { useAuth } from '../src/lib/auth';
import { errorText, supabase } from '../src/lib/supabase';
import { pickImage } from '../src/lib/upload';
import { rows, useLoad } from '../src/lib/useLoad';
import { c, sp } from '../src/theme';

const list = (s: string, max: number) => s.split(',').map((x) => x.trim()).filter(Boolean).slice(0, max);

/** Account: everything on your profile. The database checks every field (lengths, link formats). */
export default function Settings() {
  const { uid, profile, refreshProfile } = useAuth();
  const mode = useMode();
  const [picker, setPicker] = useState(false);
  const [f, setF] = useState({ full_name: '', username: '', headline: '', bio: '', location: '', website: '', linkedin: '', x_handle: '', skills: '', open_to: '' });
  const [img, setImg] = useState<{ avatar_path: string | null; cover_path: string | null }>({ avatar_path: null, cover_path: null });
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [e, setE] = useState({ title: '', org: '', started: '', ended: '', description: '' });
  const [kind, setKind] = useState<'work' | 'education'>('work');
  const exp = useLoad(async () => rows(await supabase.from('experiences').select('*').eq('user_id', uid).order('created_at', { ascending: false })) as { id: string; title: string; org: string; started: string; ended: string; kind?: string }[], [uid]);

  useEffect(() => {
    if (!profile) return;
    setF({ full_name: profile.full_name, username: profile.username ?? '', headline: profile.headline, bio: profile.bio, location: profile.location, website: profile.website,
      linkedin: profile.linkedin, x_handle: profile.x_handle, skills: profile.skills.join(', '), open_to: profile.open_to.join(', ') });
    setImg({ avatar_path: profile.avatar_path, cover_path: profile.cover_path });
  }, [profile]);
  // Profile visibility: saved the moment the switch moves, so the profile changes immediately. Off by default.
  const [showInv, setShowInv] = useState(false);
  const [invBusy, setInvBusy] = useState(false);
  useEffect(() => { setShowInv(!!profile?.show_investor_count); }, [profile?.show_investor_count]);
  async function flipInvestors(on: boolean) {
    setErr(null); setInvBusy(true); setShowInv(on);
    const { error } = await supabase.from('profiles').update({ show_investor_count: on }).eq('id', uid);
    setInvBusy(false);
    if (error) { setShowInv(!on); return setErr(errorText(error)); }
    refreshProfile();
  }
  const [pers, setPers] = useState(false);
  useEffect(() => { setPers(!!profile?.feed_personalise); }, [profile?.feed_personalise]);
  async function flipPersonalise(on: boolean) {
    setErr(null); setPers(on);
    const { error } = await supabase.from('profiles').update({ feed_personalise: on }).eq('id', uid);
    if (error) { setPers(!on); return setErr(errorText(error)); }
    refreshProfile();
  }
  const set = (k: keyof typeof f) => (v: string) => setF({ ...f, [k]: v });

  async function save() {
    setErr(null); setMsg(null);
    const username = f.username.trim().toLowerCase() || null;
    if (username && !/^[a-z0-9_.]{3,30}$/.test(username)) return setErr('Username: 3 to 30 lowercase letters, numbers, _ or .');
    const site = f.website.trim(), li = f.linkedin.trim();
    if (site && !/^https:\/\//.test(site)) return setErr('Website must start with https://');
    if (li && !/^https:\/\/([a-z]{2,3}\.)?linkedin\.com\//.test(li)) return setErr('LinkedIn must be a https://linkedin.com/... link.');
    setBusy(true);
    const { error } = await supabase.from('profiles').update({
      full_name: f.full_name.trim(), username, headline: f.headline.trim(), bio: f.bio.trim(), location: f.location.trim(), website: site, linkedin: li,
      x_handle: f.x_handle.trim().replace(/^@/, ''), skills: list(f.skills, 20), open_to: list(f.open_to, 6), ...img,
    }).eq('id', uid);
    setBusy(false);
    if (error) return setErr(errorText(error));
    setMsg('Saved.'); refreshProfile();
  }
  async function upload(k: 'avatar_path' | 'cover_path') {
    try { const p = await pickImage(uid, k === 'avatar_path' ? [1, 1] : [3, 1]); if (p) setImg({ ...img, [k]: p }); } catch (x) { setErr(errorText(x)); }
  }
  async function addExp() {
    let { error } = await supabase.from('experiences').insert({ ...e, kind });
    if (error && /kind/.test(error.message)) ({ error } = await supabase.from('experiences').insert(e));      // before database update 0015
    if (error) return setErr(errorText(error));
    setE({ title: '', org: '', started: '', ended: '', description: '' }); exp.reload();
  }

  return (
    <Screen header={<Header variant="inner" />} withNav={false}>
      <ErrorText text={exp.err} />
      <PageTitle title="Account" subtitle="Your profile details. Saved to your account." />
      <Card style={{ gap: sp.sm }}>
        <SectionHeader title="Environment" caption="Member, Investor and Founder live on one account. Switching never signs you out." />
        {MODES.map(([k, l, ds, ic]) => {
          const on = activeModes(profile).includes(k);
          return (
            <Pressable key={k} onPress={() => setPicker(true)} accessibilityRole="button" accessibilityLabel={`${l}. ${ds}. ${mode === k ? 'Open now' : on ? 'Switched on' : 'Not switched on yet'}`}
              style={{ flexDirection: 'row', alignItems: 'center', gap: sp.md, padding: sp.md, borderRadius: 12, backgroundColor: mode === k ? c.active : c.input }}>
              <Glyph name={ic} size={20} color={mode === k ? c.amethystBright : c.faint} />
              <View style={{ flex: 1 }}><Text style={{ color: c.ink, fontWeight: '700' }}>{l}{mode === k ? '  ✓' : ''}</Text><Text style={{ color: c.faint, fontSize: 12 }}>{ds}</Text></View>
              <Badge label={mode === k ? 'Open now' : on ? 'On' : 'Not on yet'} tone={mode === k ? 'blue' : 'neutral'} />
            </Pressable>
          );
        })}
        <Button title="Switch environment" kind="secondary" onPress={() => setPicker(true)} />
        <ModeSheet open={picker} onClose={() => setPicker(false)} />
      </Card>
      <Card style={{ gap: sp.md }}>
        <SectionHeader title="Photos" />
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: sp.md }}>
          <Avatar name={f.full_name} path={img.avatar_path} size={64} />
          <View style={{ flex: 1, gap: sp.sm }}>
            <Button title={img.avatar_path ? 'Change photo' : 'Add photo'} size="sm" kind="secondary" onPress={() => upload('avatar_path')} />
            <Button title={img.cover_path ? 'Change cover' : 'Add cover'} size="sm" kind="secondary" onPress={() => upload('cover_path')} />
          </View>
        </View>
      </Card>
      <Card style={{ gap: sp.md }}>
        <SectionHeader title="About you" />
        <Field label="Full name" value={f.full_name} onChangeText={set('full_name')} maxLength={80} />
        <Field label="Username" value={f.username} onChangeText={set('username')} autoCapitalize="none" hint="People send you demo money and find you with this." />
        <Field label="Headline" value={f.headline} onChangeText={set('headline')} maxLength={140} placeholder="e.g. Founder, Orbit Mobility. Angel investor." />
        <Field label="About" value={f.bio} onChangeText={set('bio')} multiline maxLength={600} />
        <Field label="Location" value={f.location} onChangeText={set('location')} maxLength={80} placeholder="e.g. Bengaluru, India" />
        <Field label="Skills (comma separated, up to 20)" value={f.skills} onChangeText={set('skills')} placeholder="Product, Fundraising, SQL" />
        <Field label="Open to (comma separated, up to 6)" value={f.open_to} onChangeText={set('open_to')} placeholder="Angel investing, Advisory roles, Hiring" />
      </Card>
      <Card style={{ gap: sp.md }}>
        <SectionHeader title="Links" />
        <Field label="Website" value={f.website} onChangeText={set('website')} autoCapitalize="none" placeholder="https://" />
        <Field label="LinkedIn" value={f.linkedin} onChangeText={set('linkedin')} autoCapitalize="none" placeholder="https://www.linkedin.com/in/…" />
        <Field label="X handle" value={f.x_handle} onChangeText={set('x_handle')} autoCapitalize="none" placeholder="yourhandle" />
      </Card>
      <ErrorText text={err} />
      {msg ? <Text style={{ color: c.gain, fontWeight: '700' }}>{msg}</Text> : null}
      <Button title="Save profile" busy={busy} onPress={save} />

      <Card style={{ gap: sp.sm }}>
        <SectionHeader title="Profile visibility" caption="You decide who can see how many companies you have invested in. Only the number can ever be shown, never which companies or how much." />
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: sp.md }}>
          <View style={{ flex: 1 }}>
            <Text style={{ color: c.ink, fontWeight: '700' }}>Show investment count on public profile</Text>
            <Text style={{ color: c.faint, fontSize: 12.5 }}>{showInv ? 'On: everyone who opens your profile sees Investors.' : 'Off: only you see Investors. Other people do not see the number or the label.'}</Text>
          </View>
          <Switch value={showInv} disabled={invBusy} onValueChange={flipInvestors} trackColor={{ true: c.amethyst, false: c.active }} accessibilityLabel="Show investment count on public profile" />
        </View>
      </Card>

      <Card style={{ gap: sp.sm }}>
        <SectionHeader title="Your feed" caption="Your feed always uses what you follow, like and save. You can also let it use which videos you watch." />
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: sp.md }}>
          <View style={{ flex: 1 }}>
            <Text style={{ color: c.ink, fontWeight: '700' }}>Personalise from my watching</Text>
            <Text style={{ color: c.faint, fontSize: 12.5 }}>{pers ? 'On: watch time is kept for 90 days and used to rank your feed.' : 'Off: watch time is not stored. Only a view is counted.'}</Text>
          </View>
          <Switch value={pers} onValueChange={flipPersonalise} trackColor={{ true: c.amethyst, false: c.active }} accessibilityLabel="Personalise my feed from my watching" />
        </View>
        <Button title="My posts and analytics" kind="secondary" onPress={() => router.push('/creator')} />
      </Card>

      <Card style={{ gap: sp.md }}>
        <SectionHeader title="Work and education" />
        {(exp.data ?? []).map((x, i) => (
          <ListRow key={x.id} first={i === 0} title={x.title} subtitle={`${x.kind === 'education' ? 'Education · ' : ''}${x.org}${x.started ? ' · ' + x.started + ' to ' + (x.ended || 'Present') : ''}`}
            right={<Text onPress={async () => { const { error } = await supabase.from('experiences').delete().eq('id', x.id); if (error) setErr(errorText(error)); exp.reload(); }} style={{ color: c.faint, paddingLeft: 8 }} accessibilityRole="button" accessibilityLabel={`Remove ${x.title}`}>✕</Text>} />
        ))}
        <View style={{ flexDirection: 'row', gap: sp.sm }}><Chip label="Work" active={kind === 'work'} onPress={() => setKind('work')} /><Chip label="Education" active={kind === 'education'} onPress={() => setKind('education')} /></View>
        <Field label={kind === 'work' ? 'Role' : 'Degree or course'} value={e.title} onChangeText={(v) => setE({ ...e, title: v })} maxLength={80} />
        <Field label={kind === 'work' ? 'Organisation' : 'School or college'} value={e.org} onChangeText={(v) => setE({ ...e, org: v })} maxLength={80} />
        <View style={{ flexDirection: 'row', gap: sp.sm }}>
          <View style={{ flex: 1 }}><Field label="From" value={e.started} onChangeText={(v) => setE({ ...e, started: v })} placeholder="2025" maxLength={20} /></View>
          <View style={{ flex: 1 }}><Field label="To" value={e.ended} onChangeText={(v) => setE({ ...e, ended: v })} placeholder="Present" maxLength={20} /></View>
        </View>
        <Field label="What you did (optional)" value={e.description} onChangeText={(v) => setE({ ...e, description: v })} multiline maxLength={500} />
        <Button title={kind === 'work' ? 'Add experience' : 'Add education'} kind="secondary" disabled={e.title.trim().length < 2 || e.org.trim().length < 2} onPress={addExp} />
      </Card>
      <Notice text={`Plan: ${profile?.plan ?? 'free'}. Change it in Membership.`} />
      <Badge label={profile?.role === 'admin' ? 'Admin account' : profile?.role === 'moderator' ? 'Moderator account' : 'Standard account'} />
    </Screen>
  );
}
