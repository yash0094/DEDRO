import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { Image, Pressable, Share, Text, TextInput, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import { c, r, s } from '../theme';
import { errorText, mediaUrl, supabase } from '../lib/supabase';
import { POST_LABELS, type Post } from '../lib/types';

const DEMO_TILES = ['#16419e', '#0f766e', '#b45309', '#be123c', '#1d4ed8'];

/** One image advertisement. Right-side actions follow the sketch: Connect/Follow, More details, Invest & Earn. */
export function PostCard({ post, userId, following, onToggleFollow }: {
  post: Post; userId: string; following: boolean; onToggleFollow: (companyId: string, next: boolean) => Promise<void>;
}) {
  const [liked, setLiked] = useState(false);
  const [likes, setLikes] = useState(0);
  const [err, setErr] = useState<string | null>(null);
  const [more, setMore] = useState(false);
  const [open, setOpen] = useState(false);
  const [cc, setCc] = useState(0);
  const [comments, setComments] = useState<{ id: string; body: string }[]>([]);
  const [draft, setDraft] = useState('');
  const company = post.company;

  useEffect(() => {
    let alive = true;
    (async () => {
      const [{ count }, mine] = await Promise.all([
        supabase.from('post_likes').select('*', { count: 'exact', head: true }).eq('post_id', post.id),
        supabase.from('post_likes').select('post_id').eq('post_id', post.id).eq('user_id', userId).maybeSingle(),
      ]);
      const cm = await supabase.from('post_comments').select('*', { count: 'exact', head: true }).eq('post_id', post.id);
      if (alive) { setLikes(count ?? 0); setLiked(!!mine.data); setCc(cm.count ?? 0); }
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

  async function openComments() {
    const next = !open; setOpen(next);
    if (next) {
      const { data } = await supabase.from('post_comments').select('id,body').eq('post_id', post.id).order('created_at', { ascending: false }).limit(5);
      setComments(((data ?? []) as { id: string; body: string }[]).reverse());
    }
  }
  async function sendComment() {
    const body = draft.trim();
    if (!body) return;
    const { data, error } = await supabase.from('post_comments').insert({ post_id: post.id, user_id: userId, body }).select('id,body').single();
    if (error) { setErr(errorText(error)); return; }
    setErr(null); setDraft(''); setCc((n) => n + 1);
    setComments((cs) => [...cs.slice(-4), data as { id: string; body: string }]);
  }
  const share = () => { Share.share({ message: `${company?.name ?? 'DEDRO'} on DEDRO: https://dedro.onrender.com` }).catch(() => {}); };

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

      <View style={{ paddingHorizontal: s(3), paddingVertical: s(2.5), gap: 6 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 18 }}>
          <Pressable onPress={toggleLike} hitSlop={8} accessibilityLabel={liked ? 'Unlike' : 'Like'} style={st.act}>
            <Svg width={22} height={22} viewBox="0 0 24 24" fill={liked ? c.loss : 'none'} stroke={liked ? c.loss : c.ink} strokeWidth={2} strokeLinejoin="round"><Path d="M12 20.5s-7.5-4.6-7.5-10A4.3 4.3 0 0112 7.8a4.3 4.3 0 017.5 2.7c0 5.4-7.5 10-7.5 10z" /></Svg>
            <Text style={st.count}>{likes}</Text>
          </Pressable>
          <Pressable onPress={openComments} hitSlop={8} accessibilityLabel="Comments" style={st.act}>
            <Svg width={22} height={22} viewBox="0 0 24 24" fill="none" stroke={c.ink} strokeWidth={2} strokeLinejoin="round"><Path d="M20.5 11.5a8 8 0 01-11.6 7.1L4 20l1.5-4.6A8 8 0 1120.5 11.5z" /></Svg>
            <Text style={st.count}>{cc}</Text>
          </Pressable>
          <Pressable onPress={share} hitSlop={8} accessibilityLabel="Share" style={st.act}>
            <Svg width={22} height={22} viewBox="0 0 24 24" fill="none" stroke={c.ink} strokeWidth={2} strokeLinejoin="round" strokeLinecap="round"><Path d="M21 3L10.5 13.5M21 3l-6.5 18-4-7.5L3 9.5 21 3z" /></Svg>
          </Pressable>
        </View>
        {post.caption && !post.image_path.startsWith('demo:') ? (
          <Text style={{ color: c.ink, lineHeight: 18.5 }} numberOfLines={more ? undefined : 1}>
            <Text style={{ fontWeight: '700' }}>{company.name} </Text>{post.caption}
            {!more && post.caption.length > 40 ? <Text onPress={() => setMore(true)} style={{ color: c.muted }}>  … more</Text> : null}
          </Text>
        ) : null}
        <Text style={{ color: c.muted, fontSize: 11.5 }}>{ago(post.created_at)}</Text>
        {open ? (
          <View style={{ gap: 6, paddingTop: 4 }}>
            {comments.map((cm) => <Text key={cm.id} style={{ color: c.ink, fontSize: 13 }}>{cm.body}</Text>)}
            <View style={{ flexDirection: 'row', gap: 8, alignItems: 'center' }}>
              <TextInput value={draft} onChangeText={setDraft} placeholder="Add a comment" placeholderTextColor={c.muted} maxLength={500}
                style={{ flex: 1, minHeight: 36, borderRadius: 18, borderWidth: 1, borderColor: c.line, paddingHorizontal: 12, color: c.ink, fontSize: 13 }} />
              <Pressable onPress={sendComment} hitSlop={8}><Text style={{ color: c.amethystBright, fontWeight: '700' }}>Post</Text></Pressable>
            </View>
          </View>
        ) : null}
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

const st = { act: { flexDirection: 'row' as const, alignItems: 'center' as const, gap: 6 }, count: { color: c.ink, fontSize: 13.5, fontWeight: '600' as const } };

function ago(iso: string): string {
  const m = Math.max(1, Math.round((Date.now() - new Date(iso).getTime()) / 60000));
  if (m < 60) return `${m} min ago`;
  const h = Math.round(m / 60);
  if (h < 24) return `${h} hour${h === 1 ? '' : 's'} ago`;
  const d = Math.round(h / 24);
  return d < 30 ? `${d} day${d === 1 ? '' : 's'} ago` : new Date(iso).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });
}
