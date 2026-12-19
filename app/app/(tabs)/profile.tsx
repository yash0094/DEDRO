import { router, useFocusEffect, type Href } from 'expo-router';
import { useCallback, useState } from 'react';
import { Image, Linking, Pressable, ScrollView, Share, Text, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import { Card, Empty, Screen } from '../../src/components/ui';
import { useUserId } from '../../src/lib/auth';
import { mediaUrl, supabase } from '../../src/lib/supabase';
import type { Profile } from '../../src/lib/types';
import { PLATFORMS } from '../../src/lib/social';
import { c } from '../../src/theme';

type Tile = { key: string; path: string | null; label?: string; href: Href };

export default function ProfileTab() {
  const uid = useUserId();
  const [p, setP] = useState<Profile | null>(null);
  const [counts, setCounts] = useState({ posts: 0, following: 0, connections: 0 });
  const [tab, setTab] = useState<'overview' | 'posts' | 'activity' | 'achievements'>('overview');
  const [posts, setPosts] = useState<Tile[]>([]);
  const [following, setFollowing] = useState<Tile[]>([]);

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
    })();
  }, [uid]));

  const tiles = posts;
  const avatar = 96;
  const [pub, setPub] = useState(false);

  const stat = (l: string, n: number) => (
    <View key={l} style={{ flex: 1, alignItems: 'center', backgroundColor: c.input, borderRadius: 12, borderWidth: 1, borderColor: c.lineSubtle, paddingVertical: 10 }}>
      <Text style={{ color: c.ink, fontSize: 18, fontWeight: '800' }}>{n}</Text>
      <Text style={{ color: c.faint, fontSize: 11.5 }}>{l}</Text>
    </View>
  );
  const share = () => { Share.share({ message: 'Join me on DEDRO: https://dedro.onrender.com' }).catch(() => {}); };
  const btn = (label: string, onPress: () => void, primary = false) => (
    <Pressable onPress={onPress} style={({ pressed }) => ({ flex: 1, paddingVertical: 11, borderRadius: 12, alignItems: 'center', borderWidth: 1, borderColor: primary ? c.amethyst : c.line, backgroundColor: primary ? c.amethyst : pressed ? c.elevated : c.surface2 })}>
      <Text style={{ color: c.ink, fontWeight: '700', fontSize: 13.5 }}>{label}</Text>
    </Pressable>
  );
  const badges = [
    { on: counts.posts > 0, t: 'First post', d: 'You shared something with DEDRO' },
    { on: counts.connections > 0, t: 'Connected', d: 'You made your first connection' },
    { on: counts.following >= 5, t: 'Explorer', d: 'Following 5 or more companies' },
    { on: !!p?.bio, t: 'Complete bio', d: 'You wrote about yourself' },
  ];

  return (
    <Screen>
      {/* Top row */}
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
        <Text style={{ color: c.ink, fontSize: 26, fontWeight: '800' }}>Profile</Text>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
          <Pressable onPress={() => router.push('/premium')} accessibilityLabel="Premium" accessibilityRole="button" hitSlop={10}
            style={{ width: 32, height: 32, borderRadius: 16, borderWidth: 1.5, borderColor: c.amethystBright, backgroundColor: c.amethystDeep, alignItems: 'center', justifyContent: 'center' }}>
            <Svg width={17} height={17} viewBox="0 0 24 24" fill={c.amethystBright}><Path d="M3 8l4.5 4L12 5l4.5 7L21 8l-2 11H5L3 8z" /></Svg>
          </Pressable>
          <Pressable onPress={() => router.push('/menu')} accessibilityLabel="Settings and activity" hitSlop={10}>
            <Svg width={26} height={26} viewBox="0 0 24 24" fill="none" stroke={c.ink} strokeWidth={2} strokeLinecap="round"><Path d="M4 6.5h16M4 12h16M4 17.5h16" /></Svg>
          </Pressable>
        </View>
      </View>

      {/* Cover + avatar */}
      <View style={{ backgroundColor: c.surface, borderRadius: 16, borderWidth: 1, borderColor: c.line, overflow: 'hidden' }}>
        <View style={{ height: 120, backgroundColor: c.amethystDeep, opacity: 0.9 }}>
          <Svg width="100%" height="120" viewBox="0 0 400 120" preserveAspectRatio="none">
            <Path d="M0 80 Q60 30 120 70 T240 60 T400 50 V120 H0Z" fill={c.amethyst} opacity={0.25} />
            <Path d="M0 95 Q80 55 160 90 T320 80 T400 85 V120 H0Z" fill={c.ice} opacity={0.12} />
          </Svg>
          {!pub ? (
            <Pressable onPress={() => router.push('/edit-profile')} style={{ position: 'absolute', right: 10, top: 10, backgroundColor: 'rgba(8,12,20,0.7)', borderRadius: 10, paddingHorizontal: 10, paddingVertical: 6 }}>
              <Text style={{ color: c.ink, fontSize: 12, fontWeight: '700' }}>Edit cover</Text>
            </Pressable>
          ) : null}
        </View>
        <View style={{ padding: 16, gap: 12 }}>
          <Pressable onPress={() => router.push('/edit-profile')} accessibilityLabel="Change profile photo" style={{ marginTop: -64, alignSelf: 'flex-start' }}>
            {p?.avatar_path
              ? <Image source={{ uri: mediaUrl(p.avatar_path) }} style={{ width: avatar, height: avatar, borderRadius: avatar / 2, borderWidth: 3, borderColor: c.surface }} />
              : <View style={{ width: avatar, height: avatar, borderRadius: avatar / 2, backgroundColor: c.active, borderWidth: 3, borderColor: c.surface, alignItems: 'center', justifyContent: 'center' }}>
                  <Text style={{ color: c.ink, fontSize: 34, fontWeight: '700' }}>{(p?.full_name || '?').slice(0, 1).toUpperCase()}</Text>
                </View>}
          </Pressable>

          <View style={{ flexDirection: 'row', alignSelf: 'flex-start', backgroundColor: c.input, borderRadius: 10, padding: 3 }}>
            {([['Your view', false], ['Public view', true]] as [string, boolean][]).map(([l, v]) => (
              <Pressable key={l} onPress={() => setPub(v)} style={{ paddingHorizontal: 12, paddingVertical: 6, borderRadius: 8, backgroundColor: pub === v ? c.active : 'transparent' }}>
                <Text style={{ color: pub === v ? c.ink : c.faint, fontSize: 12.5, fontWeight: '700' }}>{l}</Text>
              </Pressable>
            ))}
          </View>

          <View style={{ flexDirection: 'row', gap: 10 }}>
            {!pub ? btn('Edit profile', () => router.push('/edit-profile'), true) : null}
            {btn('Share', share)}
          </View>

          <View style={{ gap: 4 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
              <Text style={{ color: c.ink, fontSize: 26, fontWeight: '800' }}>{p?.full_name || 'Your name'}</Text>
              <View style={{ backgroundColor: c.amethystDeep, borderRadius: 999, paddingHorizontal: 9, paddingVertical: 3 }}><Text style={{ color: c.ice, fontSize: 11, fontWeight: '700' }}>Member</Text></View>
            </View>
            {p?.username ? <Text style={{ color: c.faint, fontSize: 13 }}>@{p.username}</Text> : null}
            {p?.headline ? <Text style={{ color: c.muted, fontSize: 15, lineHeight: 21 }}>{p.headline}</Text> : null}
          </View>

          {PLATFORMS.some((pl) => p?.social_links?.[pl.key]) ? (
            <View style={{ flexDirection: 'row', gap: 10, flexWrap: 'wrap' }}>
              {PLATFORMS.filter((pl) => p?.social_links?.[pl.key]).map((pl) => (
                <Pressable key={pl.key} accessibilityRole="link" accessibilityLabel={`Open ${pl.label}`}
                  onPress={() => { const u = p?.social_links?.[pl.key]; if (u && pl.pattern.test(u)) Linking.openURL(u).catch(() => {}); }}
                  style={({ pressed }) => ({ borderRadius: 10, paddingHorizontal: 10, paddingVertical: 6, backgroundColor: pressed ? c.elevated : c.input, borderWidth: 1, borderColor: c.lineSubtle })}>
                  <Text style={{ color: c.amethystBright, fontWeight: '700', fontSize: 12.5 }}>{pl.label}</Text>
                </Pressable>
              ))}
            </View>
          ) : null}

          <View style={{ flexDirection: 'row', gap: 8 }}>
            {stat('Connections', counts.connections)}{stat('Following', counts.following)}{stat('Posts', counts.posts)}
          </View>
        </View>
      </View>

      {/* Tabs */}
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 18, borderBottomWidth: 1, borderBottomColor: c.line }}>
        {([['overview', 'Overview'], ['posts', `Posts ${counts.posts}`], ['activity', 'Activity'], ['achievements', 'Achievements']] as ['overview' | 'posts' | 'activity' | 'achievements', string][])
          .filter(([k]) => !(pub && k === 'activity')).map(([k, l]) => (
          <Pressable key={k} onPress={() => setTab(k)} style={{ paddingVertical: 12, borderBottomWidth: 2, borderBottomColor: tab === k ? c.amethyst : 'transparent' }}>
            <Text style={{ color: tab === k ? c.ink : c.faint, fontWeight: '700', fontSize: 14 }}>{l}</Text>
          </Pressable>
        ))}
      </ScrollView>

      {tab === 'overview' ? (
        <>
          <Card>
            <Text style={{ color: c.ink, fontSize: 17, fontWeight: '700' }}>About</Text>
            <Text style={{ color: c.muted, lineHeight: 21 }}>{p?.bio || 'Add a bio in Edit profile.'}</Text>
          </Card>
          <Card>
            <Text style={{ color: c.ink, fontSize: 17, fontWeight: '700' }}>Verification</Text>
            <Text style={{ color: c.faint, fontSize: 12.5 }}>Demo checks only. DEDRO does not verify real identities.</Text>
            <Pressable onPress={() => router.push('/s/verification')}><Text style={{ color: c.amethystBright, fontWeight: '600' }}>View checks</Text></Pressable>
          </Card>
          {following.length ? (
            <Card>
              <Text style={{ color: c.ink, fontSize: 17, fontWeight: '700' }}>Companies you follow</Text>
              {following.slice(0, 5).map((f) => (
                <Pressable key={f.key} onPress={() => router.push(f.href)}><Text style={{ color: c.muted, paddingVertical: 4 }}>{f.label}</Text></Pressable>
              ))}
            </Card>
          ) : null}
        </>
      ) : null}

      {tab === 'posts' ? (tiles.length === 0 ? (
        <Empty title="No posts yet" body="Ads you post for your company show up here." />
      ) : (
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', marginHorizontal: -1 }}>
          {tiles.map((t) => (
            <Pressable key={t.key} onPress={() => router.push(t.href)} style={{ width: '33.3333%', aspectRatio: 1, padding: 1 }}>
              {t.path
                ? <Image source={{ uri: mediaUrl(t.path) }} style={{ flex: 1, backgroundColor: c.surface2 }} resizeMode="cover" />
                : <View style={{ flex: 1, backgroundColor: c.surface2 }} />}
            </Pressable>
          ))}
        </View>
      )) : null}

      {tab === 'activity' ? (
        <Card>
          <Text style={{ color: c.ink, fontSize: 17, fontWeight: '700' }}>Recent activity</Text>
          <Text style={{ color: c.faint, fontSize: 12.5 }}>Visible only to you.</Text>
          {following.length === 0 ? <Text style={{ color: c.muted }}>Nothing yet. Follow companies from Home.</Text> : following.slice(0, 12).map((f) => (
            <Pressable key={f.key} onPress={() => router.push(f.href)}><Text style={{ color: c.muted, paddingVertical: 5 }}>Following {f.label}</Text></Pressable>
          ))}
          <Pressable onPress={() => router.push('/s/saved')}><Text style={{ color: c.amethystBright, fontWeight: '600' }}>Full history</Text></Pressable>
        </Card>
      ) : null}

      {tab === 'achievements' ? (
        <Card style={{ gap: 12 }}>
          <Text style={{ color: c.ink, fontSize: 17, fontWeight: '700' }}>Badges</Text>
          {badges.map((b) => (
            <View key={b.t} style={{ flexDirection: 'row', gap: 12, alignItems: 'center', opacity: b.on ? 1 : 0.45 }}>
              <View style={{ width: 36, height: 36, borderRadius: 18, backgroundColor: b.on ? c.amethystDeep : c.active, alignItems: 'center', justifyContent: 'center' }}><Text style={{ fontSize: 16 }}>{b.on ? '★' : '☆'}</Text></View>
              <View style={{ flex: 1 }}><Text style={{ color: c.ink, fontWeight: '700' }}>{b.t}</Text><Text style={{ color: c.faint, fontSize: 12 }}>{b.d}</Text></View>
            </View>
          ))}
        </Card>
      ) : null}
    </Screen>
  );
}
