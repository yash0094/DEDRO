import { router } from 'expo-router';
import { useState } from 'react';
import { Linking, Pressable, Share, Text, View } from 'react-native';
import { useAuth, type Profile } from '../lib/auth';
import { CONNECT_LABEL, investorsShown, short, tabsFor, type ConnectState, type GridTab } from '../lib/credo';
import { errorText, supabase } from '../lib/supabase';
import { pickImage } from '../lib/upload';
import { c, r, sp } from '../theme';
import { ago, Avatar, Sheet } from './kit';
import { Glyph } from './icons';
import { Highlights } from './Highlights';
import { ProfileGrid } from './ProfileGrid';
import { Badge, Button, Chip, ErrorText, ListRow, Segmented } from './ui';

export type Experience = { id: string; title: string; org: string; started: string; ended: string; description: string; kind?: string };
/** investors is null when the owner keeps it private (the server returns null), so the tile is not drawn at all. */
export type ProfileStats = { posts: number; network: number; connected: number; reputation: number; investors: number | null };

function Stat({ label, value, onPress, sub }: { label: string; value: string; onPress?: () => void; sub?: string }) {
  return (
    <Pressable onPress={onPress} disabled={!onPress} accessibilityRole={onPress ? 'button' : 'text'} accessibilityLabel={`${label}: ${value}`} style={{ flex: 1, alignItems: 'center', gap: 2, minWidth: 64 }}>
      <Text style={{ color: c.ink, fontSize: 19, fontWeight: '800', fontVariant: ['tabular-nums'] }}>{value}</Text>
      <Text style={{ color: c.faint, fontSize: 10.5, fontWeight: '800', letterSpacing: 1.1 }}>{label}</Text>
      {sub ? <Text style={{ color: c.faint, fontSize: 10 }}>{sub}</Text> : null}
    </Pressable>
  );
}

/** CREDO: the profile page, for your own profile (with Your view / Public view) and for other people. */
export function ProfileView({ p, exp, stats, own, connect, onConnect, activity, onChanged }: {
  p: Profile; exp: Experience[]; stats: ProfileStats; own: boolean;
  connect?: { state: ConnectState; busy?: boolean }; onConnect?: () => void;
  activity?: { id: string; title: string; created_at: string }[]; onChanged: () => void;
}) {
  const { uid, refreshProfile } = useAuth();
  const [pub, setPub] = useState(!own);
  const [tab, setTab] = useState<GridTab>('posts');
  const [about, setAbout] = useState(false);
  const [photo, setPhoto] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const mine = own && !pub;
  const tabs = tabsFor(own, pub);
  const active = tabs.some((t) => t[0] === tab) ? tab : 'posts';
  const investors = investorsShown(stats.investors, { own, publicView: pub, enabled: !!p.show_investor_count });
  const url = `https://dedro.onrender.com`;
  const share = () => Share.share({ message: `${p.full_name} on DEDRO${p.username ? ' (@' + p.username + ')' : ''}: ${url}` }).catch(() => {});

  async function setAvatar(path: string | null) {
    setErr(null);
    const { error } = await supabase.from('profiles').update({ avatar_path: path }).eq('id', uid);
    if (error) return setErr(errorText(error));
    await refreshProfile(); setPhoto(false); onChanged();
  }
  async function change() { try { const path = await pickImage(uid, [1, 1]); if (path) await setAvatar(path); } catch (e) { setErr(errorText(e)); } }

  const checks: [string, boolean][] = [['Profile photo', !!p.avatar_path], ['Designation', !!p.headline], ['Bio', !!p.bio], ['Location', !!p.location], ['A link', !!(p.website || p.linkedin || p.x_handle)], ['Three skills', p.skills.length >= 3], ['Experience', exp.length > 0]];
  const strength = Math.round((checks.filter((x) => x[1]).length / checks.length) * 100);
  const badges = [['First post', stats.posts > 0, 'Shared something'], ['Connector', stats.connected >= 5, '5 connections'], ['Complete profile', strength === 100, 'Every field filled'], ['Rising voice', stats.reputation >= 100, '100 reputation']] as const;
  const cs = connect?.state ?? 'connect';

  return (
    <>
      <View style={{ gap: sp.md }}>
        <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: sp.lg }}>
          <Pressable onPress={mine ? () => { setErr(null); setPhoto(true); } : undefined} disabled={!mine} accessibilityRole={mine ? 'button' : 'image'} accessibilityLabel={mine ? 'Change profile photo' : `${p.full_name} profile photo`}>
            <View style={{ borderRadius: 48, borderWidth: 2, borderColor: c.amethyst, padding: 2 }}><Avatar name={p.full_name} path={p.avatar_path} size={84} /></View>
          </Pressable>
          <View style={{ flex: 1, gap: 3, paddingTop: 4 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
              <Text accessibilityRole="header" style={{ color: c.ink, fontSize: 22, fontWeight: '800', letterSpacing: -0.3, flexShrink: 1 }}>{p.full_name || 'New member'}</Text>
              {p.kyc_verified ? <Badge label="KYC verified" tone="gain" /> : null}
            </View>
            {p.username ? <Text style={{ color: c.faint, fontSize: 13 }}>@{p.username}</Text> : null}
            {p.headline ? <Text style={{ color: c.muted, fontSize: 14 }}>{p.headline}</Text> : null}
          </View>
          {mine ? (
            <Pressable onPress={() => router.push('/settings')} hitSlop={8} accessibilityRole="button" accessibilityLabel="Settings" style={{ padding: 6 }}><Glyph name="gear" size={22} color={c.muted} /></Pressable>
          ) : null}
        </View>

        {p.bio ? <Text style={{ color: c.ink, fontSize: 14.5, lineHeight: 21 }}>{p.bio}</Text> : mine ? <Text style={{ color: c.faint }}>Add a short bio in Edit profile.</Text> : null}
        {p.location ? <Text style={{ color: c.faint, fontSize: 12.5 }}>{p.location}</Text> : null}
        <View style={{ flexDirection: 'row', gap: sp.sm, flexWrap: 'wrap' }}>
          {p.website ? <Chip label={`↗ ${p.website.replace(/^https?:\/\//, '')}`} onPress={() => Linking.openURL(p.website).catch(() => {})} /> : null}
          {p.linkedin ? <Chip label="↗ LinkedIn" onPress={() => Linking.openURL(p.linkedin).catch(() => {})} /> : null}
          {p.x_handle ? <Chip label={`↗ X @${p.x_handle}`} onPress={() => Linking.openURL(`https://x.com/${p.x_handle}`).catch(() => {})} /> : null}
        </View>

        <View style={{ flexDirection: 'row', backgroundColor: c.surface, borderRadius: r.md, paddingVertical: sp.md }}>
          <Stat label="POSTS" value={short(stats.posts)} />
          <Stat label="NETWORK" value={short(stats.network)} onPress={mine ? () => router.push('/network') : undefined} />
          <Stat label="CONNECTED" value={short(stats.connected)} onPress={mine ? () => router.push('/network') : undefined} />
          {investors !== null ? <Stat label="INVESTORS" value={short(investors)} sub={mine ? (p.show_investor_count ? 'Public' : 'Only you') : undefined} /> : null}
        </View>

        {own ? <Segmented value={pub ? 'public' : 'mine'} onChange={(v) => setPub(v === 'public')} options={[['mine', 'Your view'], ['public', 'Public view']]} /> : null}
        <View style={{ flexDirection: 'row', gap: sp.sm }}>
          {own ? <Button title="EDIT PROFILE" size="sm" onPress={() => router.push('/settings')} style={{ flex: 1 }} />
            : <Button title={CONNECT_LABEL[cs].toUpperCase()} size="sm" kind={cs === 'connect' || cs === 'incoming' ? 'primary' : 'secondary'} busy={connect?.busy} disabled={cs === 'pending' || cs === 'connected' || cs === 'declined'} onPress={() => onConnect?.()} style={{ flex: 1 }} />}
          {!own ? <Button title="MESSAGE" size="sm" kind="secondary" onPress={() => router.push(`/messages/${p.id}`)} style={{ flex: 1 }} /> : null}
          <Button title="SHARE" size="sm" kind="secondary" onPress={share} style={{ flex: 1 }} />
        </View>
        <ErrorText text={err} />
      </View>

      <Highlights userId={p.id} own={mine} uid={uid} />

      <View style={{ flexDirection: 'row', borderBottomWidth: 1, borderBottomColor: c.lineSubtle }}>
        {tabs.map(([k, l]) => (
          <Pressable key={k} onPress={() => setTab(k)} accessibilityRole="tab" accessibilityState={{ selected: active === k }} style={{ flex: 1, alignItems: 'center', paddingVertical: 12, borderBottomWidth: 2, borderBottomColor: active === k ? c.amethyst : 'transparent' }}>
            <Text style={{ color: active === k ? c.ink : c.faint, fontWeight: '800', fontSize: 12, letterSpacing: 1.1 }}>{l}</Text>
          </Pressable>
        ))}
      </View>
      <ProfileGrid userId={p.id} tab={active} own={mine} />
      <Pressable onPress={() => setAbout(true)} accessibilityRole="button" style={{ alignSelf: 'center', padding: sp.sm }}><Text style={{ color: c.amethystBright, fontWeight: '700' }}>About, experience and achievements</Text></Pressable>

      <Sheet open={photo} onClose={() => setPhoto(false)} title="Profile photo">
        <Button title={p.avatar_path ? 'Replace photo' : 'Upload photo'} onPress={change} />
        {p.avatar_path ? <Button title="Remove photo" kind="danger" onPress={() => setAvatar(null)} /> : null}
        <ErrorText text={err} />
      </Sheet>

      <Sheet open={about} onClose={() => setAbout(false)} title="About" subtitle={p.full_name}>
        {p.open_to.length ? <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, alignItems: 'center' }}><Text style={{ color: c.faint, fontSize: 12.5 }}>Open to</Text>{p.open_to.map((x) => <Badge key={x} label={x} tone="blue" />)}</View> : null}
        {p.skills.length ? <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, alignItems: 'center' }}><Text style={{ color: c.faint, fontSize: 12.5 }}>Skills</Text>{p.skills.map((x) => <Badge key={x} label={x} />)}</View> : null}
        {([['EXPERIENCE', exp.filter((e) => e.kind !== 'education')], ['EDUCATION', exp.filter((e) => e.kind === 'education')]] as const).map(([t, l]) => (t === 'EDUCATION' && !l.length ? null : (
          <View key={t} style={{ gap: sp.sm }}>
            <Text style={{ color: c.faint, fontSize: 12, fontWeight: '800', letterSpacing: 1 }}>{t}</Text>
            {l.length === 0 ? <Text style={{ color: c.faint }}>No experience added.</Text> : l.map((e, i) => <ListRow key={e.id} first={i === 0} lead={e.org} title={e.title} subtitle={`${e.org}${e.started ? ' · ' + e.started + ' to ' + (e.ended || 'Present') : ''}${e.description ? '\n' + e.description : ''}`} />)}
          </View>)))}
        <Text style={{ color: c.faint, fontSize: 12, fontWeight: '800', letterSpacing: 1 }}>ACHIEVEMENTS</Text>
        {badges.map(([t, on, d], i) => <ListRow key={t} first={i === 0} title={t} subtitle={d} right={<Badge label={on ? 'Earned' : 'Locked'} tone={on ? 'gain' : 'neutral'} />} />)}
        <Text style={{ color: c.faint, fontSize: 11.5 }}>Reputation {stats.reputation}: 10 per post, 5 per connection, 2 per reaction received.</Text>
        {mine && strength < 100 ? <Text style={{ color: c.muted, fontSize: 12.5 }}>Profile {strength}% complete. Missing: {checks.filter((x) => !x[1]).map((x) => x[0].toLowerCase()).join(', ')}.</Text> : null}
        {mine && (activity ?? []).length ? <><Text style={{ color: c.faint, fontSize: 12, fontWeight: '800', letterSpacing: 1 }}>RECENT ACTIVITY (ONLY YOU)</Text>{activity!.map((a, i) => <ListRow key={a.id} first={i === 0} title={a.title} subtitle={ago(a.created_at)} />)}</> : null}
      </Sheet>
    </>
  );
}
