import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { Image, Pressable, Text, View } from 'react-native';
import { c, r, s } from '../theme';
import { errorText, mediaUrl, supabase } from '../lib/supabase';
import { POST_LABELS, type Post } from '../lib/types';

const DEMO_TILES = ['#5b21b6', '#0f766e', '#b45309', '#be123c', '#1d4ed8'];

/** One image advertisement. Right-side actions follow the sketch: Connect/Follow, More details, Invest & Earn. */
export function PostCard({ post, userId, following, onToggleFollow }: {
  post: Post; userId: string; following: boolean; onToggleFollow: (companyId: string, next: boolean) => Promise<void>;
}) {
  const [liked, setLiked] = useState(false);
  const [likes, setLikes] = useState(0);
  const [err, setErr] = useState<string | null>(null);
  const company = post.company;

  useEffect(() => {
    let alive = true;
    (async () => {
      const [{ count }, mine] = await Promise.all([
        supabase.from('post_likes').select('*', { count: 'exact', head: true }).eq('post_id', post.id),
        supabase.from('post_likes').select('post_id').eq('post_id', post.id).eq('user_id', userId).maybeSingle(),
      ]);
      if (alive) { setLikes(count ?? 0); setLiked(!!mine.data); }
    })();
    return () => { alive = false; };
  }, [post.id, userId]);

  async function toggleLike() {
    const next = !liked;
    setLiked(next); setLikes((n) => n + (next ? 1 : -1));
    const q = next
      ? supabase.from('post_likes').insert({ post_id: post.id, user_id: userId })
      : supabase.from('post_likes').delete().eq('post_id', post.id).eq('user_id', userId);
    const { error } = await q;
    if (error) { setLiked(!next); setLikes((n) => n + (next ? -1 : 1)); setErr(errorText(error)); }
  }

  if (!company) return null;
  return (
    <View style={{ backgroundColor: c.surface, borderRadius: r.lg, overflow: 'hidden', borderWidth: 1, borderColor: c.line }}>
      <Pressable onPress={() => router.push(`/company/${company.id}`)} style={{ flexDirection: 'row', alignItems: 'center', gap: 10, padding: s(3) }}>
        {company.logo_path ? <Image source={{ uri: mediaUrl(company.logo_path) }} style={{ width: 34, height: 34, borderRadius: 17 }} />
          : <View style={{ width: 34, height: 34, borderRadius: 17, backgroundColor: c.amethystDeep }} />}
        <View style={{ flex: 1 }}>
          <Text style={{ color: c.ink, fontWeight: '600' }} numberOfLines={1}>{company.name}{company.verified ? '  ✓' : ''}</Text>
          <Text style={{ color: c.amethystBright, fontSize: 11, fontWeight: '600' }}>{POST_LABELS[post.label]}</Text>
        </View>
      </Pressable>

      <View>
        {post.image_path.startsWith('demo:') ? (
          <View style={{ width: '100%', aspectRatio: 4 / 5, backgroundColor: DEMO_TILES[Number(post.image_path.slice(5)) % DEMO_TILES.length] ?? c.amethystDeep, justifyContent: 'center', padding: 28 }}>
            <Text style={{ color: '#fff', fontSize: 22, fontWeight: '700', lineHeight: 29.5 }}>{post.caption}</Text>
            <Text style={{ color: '#ffffffaa', marginTop: 12, fontWeight: '600' }}>DEMO POST</Text>
          </View>
        ) : (
          <Image source={{ uri: mediaUrl(post.image_path) }} style={{ width: '100%', aspectRatio: 4 / 5, backgroundColor: c.surface2 }} resizeMode="cover" />
        )}
        <View style={{ position: 'absolute', right: 10, bottom: 14, gap: 12 }}>
          <Action label={following ? 'Following' : 'Follow'} glyph={following ? '✓' : '+'} on={following} onPress={() => onToggleFollow(company.id, !following)} />
          <Action label="Details" glyph="i" onPress={() => router.push(`/company/${company.id}`)} />
          <Action label="Invest" glyph="₹" onPress={() => router.push(`/invest/${company.id}`)} />
        </View>
      </View>

      <View style={{ padding: s(3), gap: 6 }}>
        <View style={{ flexDirection: 'row', gap: s(5) }}>
          <Pressable onPress={toggleLike} hitSlop={8}><Text style={{ color: liked ? c.amethystBright : c.ink, fontWeight: '600' }}>{liked ? '♥' : '♡'} {likes}</Text></Pressable>
        </View>
        {post.caption ? <Text style={{ color: c.ink, lineHeight: 18.5 }} numberOfLines={4}>{post.caption}</Text> : null}
        {err ? <Text style={{ color: c.loss, fontSize: 11 }}>{err}</Text> : null}
      </View>
    </View>
  );
}

function Action({ label, glyph, onPress, on }: { label: string; glyph: string; onPress: () => void; on?: boolean }) {
  return (
    <Pressable onPress={onPress} accessibilityLabel={label} style={{ alignItems: 'center', gap: 3 }}>
      <View style={{ width: 44, height: 44, borderRadius: 22, backgroundColor: on ? c.amethyst : 'rgba(11,10,16,0.72)', borderWidth: 1, borderColor: c.amethystBright, alignItems: 'center', justifyContent: 'center' }}>
        <Text style={{ color: c.ink, fontSize: 15.5, fontWeight: '700' }}>{glyph}</Text>
      </View>
      <Text style={{ color: c.ink, fontSize: 9.5, fontWeight: '600', textShadowColor: '#000', textShadowRadius: 4 }}>{label}</Text>
    </Pressable>
  );
}
