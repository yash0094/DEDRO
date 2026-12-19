import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { FlatList, RefreshControl, Text, View, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { HomeDashboard } from '../../src/components/HomeDashboard';
import { Header } from '../../src/components/Header';
import { PostCard } from '../../src/components/PostCard';
import { type NearCompany } from '../../src/components/NearMe';
import { StoryRow } from '../../src/components/StoryRow';
import { PostSkeleton } from '../../src/components/Skeleton';
import { Button, Chip, Empty, ErrorText, Segmented } from '../../src/components/ui';
import { useUserId } from '../../src/lib/auth';
import { errorText, supabase } from '../../src/lib/supabase';
import type { Post } from '../../src/lib/types';
import { makeNavScroll } from '../../src/lib/navbar';
import { rankPosts } from '../../src/lib/rank';
import { bp, c, MAX_W, NAV_CLEARANCE, s, sp } from '../../src/theme';

const PAGE = 10;
const POOL = 60;
const FRESH_MS = 60_000;

// Remembers the last Home data while the app is open, so coming back to Home is instant and the
// feed does not reshuffle every time you return from another screen.
type HomeCache = { uid: string; at: number; companies: NearCompany[]; ranked: Post[]; following: Set<string> };
let cache: HomeCache | null = null;

export default function Home() {
  const uid = useUserId();
  const insets = useSafeAreaInsets();
  const navScroll = useMemo(() => makeNavScroll(), []);
  const hit = cache && cache.uid === uid ? cache : null;
  const [companies, setCompanies] = useState<NearCompany[]>(hit?.companies ?? []);
  const [ranked, setRanked] = useState<Post[]>(hit?.ranked ?? []);
  const [shown, setShown] = useState(PAGE);
  const [following, setFollowing] = useState<Set<string>>(hit?.following ?? new Set());
  const [loading, setLoading] = useState(!hit);
  const [refreshing, setRefreshing] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const params = useLocalSearchParams<{ mode?: string }>();
  const [mode, setMode] = useState<'dashboard' | 'feed'>(params.mode === 'feed' ? 'feed' : 'dashboard');
  useEffect(() => { if (params.mode === 'feed' || params.mode === 'dashboard') setMode(params.mode); }, [params.mode]);
  const [filter, setFilter] = useState<'foryou' | 'following'>('foryou');
  const { width } = useWindowDimensions();

  const load = useCallback(async (manual = false) => {
    if (manual) setRefreshing(true);
    else if (!(cache && cache.uid === uid)) setLoading(true);
    setErr(null);
    const base = () => supabase.from('companies');
    // lat/lng are optional columns: if they are not added yet, fall back to the plain list.
    const withPlace = await base().select('id,name,logo_path,verified,lat,lng').eq('status', 'approved').order('created_at', { ascending: false }).limit(60);
    const cs = withPlace.error
      ? await base().select('id,name,logo_path,verified').eq('status', 'approved').order('created_at', { ascending: false }).limit(60)
      : withPlace;
    const [ps, fs] = await Promise.all([
      supabase.from('posts').select('*, company:companies(id,name,logo_path,verified,short_description)').order('created_at', { ascending: false }).limit(POOL),
      supabase.from('follows').select('company_id').eq('user_id', uid),
    ]);
    const lk = await supabase.from('post_likes').select('post_id').eq('user_id', uid);
    const e = cs.error || ps.error || fs.error;
    if (e) { setErr(errorText(e)); setLoading(false); setRefreshing(false); return; }
    const cos = (cs.data as unknown as NearCompany[]) ?? [];
    setCompanies(cos);
    const pool = (ps.data as Post[]) ?? [];
    const follow = new Set((fs.data ?? []).map((f) => f.company_id as string));
    const likedIds = new Set((lk.data ?? []).map((l) => l.post_id as string));
    const likedCompanies = new Set(pool.filter((p) => likedIds.has(p.id)).map((p) => p.company_id));
    const order = rankPosts(pool, { following: follow, likedCompanies });
    setRanked(order);
    setShown(PAGE);
    setFollowing(follow);
    cache = { uid, at: Date.now(), companies: cos, ranked: order, following: follow };
    setLoading(false); setRefreshing(false);
  }, [uid]);

  // Reload when the screen opens, but only if the last load is older than a minute.
  useFocusEffect(useCallback(() => {
    if (!(cache && cache.uid === uid && Date.now() - cache.at < FRESH_MS)) load();
  }, [load, uid]));

  const visible = filter === 'following' ? ranked.filter((p) => following.has(p.company_id)) : ranked;
  const posts = mode === 'feed' ? visible.slice(0, shown) : [];
  const more = mode === 'feed' && shown < visible.length;
  function loadMore() {
    if (more && !loading) setShown((n) => n + PAGE);
  }

  async function toggleFollow(companyId: string, next: boolean) {
    const q = next
      ? supabase.from('follows').insert({ user_id: uid, company_id: companyId })
      : supabase.from('follows').delete().eq('user_id', uid).eq('company_id', companyId);
    const { error } = await q;
    if (error) return setErr(errorText(error));
    setFollowing((prev) => { const n = new Set(prev); next ? n.add(companyId) : n.delete(companyId); if (cache) cache.following = n; return n; });
  }

  // Stories = companies you follow. Until you follow someone, show the newest companies so the row is never empty.
  const followed = companies.filter((co) => following.has(co.id));
  const stories = followed.length ? followed : companies.slice(0, 12);

  return (
    <View style={{ flex: 1, backgroundColor: c.obsidian }}>
      <View style={{ paddingTop: insets.top, backgroundColor: c.midnight }}>
      <Header variant="home" />
      </View>
      <FlatList
        data={posts}
        keyExtractor={(p) => p.id}
        contentContainerStyle={{ paddingHorizontal: width >= bp.tablet ? sp.xl : sp.lg, paddingBottom: NAV_CLEARANCE + insets.bottom, gap: sp.lg, width: '100%', maxWidth: MAX_W, alignSelf: 'center' }}
        {...navScroll}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => load(true)} tintColor={c.amethystBright} />}
        onEndReached={loadMore}
        onEndReachedThreshold={0.5}
        ListHeaderComponent={
          <View style={{ gap: sp.lg, paddingBottom: s(1), paddingTop: sp.lg }}>
            <Segmented value={mode} onChange={setMode} options={[['dashboard', 'Dashboard'], ['feed', 'Feed']]} />
            {mode === 'dashboard' ? <HomeDashboard /> : (
              <>
                <StoryRow items={stories.map((co) => ({ id: co.id, name: co.name, image_path: co.logo_path, verified: co.verified, onPress: () => router.push(`/company/${co.id}`) }))} />
                <View style={{ flexDirection: 'row', gap: sp.sm, alignItems: 'center' }}>
                  <Chip label="For You" active={filter === 'foryou'} onPress={() => { setFilter('foryou'); setShown(PAGE); }} />
                  <Chip label={`Following ${following.size}`} active={filter === 'following'} onPress={() => { setFilter('following'); setShown(PAGE); }} />
                  <View style={{ flex: 1 }} />
                  <Text style={{ color: c.faint, fontSize: 12 }}>{visible.length} posts</Text>
                </View>
                {following.size === 0 && !loading ? (
                  <View style={{ backgroundColor: c.surface, borderRadius: 12, borderWidth: 1, borderColor: c.lineSubtle, padding: 14, gap: 4 }}>
                    <Text style={{ color: c.ink, fontWeight: '700' }}>Make this feed yours</Text>
                    <Text style={{ color: c.muted, lineHeight: 19 }}>Follow companies from their posts and they appear in Following and in the stories row.</Text>
                  </View>
                ) : null}
              </>
            )}
            <ErrorText text={err} />
          </View>
        }
        ListEmptyComponent={mode === 'dashboard' ? null : loading ? <View style={{ gap: s(4) }}><PostSkeleton /><PostSkeleton /></View> : (
          <Empty
            title="No advertisements yet"
            body="When registered companies publish image ads, they appear here."
            action={<View style={{ gap: 8, alignSelf: 'stretch' }}>
              <Button title="Register your company" onPress={() => router.push('/company/register')} />
              <Button title="Post an ad" kind="ghost" onPress={() => router.push('/company/post')} />
            </View>}
          />
        )}
        renderItem={({ item }) => <PostCard post={item} userId={uid} following={following.has(item.company_id)} onToggleFollow={toggleFollow} />}
        ListFooterComponent={mode === 'feed' && posts.length ? <Text style={{ color: c.muted, textAlign: 'center', padding: 12 }}>{more ? '' : "You're all caught up"}</Text> : null}
      />
    </View>
  );
}
