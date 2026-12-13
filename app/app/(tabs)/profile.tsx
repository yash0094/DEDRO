import { router, useFocusEffect, type Href } from 'expo-router';
import { useCallback, useState } from 'react';
import { Image, Linking, Pressable, ScrollView, Share, Text, View } from 'react-native';
import Svg, { Circle, Path, Rect } from 'react-native-svg';
import { Empty, Screen } from '../../src/components/ui';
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
  const [tab, setTab] = useState<'posts' | 'following'>('posts');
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

  const tiles = tab === 'posts' ? posts : following;
  const avatar = 86;

  const stat = (l: string, n: number) => (
    <View key={l} style={{ alignItems: 'center' }}>
      <Text style={{ color: c.ink, fontSize: 17, fontWeight: '700' }}>{n}</Text>
      <Text style={{ color: c.ink, fontSize: 13 }}>{l}</Text>
    </View>
  );
  const share = () => { Share.share({ message: 'Join me on DEDRO: https://dedro.onrender.com' }).catch(() => {}); };
  const btn = (label: string, onPress: () => void) => (
    <Pressable onPress={onPress} style={({ pressed }) => ({ flex: 1, paddingVertical: 9, borderRadius: 10, alignItems: 'center', backgroundColor: pressed ? c.line : c.surface2 })}>
      <Text style={{ color: c.ink, fontWeight: '600', fontSize: 13.5 }}>{label}</Text>
    </Pressable>
  );

  return (
    <Screen>
      {/* Top row: + , username, premium crown, menu */}
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
        <Pressable onPress={() => router.push('/company/mine')} accessibilityLabel="Create" hitSlop={10} style={{ width: 40, alignItems: 'flex-start' }}>
          <Svg width={26} height={26} viewBox="0 0 24 24" fill="none" stroke={c.ink} strokeWidth={2} strokeLinecap="round"><Rect x={3.5} y={3.5} width={17} height={17} rx={4} /><Path d="M12 8v8M8 12h8" /></Svg>
        </Pressable>
        <Text numberOfLines={1} style={{ color: c.ink, fontSize: 18.5, fontWeight: '700', flexShrink: 1 }}>{p?.username ? p.username : (p?.full_name || 'Your profile')}  ⌄</Text>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, minWidth: 40, justifyContent: 'flex-end' }}>
          <Pressable onPress={() => router.push('/premium')} accessibilityLabel="Premium" accessibilityRole="button" hitSlop={10}
            style={{ width: 30, height: 30, borderRadius: 15, borderWidth: 1.5, borderColor: c.amethystBright, backgroundColor: c.amethystDeep, alignItems: 'center', justifyContent: 'center' }}>
            <Svg width={17} height={17} viewBox="0 0 24 24" fill={c.amethystBright}><Path d="M3 8l4.5 4L12 5l4.5 7L21 8l-2 11H5L3 8z" /></Svg>
          </Pressable>
          <Pressable onPress={() => router.push('/menu')} accessibilityLabel="Settings and activity" hitSlop={10}>
            <Svg width={26} height={26} viewBox="0 0 24 24" fill="none" stroke={c.ink} strokeWidth={2} strokeLinecap="round"><Path d="M4 6.5h16M4 12h16M4 17.5h16" /></Svg>
          </Pressable>
        </View>
      </View>

      {/* Avatar (+ to change) and stats */}
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 22 }}>
        <Pressable onPress={() => router.push('/edit-profile')} accessibilityLabel="Change profile photo">
          {p?.avatar_path
            ? <Image source={{ uri: mediaUrl(p.avatar_path) }} style={{ width: avatar, height: avatar, borderRadius: avatar / 2, borderWidth: 2, borderColor: c.line }} />
            : <View style={{ width: avatar, height: avatar, borderRadius: avatar / 2, backgroundColor: c.amethystDeep, borderWidth: 2, borderColor: c.line, alignItems: 'center', justifyContent: 'center' }}>
                <Text style={{ color: c.ink, fontSize: 29.5, fontWeight: '700' }}>{(p?.full_name || '?').slice(0, 1).toUpperCase()}</Text>
              </View>}
          <View style={{ position: 'absolute', right: 0, bottom: 2, width: 24, height: 24, borderRadius: 12, backgroundColor: c.ink, borderWidth: 2, borderColor: c.obsidian, alignItems: 'center', justifyContent: 'center' }}>
            <Text style={{ color: c.obsidian, fontSize: 16, fontWeight: '700', lineHeight: 18 }}>+</Text>
          </View>
        </Pressable>
        <View style={{ flex: 1, flexDirection: 'row', justifyContent: 'space-between' }}>
          {stat('posts', counts.posts)}{stat('connections', counts.connections)}{stat('following', counts.following)}
        </View>
      </View>

      {/* Name, category line, bio */}
      <View style={{ gap: 2 }}>
        <Text style={{ color: c.ink, fontSize: 14.5, fontWeight: '700' }}>{p?.full_name || 'Your name'}</Text>
        {p?.headline ? <Text style={{ color: c.muted }}>{p.headline}</Text> : null}
        <Text style={{ color: c.ink, lineHeight: 18.5 }}>{p?.bio || 'Add a bio in Settings.'}</Text>
      </View>

      {/* Social links: round icons, shown only for the ones you added */}
      {PLATFORMS.some((pl) => p?.social_links?.[pl.key]) ? (
        <View style={{ flexDirection: 'row', gap: 10 }}>
          {PLATFORMS.filter((pl) => p?.social_links?.[pl.key]).map((pl) => (
            <Pressable key={pl.key} accessibilityRole="link" accessibilityLabel={`Open ${pl.label}`}
              onPress={() => { const u = p?.social_links?.[pl.key]; if (u && pl.pattern.test(u)) Linking.openURL(u).catch(() => {}); }}
              style={({ pressed }) => ({ width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center', backgroundColor: pressed ? c.line : c.surface2, borderWidth: 1, borderColor: c.line })}>
              <Text style={{ color: c.ink, fontWeight: '700', fontSize: pl.mark.length > 1 ? 13 : 16 }}>{pl.mark}</Text>
            </Pressable>
          ))}
        </View>
      ) : null}

      {/* Action buttons */}
      <View style={{ flexDirection: 'row', gap: 8 }}>
        {btn('Edit profile', () => router.push('/edit-profile'))}
        {btn('Share profile', share)}
        {btn('Connections', () => router.push('/connections'))}
      </View>

      {/* Highlights row: New + companies you follow */}
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 14, paddingVertical: 2 }}>
        <Pressable onPress={() => router.push('/company/register')} style={{ width: 72, alignItems: 'center', gap: 6 }} accessibilityLabel="New company">
          <View style={{ width: 68, height: 68, borderRadius: 34, borderWidth: 1.5, borderColor: c.ink, alignItems: 'center', justifyContent: 'center' }}>
            <Text style={{ color: c.ink, fontSize: 30, lineHeight: 34 }}>+</Text>
          </View>
          <Text style={{ color: c.ink, fontSize: 11.5 }}>New</Text>
        </Pressable>
        {following.slice(0, 20).map((f) => (
          <Pressable key={f.key} onPress={() => router.push(f.href)} style={{ width: 72, alignItems: 'center', gap: 6 }} accessibilityLabel={f.label}>
            <View style={{ width: 68, height: 68, borderRadius: 34, padding: 3, borderWidth: 1.5, borderColor: c.line }}>
              {f.path
                ? <Image source={{ uri: mediaUrl(f.path) }} style={{ flex: 1, borderRadius: 30 }} />
                : <View style={{ flex: 1, borderRadius: 30, backgroundColor: c.amethystDeep, alignItems: 'center', justifyContent: 'center' }}>
                    <Text style={{ color: c.ink, fontWeight: '700', fontSize: 18.5 }}>{(f.label ?? '?').slice(0, 1).toUpperCase()}</Text>
                  </View>}
            </View>
            <Text numberOfLines={1} style={{ color: c.ink, fontSize: 11.5 }}>{f.label}</Text>
          </Pressable>
        ))}
      </ScrollView>

      {/* Tabs: icons like Instagram */}
      <View style={{ flexDirection: 'row', borderTopWidth: 1, borderTopColor: c.line }}>
        {(['posts', 'following'] as const).map((k) => (
          <Pressable key={k} onPress={() => setTab(k)} accessibilityLabel={k === 'posts' ? 'Posts' : 'Following'}
            style={{ flex: 1, alignItems: 'center', paddingVertical: 12, borderTopWidth: 2, marginTop: -1, borderTopColor: tab === k ? c.ink : 'transparent' }}>
            <Svg width={24} height={24} viewBox="0 0 24 24" fill="none" stroke={tab === k ? c.ink : c.muted} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
              {k === 'posts'
                ? <><Rect x={4} y={4} width={4.5} height={4.5} /><Rect x={9.75} y={4} width={4.5} height={4.5} /><Rect x={15.5} y={4} width={4.5} height={4.5} /><Rect x={4} y={9.75} width={4.5} height={4.5} /><Rect x={9.75} y={9.75} width={4.5} height={4.5} /><Rect x={15.5} y={9.75} width={4.5} height={4.5} /><Rect x={4} y={15.5} width={4.5} height={4.5} /><Rect x={9.75} y={15.5} width={4.5} height={4.5} /><Rect x={15.5} y={15.5} width={4.5} height={4.5} /></>
                : <><Circle cx={9} cy={8} r={3.2} /><Path d="M3 19c0-3.3 2.7-5.5 6-5.5s6 2.2 6 5.5" /><Circle cx={17} cy={9} r={2.4} /><Path d="M17 13.8c2.4 0 4 1.6 4 4" /></>}
            </Svg>
          </Pressable>
        ))}
      </View>

      {/* Grid */}
      {tiles.length === 0 ? (
        <Empty
          title={tab === 'posts' ? 'No posts yet' : 'Not following anyone'}
          body={tab === 'posts' ? 'Ads you post for your company show up here.' : 'Follow companies from Home and they appear here.'}
        />
      ) : (
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', marginHorizontal: -1 }}>
          {tiles.map((t) => (
            <Pressable key={t.key} onPress={() => router.push(t.href)} style={{ width: '33.3333%', aspectRatio: 1, padding: 1 }}>
              {t.path
                ? <Image source={{ uri: mediaUrl(t.path) }} style={{ flex: 1, backgroundColor: c.surface2 }} resizeMode="cover" />
                : <View style={{ flex: 1, backgroundColor: c.surface2, alignItems: 'center', justifyContent: 'center', padding: 4 }}>
                    <Text numberOfLines={2} style={{ color: c.muted, fontSize: 10, textAlign: 'center' }}>{t.label}</Text>
                  </View>}
            </Pressable>
          ))}
        </View>
      )}
    </Screen>
  );
}
