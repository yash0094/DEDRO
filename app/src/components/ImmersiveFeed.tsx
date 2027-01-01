import { useCallback, useEffect, useRef, useState } from 'react';
import { FlatList, Image, Platform, Pressable, Share, Text, View, useWindowDimensions } from 'react-native';
import { router } from 'expo-router';
import { MotionItem } from './MotionItem';
import { Avatar, ago } from './kit';
import { FormatBody } from './FormatBody';
import { POST_SELECT, type FeedPost } from './PostCard';
import { useAuth } from '../lib/auth';
import { errorText, mediaUrl, supabase } from '../lib/supabase';
import { c, r, sp } from '../theme';

const PAGE_SIZE = 24;

/** Full-screen, mixed-format feed. One post per viewport; vertical swipes advance the feed. */
export function ImmersiveFeed() {
  const { uid, isGuest } = useAuth();
  const { width, height } = useWindowDimensions();
  const [pageHeight, setPageHeight] = useState(height);
  const [posts, setPosts] = useState<FeedPost[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [active, setActive] = useState(0);
  const [liked, setLiked] = useState<Record<string, boolean>>({});
  const [saved, setSaved] = useState<Record<string, boolean>>({});
  const [muted, setMuted] = useState(true);
  const [notice, setNotice] = useState('');
  const offset = useRef(0);
  const endLock = useRef(false);
  const exhausted = useRef(false);

  const loadPage = useCallback(async (append: boolean) => {
    if (endLock.current || (append && exhausted.current)) return;
    endLock.current = true;
    append ? setLoadingMore(true) : setLoading(true);
    try {
      const start = append ? offset.current : 0;
      const res = await supabase.from('posts').select(POST_SELECT).order('created_at', { ascending: false }).range(start, start + PAGE_SIZE - 1);
      if (res.error) throw res.error;
      const page = (res.data ?? []) as unknown as FeedPost[];
      offset.current = start + page.length;
      if (page.length < PAGE_SIZE) exhausted.current = true;
      if (!append) {
        setLiked(Object.fromEntries(page.filter((p) => p.reactions.some((x) => x.user_id === uid)).map((p) => [p.id, true])));
        const ids = page.map((p) => p.id);
        const bm = ids.length ? await supabase.from('bookmarks').select('post_id').eq('user_id', uid).in('post_id', ids) : { data: [] as { post_id: string }[] };
        setSaved(Object.fromEntries(((bm.data ?? []) as { post_id: string }[]).map((x) => [x.post_id, true])));
      }
      setPosts((old) => append ? [...old, ...page] : page);
      setError(null);
    } catch (e) { setError(errorText(e)); }
    finally { endLock.current = false; setLoading(false); setLoadingMore(false); }
  }, []);

  useEffect(() => { void loadPage(false); }, [loadPage]);

  useEffect(() => {
    const p = posts[active];
    if (!p || isGuest) return;
    // View tracking uses the existing database function and does not affect the feed layout.
    supabase.rpc('log_view', { p_post: p.id, p_ms: 1000, p_done: false }).then(() => {}, () => {});
  }, [active, posts, isGuest]);

  const toggleLike = async (p: FeedPost) => {
    if (isGuest) return setNotice('Sign in to appreciate posts.');
    const on = !liked[p.id];
    setLiked((v) => ({ ...v, [p.id]: on }));
    const result = on
      ? await supabase.from('reactions').upsert({ post_id: p.id, user_id: uid, kind: 'like' })
      : await supabase.from('reactions').delete().eq('post_id', p.id).eq('user_id', uid);
    if (result.error) { setLiked((v) => ({ ...v, [p.id]: !on })); setNotice(errorText(result.error)); }
  };

  const toggleSave = async (p: FeedPost) => {
    if (isGuest) return setNotice('Sign in to bookmark posts.');
    const on = !saved[p.id];
    setSaved((v) => ({ ...v, [p.id]: on }));
    const result = on
      ? await supabase.from('bookmarks').insert({ post_id: p.id })
      : await supabase.from('bookmarks').delete().eq('post_id', p.id).eq('user_id', uid);
    if (result.error) { setSaved((v) => ({ ...v, [p.id]: !on })); setNotice(errorText(result.error)); }
  };

  const share = (p: FeedPost) => {
    const message = `${p.title || p.body.slice(0, 120)} — DEDRO`;
    if (Platform.OS === 'web' && typeof navigator !== 'undefined' && navigator.clipboard) {
      navigator.clipboard.writeText(`${message} ${location.origin}/post/${p.id}`).then(() => setNotice('Post link copied.'), () => setNotice('Could not copy the link.'));
    } else Share.share({ message }).catch(() => {});
  };

  const renderPost = ({ item, index }: { item: FeedPost; index: number }) => {
    const name = item.company?.name ?? item.author?.full_name ?? 'Member';
    const activeItem = index === active;
    const videoUrl = item.video_path ? supabase.storage.from('motion-media').getPublicUrl(item.video_path).data.publicUrl : null;
    return (
      <View style={{ width, height: pageHeight, backgroundColor: '#050812', overflow: 'hidden' }}>
        {item.format === 'video' && videoUrl ? (
          <MotionItem uri={videoUrl} cover={item.cover_path} active={activeItem} paused={!activeItem} muted={muted} width={width} height={pageHeight} onWatched={() => {}} onFail={() => setNotice('This video could not be played.')} />
        ) : (
          <View style={{ flex: 1, justifyContent: 'center', paddingHorizontal: sp.xl, paddingTop: sp.xl, paddingBottom: 112 }}>
            {item.cover_path ? <Image source={{ uri: mediaUrl(item.cover_path) }} resizeMode="contain" style={{ width: '100%', maxHeight: pageHeight * 0.48, aspectRatio: 16 / 9, marginBottom: sp.lg }} /> : null}
            <View style={{ maxHeight: pageHeight * 0.68, overflow: 'hidden' }}>
              <FormatBody post={item} body={<Text style={{ color: '#F4F7F6', fontSize: 18, lineHeight: 28 }}>{item.body}</Text>} />
            </View>
          </View>
        )}
        <View pointerEvents="box-none" style={{ position: 'absolute', left: 0, right: 0, top: 0, bottom: 0, justifyContent: 'space-between', padding: sp.lg }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: sp.md, paddingTop: sp.sm }}>
            <Pressable onPress={() => router.push(item.company_id ? `/company/${item.company_id}` : `/person/${item.author_id}`)}><Avatar name={name} path={item.company?.logo_path ?? item.author?.avatar_path} size={42} /></Pressable>
            <View style={{ flex: 1 }}>
              <Text style={{ color: '#fff', fontSize: 15, fontWeight: '800' }}>{name}{item.company?.verified ? ' ✓' : ''}</Text>
              <Text style={{ color: 'rgba(255,255,255,0.72)', fontSize: 12 }}>{ago(item.created_at)} · {item.topic}</Text>
            </View>
            {item.format === 'video' ? <Pressable onPress={() => setMuted((v) => !v)} style={{ padding: 10 }}><Text style={{ color: '#fff', fontWeight: '800' }}>{muted ? 'SOUND OFF' : 'SOUND ON'}</Text></Pressable> : null}
          </View>
          <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: sp.md }}>
            <View style={{ flex: 1, gap: 6 }}>
              {item.title ? <Text style={{ color: '#fff', fontSize: 18, fontWeight: '800' }} numberOfLines={2}>{item.title}</Text> : null}
              {item.format === 'video' ? <Text style={{ color: '#fff', fontSize: 14, lineHeight: 20 }} numberOfLines={4}>{item.body}</Text> : null}
              {item.tags?.length ? <Text style={{ color: '#B9A0FF', fontSize: 12 }} numberOfLines={1}>{item.tags.map((t) => `#${t}`).join('  ')}</Text> : null}
            </View>
            <View style={{ alignItems: 'center', gap: sp.lg, paddingBottom: sp.md }}>
              <Action label={liked[item.id] ? 'Liked' : 'Like'} glyph={liked[item.id] ? '♥' : '♡'} onPress={() => toggleLike(item)} />
              <Action label="Comment" glyph="▢" onPress={() => router.push(`/post/${item.id}`)} />
              <Action label="Share" glyph="↗" onPress={() => share(item)} />
              <Action label={saved[item.id] ? 'Saved' : 'Save'} glyph={saved[item.id] ? '◆' : '◇'} onPress={() => toggleSave(item)} />
            </View>
          </View>
        </View>
      </View>
    );
  };

  if (loading) return <View style={{ flex: 1, backgroundColor: '#050812', alignItems: 'center', justifyContent: 'center' }}><Text style={{ color: '#fff' }}>Loading DEDRO Feed…</Text></View>;
  if (error && !posts.length) return <View style={{ flex: 1, backgroundColor: '#050812', alignItems: 'center', justifyContent: 'center', padding: sp.xl }}><Text style={{ color: '#fff' }}>{error}</Text><Pressable onPress={() => loadPage(false)}><Text style={{ color: '#20D1FF', marginTop: 16 }}>Try again</Text></Pressable></View>;
  if (!posts.length) return <View style={{ flex: 1, backgroundColor: '#050812', alignItems: 'center', justifyContent: 'center', padding: sp.xl }}><Text style={{ color: '#fff', fontSize: 20 }}>Your feed is waiting.</Text><Text style={{ color: '#A8B0C0', marginTop: 8 }}>Be the first to share something with DEDRO.</Text><Pressable onPress={() => router.push('/compose')}><Text style={{ color: '#20D1FF', marginTop: 18 }}>Create a post</Text></Pressable></View>;

  return (
    <View onLayout={(e) => { const h = Math.round(e.nativeEvent.layout.height); if (h > 0 && h !== pageHeight) setPageHeight(h); }} style={{ flex: 1, backgroundColor: '#050812' }}>
      <FlatList
        data={posts}
        keyExtractor={(p) => p.id}
        renderItem={renderPost}
        pagingEnabled
        snapToInterval={pageHeight}
        decelerationRate="fast"
        showsVerticalScrollIndicator={false}
        getItemLayout={(_, i) => ({ length: pageHeight, offset: pageHeight * i, index: i })}
        onMomentumScrollEnd={(e) => {
          const next = Math.max(0, Math.min(posts.length - 1, Math.round(e.nativeEvent.contentOffset.y / pageHeight)));
          setActive(next);
          if (next >= posts.length - 6 && !loadingMore) void loadPage(true);
        }}
        onScrollEndDrag={Platform.OS === 'web' ? (e) => {
          const next = Math.max(0, Math.min(posts.length - 1, Math.round(e.nativeEvent.contentOffset.y / pageHeight)));
          setActive(next);
          if (next >= posts.length - 6 && !loadingMore) void loadPage(true);
        } : undefined}
        initialNumToRender={2}
        windowSize={3}
        maxToRenderPerBatch={2}
      />
      {notice ? <Pressable onPress={() => setNotice('')} style={{ position: 'absolute', top: 56, alignSelf: 'center', backgroundColor: '#182033', paddingHorizontal: 16, paddingVertical: 10, borderRadius: r.md }}><Text style={{ color: '#fff' }}>{notice}</Text></Pressable> : null}
      {loadingMore ? <View style={{ position: 'absolute', bottom: 10, alignSelf: 'center' }}><Text style={{ color: '#fff' }}>Loading more posts…</Text></View> : null}
    </View>
  );
}

function Action({ label, glyph, onPress }: { label: string; glyph: string; onPress: () => void }) {
  return <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress} style={{ width: 54, alignItems: 'center', gap: 3 }}>
    <Text style={{ color: '#fff', fontSize: 30, fontWeight: '700', textShadowColor: '#000', textShadowRadius: 5 }}>{glyph}</Text>
    <Text style={{ color: '#fff', fontSize: 10, fontWeight: '700' }}>{label}</Text>
  </Pressable>;
}
