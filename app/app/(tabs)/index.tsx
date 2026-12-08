import { router, useFocusEffect } from 'expo-router';
import { useCallback, useMemo, useState } from 'react';
import { FlatList, RefreshControl, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Header } from '../../src/components/Header';
import { PostCard } from '../../src/components/PostCard';
import { NearMe, type NearCompany } from '../../src/components/NearMe';
import { StoryRow } from '../../src/components/StoryRow';
import { Button, Empty, ErrorText } from '../../src/components/ui';
import { useUserId } from '../../src/lib/auth';
import { errorText, supabase } from '../../src/lib/supabase';
import type { Post } from '../../src/lib/types';
import { makeNavScroll } from '../../src/lib/navbar';
import { c, NAV_CLEARANCE, s } from '../../src/theme';

const PAGE = 10;

export default function Home() {
  const uid = useUserId();
  const insets = useSafeAreaInsets();
  const navScroll = useMemo(() => makeNavScroll(), []);
  const [companies, setCompanies] = useState<NearCompany[]>([]);
  const [posts, setPosts] = useState<Post[]>([]);
  const [following, setFollowing] = useState<Set<string>>(new Set());
  const [loading, setLoading] = useState(true);
  const [more, setMore] = useState(true);
  const [err, setErr] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true); setErr(null);
    const base = () => supabase.from('companies');
    // lat/lng are optional columns: if they are not added yet, fall back to the plain list.
    const withPlace = await base().select('id,name,logo_path,verified,lat,lng').eq('status', 'approved').order('created_at', { ascending: false }).limit(60);
    const cs = withPlace.error
      ? await base().select('id,name,logo_path,verified').eq('status', 'approved').order('created_at', { ascending: false }).limit(60)
      : withPlace;
    const [ps, fs] = await Promise.all([
      supabase.from('posts').select('*, company:companies(id,name,logo_path,verified,short_description)').order('created_at', { ascending: false }).range(0, PAGE - 1),
      supabase.from('follows').select('company_id').eq('user_id', uid),
    ]);
    const e = cs.error || ps.error || fs.error;
    if (e) setErr(errorText(e));
    setCompanies((cs.data as unknown as NearCompany[]) ?? []);
    setPosts((ps.data as Post[]) ?? []);
    setMore((ps.data?.length ?? 0) === PAGE);
    setFollowing(new Set((fs.data ?? []).map((f) => f.company_id)));
    setLoading(false);
  }, [uid]);

  useFocusEffect(useCallback(() => { load(); }, [load]));

  async function loadMore() {
    if (!more || loading) return;
    const { data } = await supabase.from('posts').select('*, company:companies(id,name,logo_path,verified,short_description)')
      .order('created_at', { ascending: false }).range(posts.length, posts.length + PAGE - 1);
    const seen = new Set(posts.map((p) => p.id));
    setPosts([...posts, ...((data as Post[]) ?? []).filter((p) => !seen.has(p.id))]);
    setMore((data?.length ?? 0) === PAGE);
  }

  async function toggleFollow(companyId: string, next: boolean) {
    const q = next
      ? supabase.from('follows').insert({ user_id: uid, company_id: companyId })
      : supabase.from('follows').delete().eq('user_id', uid).eq('company_id', companyId);
    const { error } = await q;
    if (error) return setErr(errorText(error));
    setFollowing((prev) => { const n = new Set(prev); next ? n.add(companyId) : n.delete(companyId); return n; });
  }

  // Stories = companies you follow. Until you follow someone, show the newest companies so the row is never empty.
  const followed = companies.filter((co) => following.has(co.id));
  const stories = followed.length ? followed : companies.slice(0, 12);

  return (
    <View style={{ flex: 1, backgroundColor: c.obsidian, paddingTop: insets.top }}>
      <Header variant="home" />
      <FlatList
        data={posts}
        keyExtractor={(p) => p.id}
        contentContainerStyle={{ paddingHorizontal: s(4), paddingBottom: NAV_CLEARANCE + insets.bottom, gap: s(4) }}
        {...navScroll}
        refreshControl={<RefreshControl refreshing={loading} onRefresh={load} tintColor={c.amethystBright} />}
        onEndReached={loadMore}
        onEndReachedThreshold={0.5}
        ListHeaderComponent={
          <View style={{ gap: s(3), paddingBottom: s(1) }}>
            <StoryRow items={stories.map((co) => ({ id: co.id, name: co.name, image_path: co.logo_path, verified: co.verified, onPress: () => router.push(`/company/${co.id}`) }))} />
            {following.size === 0 && !loading ? (
              <View style={{ backgroundColor: c.surface, borderRadius: 16, borderWidth: 1, borderColor: c.line, padding: 14, gap: 4 }}>
                <Text style={{ color: c.ink, fontWeight: '800' }}>Welcome to DEDRO</Text>
                <Text style={{ color: c.muted, lineHeight: 20 }}>1. Follow a few companies below. They show up here as stories.{'\n'}2. Open the three dots on Profile to find Work & Earn and Community.{'\n'}3. Tap "Businesses near me" to find verified businesses around you.</Text>
              </View>
            ) : null}
            <NearMe companies={companies} />
            <ErrorText text={err} />
          </View>
        }
        ListEmptyComponent={loading ? null : (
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
        ListFooterComponent={posts.length ? <Text style={{ color: c.muted, textAlign: 'center', padding: 12 }}>{more ? '' : "You're all caught up"}</Text> : null}
      />
    </View>
  );
}
