import { router, useFocusEffect, useLocalSearchParams, type Href } from 'expo-router';
import { useEffect, useCallback, useState } from 'react';
import { Image, Linking, Pressable, Share, Text, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import { Badge, Button, Card, Empty, ListRow, Notice, Screen, SectionHeader, Segmented, StatTile } from '../../src/components/ui';
import { Header } from '../../src/components/Header';
import { useUserId } from '../../src/lib/auth';
import { mediaUrl, supabase } from '../../src/lib/supabase';
import type { Profile } from '../../src/lib/types';
import { PLATFORMS } from '../../src/lib/social';
import { c, r as rad, sp } from '../../src/theme';

type Tile = { key: string; path: string | null; label?: string; href: Href };

export default function ProfileTab() {
  const uid = useUserId();
  const [p, setP] = useState<Profile | null>(null);
  const [counts, setCounts] = useState({ posts: 0, following: 0, connections: 0 });
  const qp = useLocalSearchParams<{ tab?: string }>();
  const startTab = (['posts', 'activity', 'achievements'] as const).find((t) => t === qp.tab) ?? 'overview';
  const [tab, setTab] = useState<'overview' | 'posts' | 'activity' | 'achievements'>(startTab);
  useEffect(() => { setTab(startTab); }, [startTab]);
  const [posts, setPosts] = useState<Tile[]>([]);
  const [following, setFollowing] = useState<Tile[]>([]);
  const [kyc, setKyc] = useState<boolean | null>(null);

  useFocusEffect(useCallback(() => {
    (async () => {
      const [prof, fol, con, myPosts] = await Promise.all([
        supabase.from('profiles').select('*').eq('id', uid).single(),
        supabase.from('follows').select('company:companies(id,name,logo_path)').eq('user_id', uid),
        supabase.from('connections').select('*', { count: 'exact', head: true }).eq('status', 'accepted'),
        supabase.from('posts').select('id,image_path,company_id').eq('author_id', uid).order('created_at', { ascending: false }).limit(60),
      ]);
      setP(prof.data as Profile);
      const f = ((fol.data ?? []) as unknown as { company: { id: string; name: string; logo_path: string | null } | null }[])
        .filter((x) => x.company)
        .map((x) => ({ key: x.company!.id, path: x.company!.logo_path, label: x.company!.name, href: `/company/${x.company!.id}` as Href }));
      setFollowing(f);
      const pl = (myPosts.data ?? []).map((x) => ({ key: x.id, path: x.image_path, href: `/company/${x.company_id}` as Href }));
      setPosts(pl);
      setCounts({ posts: pl.length, following: f.length, connections: con.count ?? 0 });
      const w = await supabase.rpc('wallet_status');
      setKyc((w.data as { kyc?: string } | null)?.kyc === 'verified');
    })();
  }, [uid]));

  const tiles = posts;
  const avatar = 88;
  const [pub, setPub] = useState(false);
  const share = () => { Share.share({ message: `${p?.full_name || 'Me'} on DEDRO: https://dedro.onrender.com` }).catch(() => {}); };
  const links = PLATFORMS.filter((pl) => p?.social_links?.[pl.key]);
  const checks: [string, boolean, string][] = [
    ['Add a profile photo', !!p?.avatar_path, '/edit-profile'],
    ['Choose a username', !!p?.username, '/edit-profile'],
    ['Write a headline', !!p?.headline, '/edit-profile'],
    ['Write a short bio', !!p?.bio, '/edit-profile'],
    ['Add LinkedIn or X', !!(p?.social_links?.linkedin || p?.social_links?.x), '/edit-profile'],
    ['Complete demo KYC in the wallet', !!kyc, '/portfolio?view=wallet'],
  ];
  const done = checks.filter((x) => x[1]).length;
  const strength = Math.round((done / checks.length) * 100);
  const badges = [
    { on: counts.posts > 0, t: 'First post', d: 'Shared something on DEDRO' },
    { on: counts.connections > 0, t: 'Connected', d: 'Made a first connection' },
    { on: counts.following >= 5, t: 'Explorer', d: 'Following 5 or more companies' },
    { on: strength === 100, t: 'Complete profile', d: 'Every checklist item done' },
  ];

  return (
    <Screen header={<Header variant="inner" />}>
      {/* Identity card */}
      <View style={{ backgroundColor: c.surface, borderRadius: rad.md, borderWidth: 1, borderColor: c.lineSubtle, overflow: 'hidden' }}>
        <View style={{ height: 104, backgroundColor: c.midnight, borderBottomWidth: 1, borderBottomColor: c.lineSubtle }}>
          <Svg width="100%" height="104" viewBox="0 0 400 104" preserveAspectRatio="none">
            {[18, 36, 54, 72, 90].map((y) => <Path key={y} d={`M0 ${y} H400`} stroke={c.lineSubtle} strokeWidth={1} />)}
            <Path d="M0 84 L60 70 L110 76 L170 52 L230 58 L290 34 L340 40 L400 18" stroke={c.amethyst} strokeWidth={2} fill="none" opacity={0.75} />
          </Svg>
          <View style={{ position: 'absolute', right: 12, top: 12, flexDirection: 'row', gap: 8 }}>
            <Pressable onPress={() => router.push('/premium')} accessibilityLabel="Membership" hitSlop={8} style={st2.iconBtn}>
              <Svg width={16} height={16} viewBox="0 0 24 24" fill={c.amethystBright}><Path d="M3 8l4.5 4L12 5l4.5 7L21 8l-2 11H5L3 8z" /></Svg>
            </Pressable>
            <Pressable onPress={() => router.push('/menu')} accessibilityLabel="Settings" hitSlop={8} style={st2.iconBtn}>
              <Svg width={18} height={18} viewBox="0 0 24 24" fill="none" stroke={c.ink} strokeWidth={2} strokeLinecap="round"><Path d="M4 7h16M4 12h16M4 17h16" /></Svg>
            </Pressable>
          </View>
        </View>
        <View style={{ padding: sp.lg, gap: sp.md }}>
          <View style={{ flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between', marginTop: -60 }}>
            <Pressable onPress={() => router.push('/edit-profile')} accessibilityLabel="Change profile photo">
              {p?.avatar_path
                ? <Image source={{ uri: mediaUrl(p.avatar_path) }} style={{ width: avatar, height: avatar, borderRadius: rad.lg, borderWidth: 3, borderColor: c.surface }} />
                : <View style={{ width: avatar, height: avatar, borderRadius: rad.lg, backgroundColor: c.active, borderWidth: 3, borderColor: c.surface, alignItems: 'center', justifyContent: 'center' }}>
                    <Text style={{ color: c.ice, fontSize: 30, fontWeight: '800' }}>{(p?.full_name || '?').split(' ').map((w) => w[0]).join('').slice(0, 2).toUpperCase()}</Text>
                  </View>}
            </Pressable>
          </View>

          <View style={{ gap: 4 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
              <Text style={{ color: c.ink, fontSize: 24, fontWeight: '800', letterSpacing: -0.4 }}>{p?.full_name || 'Your name'}</Text>
              <Badge label={p?.is_premium ? 'Premium' : 'Member'} tone="blue" />
            </View>
            <Text style={{ color: c.faint, fontSize: 13 }}>{p?.username ? `@${p.username}` : 'No username yet'}</Text>
            {p?.headline ? <Text style={{ color: c.muted, fontSize: 14.5, lineHeight: 20 }}>{p.headline}</Text> : null}
          </View>

          {links.length ? (
            <View style={{ flexDirection: 'row', gap: sp.sm, flexWrap: 'wrap' }}>
              {links.map((pl) => (
                <Pressable key={pl.key} accessibilityRole="link" accessibilityLabel={`Open ${pl.label}`}
                  onPress={() => { const u = p?.social_links?.[pl.key]; if (u && pl.pattern.test(u)) Linking.openURL(u).catch(() => {}); }}
                  style={({ pressed }) => ({ borderRadius: rad.sm, paddingHorizontal: 10, paddingVertical: 6, backgroundColor: pressed ? c.elevated : c.input, borderWidth: 1, borderColor: c.line })}>
                  <Text style={{ color: c.amethystBright, fontWeight: '700', fontSize: 12.5 }}>{pl.label} ↗</Text>
                </Pressable>
              ))}
            </View>
          ) : null}

          <Segmented value={pub ? 'public' : 'mine'} onChange={(v) => setPub(v === 'public')} options={[['mine', 'Your view'], ['public', 'Public view']]} />

          {!pub ? (
            <View style={{ flexDirection: 'row', gap: sp.sm }}>
              <Button title="Edit profile" onPress={() => router.push('/edit-profile')} style={{ flex: 1 }} size="sm" />
              <Button title="Share" kind="secondary" onPress={share} style={{ flex: 1 }} size="sm" />
              <Button title="Network" kind="secondary" onPress={() => router.push('/connections')} style={{ flex: 1 }} size="sm" />
            </View>
          ) : null}

          <View style={{ flexDirection: 'row', gap: sp.sm }}>
            <StatTile label="Network" value={String(counts.connections)} onPress={() => router.push('/connections')} style={{ minWidth: 0 }} />
            <StatTile label="Following" value={String(counts.following)} style={{ minWidth: 0 }} />
            <StatTile label="Posts" value={String(counts.posts)} style={{ minWidth: 0 }} />
          </View>
        </View>
      </View>

      <Segmented value={tab} onChange={setTab} options={(pub ? [['overview', 'Overview'], ['posts', `Posts ${counts.posts}`], ['achievements', 'Achievements']] : [['overview', 'Overview'], ['posts', `Posts ${counts.posts}`], ['activity', 'Activity'], ['achievements', 'Achievements']]) as ['overview' | 'posts' | 'activity' | 'achievements', string][]} />

      {tab === 'overview' ? (
        <>
          {!pub && strength < 100 ? (
            <Card style={{ gap: 0 }}>
              <SectionHeader title="Profile strength" caption={`${done} of ${checks.length} done`} />
              <View style={{ height: 6, borderRadius: 3, backgroundColor: c.active, marginVertical: sp.md }}>
                <View style={{ height: 6, borderRadius: 3, width: `${Math.max(4, strength)}%`, backgroundColor: strength >= 80 ? c.gain : c.amethyst }} />
              </View>
              {checks.map(([label, ok, href], i) => (
                <ListRow key={label} first={i === 0} title={label} onPress={ok ? undefined : () => router.push(href as never)}
                  right={<Text style={{ color: ok ? c.gain : c.faint, fontWeight: '700' }}>{ok ? '✓' : '›'}</Text>} />
              ))}
            </Card>
          ) : null}
          <Card>
            <SectionHeader title="About" action={!pub ? 'Edit' : undefined} onAction={() => router.push('/edit-profile')} />
            <Text style={{ color: c.muted, lineHeight: 21 }}>{p?.bio || (pub ? 'No bio yet.' : 'Add a short bio so people know what you do.')}</Text>
          </Card>
          <Card style={{ gap: 0 }}>
            <SectionHeader title="Verification" />
            <View style={{ height: sp.sm }} />
            <ListRow first title="Identity" subtitle="Demo KYC from your wallet" right={<Badge label={kyc ? 'Verified (demo)' : 'Not verified'} tone={kyc ? 'gain' : 'neutral'} />} />
            <ListRow title="Work" subtitle="Not available in the demo" right={<Badge label="Not verified" />} />
            <ListRow title="Business" subtitle="Companies are checked by DEDRO admins" right={<Badge label="See your companies" />} onPress={() => router.push('/company/mine')} />
            <View style={{ height: sp.md }} />
            <Notice text="Demo checks only. No documents are collected and nothing here proves a real identity." />
          </Card>
          {following.length ? (
            <Card style={{ gap: 0 }}>
              <SectionHeader title="Companies followed" caption={`${following.length} total`} />
              <View style={{ height: sp.sm }} />
              {following.slice(0, 5).map((f, i) => <ListRow key={f.key} first={i === 0} lead={f.label ?? '?'} title={f.label ?? 'Company'} onPress={() => router.push(f.href)} />)}
            </Card>
          ) : null}
        </>
      ) : null}

      {tab === 'posts' ? (tiles.length === 0 ? (
        <Empty title="No posts yet" body="Posts you publish for your company show up here." action={!pub ? <Button title="Create a post" size="sm" onPress={() => router.push('/company/post')} /> : undefined} />
      ) : (
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 4 }}>
          {tiles.map((t) => (
            <Pressable key={t.key} onPress={() => router.push(t.href)} style={{ width: '32.6%', aspectRatio: 1 }}>
              {t.path
                ? <Image source={{ uri: mediaUrl(t.path) }} style={{ flex: 1, borderRadius: rad.sm, backgroundColor: c.surface2 }} resizeMode="cover" />
                : <View style={{ flex: 1, borderRadius: rad.sm, backgroundColor: c.surface2, borderWidth: 1, borderColor: c.lineSubtle }} />}
            </Pressable>
          ))}
        </View>
      )) : null}

      {tab === 'activity' ? (
        <Card style={{ gap: 0 }}>
          <SectionHeader title="Recent activity" caption="Visible only to you" action="Saved and history" onAction={() => router.push('/s/saved')} />
          <View style={{ height: sp.sm }} />
          {following.length === 0 && counts.posts === 0 ? <Text style={{ color: c.muted, paddingVertical: sp.md }}>Nothing yet. Follow companies or post an update.</Text> : null}
          {following.slice(0, 12).map((f, i) => <ListRow key={f.key} first={i === 0} title={`Following ${f.label}`} onPress={() => router.push(f.href)} />)}
        </Card>
      ) : null}

      {tab === 'achievements' ? (
        <Card style={{ gap: 0 }}>
          <SectionHeader title="Badges" caption={`${badges.filter((b) => b.on).length} of ${badges.length} earned`} />
          <View style={{ height: sp.sm }} />
          {badges.map((b, i) => (
            <ListRow key={b.t} first={i === 0} title={b.t} subtitle={b.d} right={<Badge label={b.on ? 'Earned' : 'Locked'} tone={b.on ? 'gain' : 'neutral'} />} />
          ))}
        </Card>
      ) : null}
    </Screen>
  );
}

const st2 = { iconBtn: { width: 34, height: 34, borderRadius: 9, backgroundColor: 'rgba(8,12,20,0.72)', borderWidth: 1, borderColor: c.line, alignItems: 'center' as const, justifyContent: 'center' as const } };
