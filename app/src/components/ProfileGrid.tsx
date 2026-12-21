import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { Image, Pressable, Text, View, useWindowDimensions } from 'react-native';
import { DOC_FORMATS, type GridTab } from '../lib/credo';
import { mediaUrl, supabase } from '../lib/supabase';
import { rows } from '../lib/useLoad';
import { c, MAX_W, r, sp } from '../theme';
import { Button, Empty, ErrorText, Shimmer } from './ui';

type Tile = { id: string; title: string; body: string; format: string; image_paths: string[]; cover_path: string | null; video_path: string | null };
const PAGE = 12;
const COLS = 'id,title,body,format,image_paths,cover_path,video_path';
const EMPTY: Record<GridTab, [string, string]> = {
  posts: ['No posts yet', 'Posts appear here.'], videos: ['No videos yet', 'Motion videos appear here.'],
  saved: ['Nothing saved', 'Posts you save show up here. Only you can see this.'], documents: ['No documents yet', 'Articles, knowledge drops and infographics appear here.'],
};

/** The content grid under the profile header. Loads one page at a time and only when its tab is opened. */
export function ProfileGrid({ userId, tab, own }: { userId: string; tab: GridTab; own: boolean }) {
  const { width } = useWindowDimensions();
  const [items, setItems] = useState<Tile[] | null>(null);
  const [more, setMore] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  async function fetchPage(offset: number): Promise<Tile[]> {
    if (tab === 'saved') {
      if (!own) return [];                       // saved posts are private; the database also only returns your own bookmarks
      const b = await supabase.from('bookmarks').select(`post:posts(${COLS})`).eq('user_id', userId).order('created_at', { ascending: false }).range(offset, offset + PAGE - 1);
      return (rows(b) as unknown as { post: Tile | null }[]).map((x) => x.post).filter(Boolean) as Tile[];
    }
    let qy = supabase.from('posts').select(COLS).eq('author_id', userId).eq('held', false).order('created_at', { ascending: false });
    if (tab === 'videos') qy = qy.eq('format', 'video'); else if (tab === 'documents') qy = qy.in('format', DOC_FORMATS);
    return rows(await qy.range(offset, offset + PAGE - 1)) as Tile[];
  }
  useEffect(() => {
    let live = true; setItems(null); setErr(null);
    fetchPage(0).then((l) => { if (live) { setItems(l); setMore(l.length === PAGE); } }).catch((e) => { if (live) { setErr(String(e?.message ?? e)); setItems([]); } });
    return () => { live = false; };
  }, [userId, tab, own]);
  async function next() {
    if (!items) return; setBusy(true);
    try { const l = await fetchPage(items.length); setItems([...items, ...l]); setMore(l.length === PAGE); } catch (e) { setErr(String((e as Error).message ?? e)); }
    setBusy(false);
  }

  const size = Math.floor((Math.min(width, MAX_W) - sp.lg * 2 - 4) / 3);
  if (items === null) return <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 2 }}>{[0, 1, 2].map((i) => <Shimmer key={i} width={size} height={size} radius={4} />)}</View>;
  return (
    <View style={{ gap: sp.md }}>
      <ErrorText text={err} />
      {items.length === 0 ? <Empty title={EMPTY[tab][0]} body={EMPTY[tab][1]} icon={tab === 'videos' ? 'rocket' : tab === 'saved' ? 'bookmark' : tab === 'documents' ? 'doc' : 'chat'} /> : (
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 2 }}>
          {items.map((t) => {
            const img = t.cover_path ?? t.image_paths?.[0] ?? null;
            return (
              <Pressable key={t.id} onPress={() => router.push(`/post/${t.id}`)} accessibilityRole="button" accessibilityLabel={t.title || t.body.slice(0, 60) || 'Post'}
                style={{ width: size, height: size, backgroundColor: c.surface2, borderRadius: r.xs, overflow: 'hidden', padding: img ? 0 : 8, justifyContent: 'center' }}>
                {img ? <Image source={{ uri: mediaUrl(img) }} style={{ width: size, height: size }} />
                  : <Text style={{ color: c.muted, fontSize: 12, lineHeight: 16 }} numberOfLines={5}>{t.title || t.body}</Text>}
                {t.format === 'video' ? <Text style={{ position: 'absolute', right: 6, top: 4, color: '#fff', fontSize: 14 }}>▶</Text> : null}
              </Pressable>
            );
          })}
        </View>
      )}
      {more ? <Button title="Load more" kind="secondary" busy={busy} onPress={next} /> : null}
    </View>
  );
}
