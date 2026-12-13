import { router, useFocusEffect, type Href } from 'expo-router';
import { useCallback, useState } from 'react';
import { Image, Pressable, Text, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import { Empty, Screen } from '../../src/components/ui';
import { useUserId } from '../../src/lib/auth';
import { mediaUrl, supabase } from '../../src/lib/supabase';
import type { Profile } from '../../src/lib/types';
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

  return (
    <Screen>
      {/* Top row: handle + menu */}
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
        <Text style={{ color: c.ink, fontSize: 18.5, fontWeight: '700' }}>{p?.username ? p.username : (p?.full_name || 'Your profile')}</Text>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
          <Pressable onPress={() => router.push('/premium')} accessibilityLabel="Premium" accessibilityRole="button" hitSlop={10}
            style={{ width: 34, height: 34, borderRadius: 17, borderWidth: 1.5, borderColor: c.amethystBright, backgroundColor: c.amethystDeep, alignItems: 'center', justifyContent: 'center' }}>
            <Svg width={19} height={19} viewBox="0 0 24 24" fill={c.amethystBright}><Path d="M3 8l4.5 4L12 5l4.5 7L21 8l-2 11H5L3 8z" /></Svg>
          </Pressable>
          <Pressable onPress={() => router.push('/menu')} accessibilityLabel="Settings and activity" hitSlop={10}
          style={{ paddingHorizontal: 8 }}>
          <Text style={{ color: c.ink, fontSize: 24, fontWeight: '700', letterSpacing: 2 }}>⋯</Text>
        </Pressable>
        </View>
      </View>

      {/* Avatar + stats */}
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 18 }}>
        {p?.avatar_path
          ? <Image source={{ uri: mediaUrl(p.avatar_path) }} style={{ width: avatar, height: avatar, borderRadius: avatar / 2, borderWidth: 2, borderColor: c.amethyst }} />
          : <View style={{ width: avatar, height: avatar, borderRadius: avatar / 2, backgroundColor: c.amethystDeep, borderWidth: 2, borderColor: c.amethyst, alignItems: 'center', justifyContent: 'center' }}>
              <Text style={{ color: c.ink, fontSize: 29.5, fontWeight: '700' }}>{(p?.full_name || '?').slice(0, 1).toUpperCase()}</Text>
            </View>}
        <View style={{ flex: 1, flexDirection: 'row', justifyContent: 'space-around' }}>
          {([['Posts', counts.posts], ['Connections', counts.connections], ['Following', counts.following]] as const).map(([l, n]) => (
            <View key={l} style={{ alignItems: 'center' }}>
              <Text style={{ color: c.ink, fontSize: 16.5, fontWeight: '700' }}>{n}</Text>
              <Text style={{ color: c.muted, fontSize: 11 }}>{l}</Text>
            </View>
          ))}
        </View>
      </View>

      {/* Name, headline, bio */}
      <View style={{ gap: 3 }}>
        <Text style={{ color: c.ink, fontSize: 14.5, fontWeight: '700' }}>{p?.full_name || 'Your name'}</Text>
        {p?.headline ? <Text style={{ color: c.amethystBright, fontWeight: '600' }}>{p.headline}</Text> : null}
        <Text style={{ color: c.ink, lineHeight: 18.5 }}>{p?.bio || 'Add a bio in Settings.'}</Text>
      </View>

      {/* Action buttons */}
      <View style={{ flexDirection: 'row', gap: 8 }}>
        <Pressable onPress={() => router.push('/edit-profile')}
          style={({ pressed }) => ({ flex: 1, padding: 10, borderRadius: 10, alignItems: 'center', backgroundColor: pressed ? c.line : c.surface2 })}>
          <Text style={{ color: c.ink, fontWeight: '600' }}>Edit profile</Text>
        </Pressable>
        <Pressable onPress={() => router.push('/connections')}
          style={({ pressed }) => ({ flex: 1, padding: 10, borderRadius: 10, alignItems: 'center', backgroundColor: pressed ? c.line : c.surface2 })}>
          <Text style={{ color: c.ink, fontWeight: '600' }}>Connections</Text>
        </Pressable>
      </View>

      {/* Tabs */}
      <View style={{ flexDirection: 'row', borderTopWidth: 1, borderTopColor: c.line }}>
        {(['posts', 'following'] as const).map((t) => (
          <Pressable key={t} onPress={() => setTab(t)}
            style={{ flex: 1, alignItems: 'center', paddingVertical: 12, borderTopWidth: 2, marginTop: -1, borderTopColor: tab === t ? c.ink : 'transparent' }}>
            <Text style={{ color: tab === t ? c.ink : c.muted, fontWeight: '700', fontSize: 12, letterSpacing: 1 }}>
              {t === 'posts' ? 'POSTS' : 'FOLLOWING'}
            </Text>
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
