import { router, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useMemo, useReducer, useRef, useState } from 'react';
import { Animated, AppState, FlatList, Platform, Pressable, Share, Text, View, useWindowDimensions, type NativeScrollEvent, type NativeSyntheticEvent } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { MotionItem } from '../src/components/MotionItem';
import { Avatar, Sheet, ago } from '../src/components/kit';
import { POST_SELECT, type FeedPost } from '../src/components/PostCard';
import { Button, Empty, ErrorText, Field } from '../src/components/ui';
import { useAuth } from '../src/lib/auth';
import { purgeCleanup } from '../src/lib/cleanup';
import { compact, controlsVisible, FORMAT_LABEL, motionReducer, motionStart } from '../src/lib/feed';
import { loadRanked, motionUrl } from '../src/lib/feedData';
import { errorText, supabase } from '../src/lib/supabase';
import { c, r, sp } from '../src/theme';
import { Tip } from '../src/components/ActionIcon';
import { Glyph } from '../src/components/icons';

type Cm = { id: string; user_id: string; body: string; created_at: string; parent_id: string | null; author: { full_name: string; avatar_path: string | null } | null };

/** DEDRO Motion: full-screen vertical video. Playing shows ONLY the video. One tap pauses and reveals the actions; one tap again resumes and hides them. */
export default function Motion() {
  const { id } = useLocalSearchParams<{ id?: string }>();
  const { uid, profile, isGuest } = useAuth();
  const { width, height } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const [list, setList] = useState<FeedPost[] | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [st, dispatch] = useReducer(motionReducer, motionStart);
  const [liked, setLiked] = useState<Record<string, boolean>>({});
  const [saved, setSaved] = useState<Record<string, boolean>>({});
  const [followed, setFollowed] = useState<Record<string, boolean>>({});
  const [notice, setNotice] = useState<string | null>(null);
  const [comments, setComments] = useState<string | null>(null);
  const [more, setMore] = useState<string | null>(null);
  const [broken, setBroken] = useState<Record<string, boolean>>({});
  // Browsers only allow sound after the person has touched the page. Phones always can. If not yet, start muted; the first tap turns sound on.
  const [sound, setSound] = useState(() => Platform.OS !== 'web' || (typeof navigator !== 'undefined' && !!(navigator as Navigator & { userActivation?: { hasBeenActive: boolean } }).userActivation?.hasBeenActive));
  const lastSwipe = useRef(0);
  const fade = useRef(new Animated.Value(0)).current;
  const native = Platform.OS !== 'web';

  const load = useCallback(async () => {
    try {
      let items = await loadRanked(uid, !!profile?.feed_personalise, { format: 'video' }, 30);
      if (id) {
        const first = items.find((x) => x.id === id) ?? ((await supabase.from('posts').select(POST_SELECT).eq('id', id).eq('format', 'video').maybeSingle()).data as unknown as FeedPost | null);
        if (first) items = [first, ...items.filter((x) => x.id !== first.id)];
      }
      setList(items);
      const ids = items.map((x) => x.id), authors = [...new Set(items.map((x) => x.author_id))];
      const [bm, fo] = await Promise.all([
        ids.length ? supabase.from('bookmarks').select('post_id').eq('user_id', uid).in('post_id', ids) : Promise.resolve({ data: [] }),
        authors.length ? supabase.from('creator_follows').select('creator_id').eq('follower_id', uid).in('creator_id', authors) : Promise.resolve({ data: [] }),
      ]);
      setSaved(Object.fromEntries(((bm.data ?? []) as { post_id: string }[]).map((x) => [x.post_id, true])));
      setFollowed(Object.fromEntries(((fo.data ?? []) as { creator_id: string }[]).map((x) => [x.creator_id, true])));
      setLiked(Object.fromEntries(items.filter((x) => x.reactions.some((y) => y.user_id === uid)).map((x) => [x.id, true])));
    } catch (e) { setErr(errorText(e)); }
  }, [uid, id, profile]);
  useEffect(() => { load(); }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // controls fade in on pause, out on resume
  useEffect(() => { Animated.timing(fade, { toValue: controlsVisible(st) ? 1 : 0, duration: 180, useNativeDriver: native }).start(); }, [st, fade, native]);
  // the app going to the background pauses
  useEffect(() => { const s = AppState.addEventListener('change', (x) => { if (x !== 'active') dispatch({ type: 'blur' }); }); return () => s.remove(); }, []);
  // the keyboard: Space pauses/resumes, arrows move, Escape leaves (web)
  useEffect(() => {
    if (Platform.OS !== 'web' || typeof document === 'undefined') return;
    const h = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement)?.tagName === 'INPUT' || (e.target as HTMLElement)?.tagName === 'TEXTAREA') return;
      if (e.key === ' ') { e.preventDefault(); dispatch({ type: 'tap' }); }
      if (e.key === 'Escape') router.back();
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); const n = Math.max(0, Math.min((list?.length ?? 1) - 1, st.index + (e.key === 'ArrowDown' ? 1 : -1))); go(n); }
    };
    document.addEventListener('keydown', h); return () => document.removeEventListener('keydown', h);
  }, [list, st.index]); // eslint-disable-line react-hooks/exhaustive-deps

  const flat = useRef<FlatList<FeedPost>>(null);
  function go(n: number) { flat.current?.scrollToIndex({ index: n, animated: true }); lastSwipe.current = Date.now(); dispatch({ type: 'go', index: n }); }
  function onEnd(e: NativeSyntheticEvent<NativeScrollEvent>) {
    const n = Math.round(e.nativeEvent.contentOffset.y / height);
    lastSwipe.current = Date.now();
    dispatch({ type: 'go', index: n });
  }
  // a tap right after a swipe is ignored so nothing is hit by accident
  const tap = () => { if (Date.now() - lastSwipe.current < 300) return; setSound(true); dispatch({ type: 'tap' }); };

  const cur = list?.[st.index] ?? null;
  const shown = controlsVisible(st);
  const blocked = isGuest ? 'Sign in with an email or Google account to do this (guests can only look around).' : null;

  async function like(p: FeedPost) {
    if (blocked) return setNotice(blocked);
    const on = !liked[p.id]; setLiked({ ...liked, [p.id]: on });
    const res = on ? await supabase.from('reactions').upsert({ post_id: p.id, user_id: uid, kind: 'like' }) : await supabase.from('reactions').delete().eq('post_id', p.id).eq('user_id', uid);
    if (res.error) { setLiked({ ...liked, [p.id]: !on }); setNotice(errorText(res.error)); }
  }
  async function save(p: FeedPost) {
    if (blocked) return setNotice(blocked);
    const on = !saved[p.id]; setSaved({ ...saved, [p.id]: on });
    const res = on ? await supabase.from('bookmarks').insert({ post_id: p.id }) : await supabase.from('bookmarks').delete().eq('post_id', p.id).eq('user_id', uid);
    if (res.error) { setSaved({ ...saved, [p.id]: !on }); setNotice(errorText(res.error)); }
  }
  async function follow(p: FeedPost) {
    if (blocked) return setNotice(blocked);
    const on = !followed[p.author_id]; setFollowed({ ...followed, [p.author_id]: on });
    const res = on ? await supabase.from('creator_follows').insert({ creator_id: p.author_id }) : await supabase.from('creator_follows').delete().eq('follower_id', uid).eq('creator_id', p.author_id);
    if (res.error) { setFollowed({ ...followed, [p.author_id]: !on }); setNotice(errorText(res.error)); }
  }
  function share(p: FeedPost) {
    const msg = `${p.title || p.body.slice(0, 100)} — on DEDRO Motion`;
    if (Platform.OS === 'web' && typeof navigator !== 'undefined' && navigator.clipboard) { navigator.clipboard.writeText(`${msg} ${typeof location !== 'undefined' ? location.origin : ''}/motion?id=${p.id}`).catch(() => {}); setNotice('Link copied.'); }
    else Share.share({ message: msg }).catch(() => {});
  }
  async function hide(p: FeedPost) { const res = await supabase.from('hidden_posts').insert({ post_id: p.id }); setMore(null); if (res.error) return setNotice(errorText(res.error)); setList((l) => (l ?? []).filter((x) => x.id !== p.id)); }
  async function report(p: FeedPost) {
    const res = await supabase.from('reports').insert({ target_type: 'post', target_id: p.id, reason: 'Reported from Motion' });
    setMore(null); setNotice(res.error ? errorText(res.error) : 'Thanks. Admins will review it.');
  }
  async function remove(p: FeedPost) { const res = await supabase.from('posts').delete().eq('id', p.id); setMore(null); if (res.error) setNotice(errorText(res.error)); else { void purgeCleanup(supabase); setList((l) => (l ?? []).filter((x) => x.id !== p.id)); } }

  const onWatched = useCallback((postId: string) => (ms: number, done: boolean) => {
    if (ms < 1000 || isGuest) return;
    supabase.rpc('log_view', { p_post: postId, p_ms: Math.round(ms), p_done: done }).then(() => {}, () => {});
  }, [isGuest]);

  if (err) return <View style={{ flex: 1, backgroundColor: '#000', padding: sp.xl, justifyContent: 'center' }}><ErrorText text={err} /><Button title="Close" kind="secondary" onPress={() => router.back()} /></View>;
  if (!list) return <View style={{ flex: 1, backgroundColor: '#000', alignItems: 'center', justifyContent: 'center' }}><Text style={{ color: c.faint }}>Loading Motion…</Text></View>;
  if (!list.length) return <View style={{ flex: 1, backgroundColor: c.obsidian, padding: sp.xl, justifyContent: 'center', gap: sp.lg }}><Empty title="No videos yet" body="Be the first. Share a short video up to 45 seconds." action={<Button title="Create a video" onPress={() => router.replace('/compose?format=video')} />} /><Button title="Back" kind="secondary" onPress={() => router.back()} /></View>;

  return (
    <View style={{ flex: 1, backgroundColor: '#000' }}>
      <FlatList
        ref={flat} data={list} keyExtractor={(x) => x.id} pagingEnabled snapToInterval={height} decelerationRate="fast" showsVerticalScrollIndicator={false}
        getItemLayout={(_, i) => ({ length: height, offset: height * i, index: i })} onMomentumScrollEnd={onEnd} onScrollEndDrag={Platform.OS === 'web' ? onEnd : undefined}
        initialNumToRender={2} windowSize={3} maxToRenderPerBatch={2} removeClippedSubviews={native}
        renderItem={({ item, index }) => {
          const near = Math.abs(index - st.index) <= 1;
          const url = motionUrl(item.video_path);
          return (
            <Pressable onPress={tap} accessibilityRole="button" accessibilityLabel={index === st.index && st.paused ? 'Resume video' : 'Pause video'} style={{ width, height }}>
              {near && url && !broken[item.id]
                ? <MotionItem uri={url} cover={item.cover_path} active={index === st.index} paused={st.paused} muted={!sound} width={width} height={height} onWatched={onWatched(item.id)} onFail={() => setBroken((b) => ({ ...b, [item.id]: true }))} />
                : <View style={{ width, height, backgroundColor: c.obsidian, alignItems: 'center', justifyContent: 'center', padding: sp.xl }}><Text style={{ color: c.faint, textAlign: 'center' }}>{broken[item.id] ? 'This video could not be played.' : ' '}</Text></View>}
            </Pressable>
          );
        }}
      />

      {/* Everything below is hidden while the video plays. It appears only on pause and cannot be tapped while hidden. */}
      <Animated.View testID="motion-controls" pointerEvents={shown ? 'box-none' : 'none'} style={{ position: 'absolute', left: 0, right: 0, top: 0, bottom: 0, opacity: fade }}>
        <View pointerEvents="none" style={{ position: 'absolute', left: 0, right: 0, bottom: 0, height: height * 0.5, backgroundColor: 'rgba(0,0,0,0.55)' }} />
        <View pointerEvents="none" style={{ position: 'absolute', left: 0, right: 0, top: 0, height: 120, backgroundColor: 'rgba(0,0,0,0.4)' }} />
        <Pressable onPress={() => router.back()} accessibilityLabel="Close Motion" accessibilityRole="button" style={{ position: 'absolute', top: insets.top + sp.md, left: sp.lg, padding: sp.sm }}>
          <Text style={{ color: '#fff', fontSize: 22 }}>✕</Text>
        </Pressable>
        <Text style={{ position: 'absolute', top: insets.top + sp.md + 6, alignSelf: 'center', color: '#fff', fontWeight: '800', letterSpacing: 1 }}>PAUSED</Text>
        {cur ? (
          <>
            <View style={{ position: 'absolute', right: sp.md, bottom: insets.bottom + 110, gap: sp.lg, alignItems: 'center' }}>
              <Act label="Appreciate" icon="heart" on={!!liked[cur.id]} n={cur.reactions.length + (liked[cur.id] && !cur.reactions.some((x) => x.user_id === uid) ? 1 : 0) - (!liked[cur.id] && cur.reactions.some((x) => x.user_id === uid) ? 1 : 0)} onPress={() => like(cur)} />
              <Act label="Discuss" icon="chat" n={cur.comments?.[0]?.count ?? 0} onPress={() => setComments(cur.id)} />
              <Act label="Circulate" icon="send" onPress={() => share(cur)} />
              <Act label="Bookmark" icon="bookmark" on={!!saved[cur.id]} onPress={() => save(cur)} />
              <Act label="More options" icon="more" onPress={() => setMore(cur.id)} />
            </View>
            <View style={{ position: 'absolute', left: sp.lg, right: 84, bottom: insets.bottom + sp.xl, gap: sp.sm }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: sp.md }}>
                <Pressable onPress={() => router.push(cur.company_id ? `/company/${cur.company_id}` : `/person/${cur.author_id}`)} accessibilityLabel="Open creator profile"><Avatar name={cur.company?.name ?? cur.author?.full_name ?? '?'} path={cur.company?.logo_path ?? cur.author?.avatar_path} size={44} /></Pressable>
                <View style={{ flex: 1 }}>
                  <Text style={{ color: '#fff', fontWeight: '800', fontSize: 15 }} numberOfLines={1}>{cur.company?.name ?? cur.author?.full_name ?? 'Member'}</Text>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }} accessible accessibilityLabel={`Views: ${cur.view_count}`}><Text style={{ color: 'rgba(255,255,255,0.7)', fontSize: 12 }} numberOfLines={1}>{ago(cur.created_at)} ·</Text><Tip label="Views"><Glyph name="eye" size={14} color={c.muted} /></Tip><Text style={{ color: 'rgba(255,255,255,0.7)', fontSize: 12 }}>{compact(cur.view_count)}</Text></View>
                </View>
                {cur.author_id !== uid ? <Pressable onPress={() => follow(cur)} accessibilityRole="button" style={{ paddingHorizontal: 14, paddingVertical: 8, borderRadius: r.pill, borderWidth: 1, borderColor: '#fff', backgroundColor: followed[cur.author_id] ? 'transparent' : '#fff' }}><Text style={{ color: followed[cur.author_id] ? '#fff' : '#000', fontWeight: '800', fontSize: 12.5 }}>{followed[cur.author_id] ? 'Following' : 'Follow'}</Text></Pressable> : null}
              </View>
              {cur.title ? <Text style={{ color: '#fff', fontWeight: '800', fontSize: 16 }}>{cur.title}</Text> : null}
              <Text style={{ color: '#fff', lineHeight: 20 }} numberOfLines={5}>{cur.body}</Text>
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
                <Text style={{ color: c.amethystBright, fontWeight: '700', fontSize: 12.5 }}>{FORMAT_LABEL[cur.topic] ?? cur.topic[0].toUpperCase() + cur.topic.slice(1)}</Text>
                {cur.tags.map((t) => <Text key={t} style={{ color: c.amethystBright, fontSize: 12.5 }} onPress={() => router.push({ pathname: '/search', params: { q: t } })}>#{t}</Text>)}
              </View>
              <Text style={{ color: 'rgba(255,255,255,0.65)', fontSize: 12 }}>♪ Original audio · {cur.company?.name ?? cur.author?.full_name ?? 'Member'}</Text>
            </View>
          </>
        ) : null}
      </Animated.View>
      {notice ? <Pressable onPress={() => setNotice(null)} style={{ position: 'absolute', top: insets.top + 64, alignSelf: 'center', backgroundColor: 'rgba(21,26,34,0.95)', paddingHorizontal: sp.lg, paddingVertical: sp.md, borderRadius: r.md, maxWidth: width - 40 }}><Text style={{ color: '#fff' }}>{notice}</Text></Pressable> : null}

      <CommentsSheet postId={comments} onClose={() => setComments(null)} uid={uid} blocked={blocked} owner={list.find((x) => x.id === comments)?.author_id === uid} />
      <Sheet open={!!more} onClose={() => setMore(null)} title="More options">
        {cur ? (<>
          <Button title="Hide this video" kind="secondary" onPress={() => hide(cur)} />
          <Button title="Report this video" kind="secondary" onPress={() => report(cur)} />
          {cur.author_id === uid ? <Button title="Delete video" kind="danger" onPress={() => remove(cur)} /> : null}
        </>) : null}
      </Sheet>
    </View>
  );
}

function Act({ icon, label, n, on, onPress }: { icon: string; label: string; n?: number; on?: boolean; onPress: () => void }) {
  const name = icon === 'more' ? null : icon;
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={label} hitSlop={6} style={{ alignItems: 'center', gap: 2, minWidth: 48 }}>
      <Tip label={label}>{name ? <Glyph name={name} size={28} color={on ? c.amethystBright : c.muted} /> : <Text style={{ color: c.muted, fontSize: 28 }}>⋯</Text>}</Tip>
      {n != null ? <Text style={{ color: on ? c.amethystBright : c.muted, fontSize: 12, fontWeight: '700' }}>{compact(Math.max(0, n))}</Text> : null}
    </Pressable>
  );
}

function CommentsSheet({ postId, onClose, uid, blocked, owner }: { postId: string | null; onClose: () => void; uid: string; blocked: string | null; owner: boolean }) {
  const [rows, setRows] = useState<Cm[]>([]);
  const [text, setText] = useState('');
  const [reply, setReply] = useState<Cm | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const reload = useCallback(async () => {
    if (!postId) return;
    const res = await supabase.from('comments').select('id,user_id,body,created_at,parent_id, author:profiles(full_name,avatar_path)').eq('post_id', postId).order('created_at');
    if (res.error) setErr(errorText(res.error)); else setRows(res.data as unknown as Cm[]);
  }, [postId]);
  useEffect(() => { setRows([]); setErr(null); setText(''); setReply(null); reload(); }, [reload]);
  const top = useMemo(() => rows.filter((x) => !x.parent_id), [rows]);
  async function send() {
    if (blocked) return setErr(blocked);
    const { error } = await supabase.from('comments').insert({ post_id: postId, body: text.trim(), parent_id: reply?.id ?? null });
    if (error) return setErr(errorText(error));
    setText(''); setReply(null); setErr(null); reload();
  }
  async function del(id: string) { const { error } = await supabase.from('comments').delete().eq('id', id); setErr(error ? errorText(error) : null); reload(); }
  const line = (x: Cm, sub: boolean) => (
    <View key={x.id} style={{ flexDirection: 'row', gap: sp.md, marginLeft: sub ? 40 : 0 }}>
      <Avatar name={x.author?.full_name ?? '?'} path={x.author?.avatar_path} size={sub ? 26 : 32} />
      <View style={{ flex: 1, gap: 2 }}>
        <Text style={{ color: c.ink, fontWeight: '700', fontSize: 13 }}>{x.author?.full_name ?? 'Member'} <Text style={{ color: c.faint, fontWeight: '500' }}>· {ago(x.created_at)}</Text></Text>
        <Text style={{ color: c.muted, lineHeight: 19 }}>{x.body}</Text>
        <View style={{ flexDirection: 'row', gap: sp.lg }}>
          {!sub ? <Text onPress={() => setReply(x)} style={{ color: c.faint, fontSize: 12 }}>Reply</Text> : null}
          {x.user_id === uid || owner ? <Text onPress={() => del(x.id)} style={{ color: c.faint, fontSize: 12 }}>Delete</Text> : null}
        </View>
      </View>
    </View>
  );
  return (
    <Sheet open={!!postId} onClose={onClose} title="Discussion" subtitle={`${rows.length}`}>
      {top.length === 0 ? <Text style={{ color: c.faint }}>No discussion yet. Start it.</Text> : top.map((x) => (<View key={x.id} style={{ gap: sp.sm }}>{line(x, false)}{rows.filter((y) => y.parent_id === x.id).map((y) => line(y, true))}</View>))}
      {reply ? <Text style={{ color: c.faint, fontSize: 12.5 }}>Replying to {reply.author?.full_name ?? 'a member'} · <Text onPress={() => setReply(null)} style={{ color: c.amethystBright }}>cancel</Text></Text> : null}
      <Field label={reply ? 'Your reply' : 'Add to the discussion'} value={text} onChangeText={setText} multiline maxLength={1000} />
      <ErrorText text={err} />
      <Button title={reply ? 'Reply' : 'Discuss'} size="sm" disabled={!text.trim()} onPress={send} />
    </Sheet>
  );
}
