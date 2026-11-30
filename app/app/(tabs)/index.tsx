import { router, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { FlatList, RefreshControl, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Header } from '../../src/components/Header';
import { PostCard } from '../../src/components/PostCard';
import { StoryRow } from '../../src/components/StoryRow';
import { Button, Empty, ErrorText } from '../../src/components/ui';
import { useUserId } from '../../src/lib/auth';
import { errorText, supabase } from '../../src/lib/supabase';
import type { Company, Post } from '../../src/lib/types';
import { c, NAV_CLEARANCE, s } from '../../src/theme';

const PAGE = 10;

export default function Home() {
  const uid = useUserId();
  const insets = useSafeAreaInsets();
  const [companies, setCompanies] = useState<Pick<Company, 'id' | 'name' | 'logo_path' | 'verified'>[]>([]);
  const [posts, setPosts] = useState<Post[]>([]);
  const [following, setFollowing] = useState<Set<string>>(new Set());
  const [loading, setLoading] = useState(true);
  const [more, setMore] = useState(true);
  const [err, setErr] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true); setErr(null);
    const [cs, ps, fs] = await Promise.all([
      supabase.from('companies').select('id,name,logo_path,verified').eq('status', 'approved').order('created_at', { ascending: false }).limit(30),
      supabase.from('posts').select('*, company:companies(id,name,logo_path,verified,short_description)').order('created_at', { ascending: false }).range(0, PAGE - 1),
      supabase.from('follows').select('company_id').eq('user_id', uid),
    ]);
    const e = cs.error || ps.error || fs.error;
    if (e) setErr(errorText(e));
    setCompanies(cs.data ?? []);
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

  return (
    <View style={{ flex: 1, backgroundColor: c.obsidian, paddingTop: insets.top }}>
      <Header variant="home" />
      <FlatList
        data={posts}
        keyExtractor={(p) => p.id}
        contentContainerStyle={{ paddingHorizontal: s(4), paddingBottom: NAV_CLEARANCE + insets.bottom, gap: s(4) }}
        refreshControl={<RefreshControl refreshing={loading} onRefresh={load} tintColor={c.amethystBright} />}
        onEndReached={loadMore}
        onEndReachedThreshold={0.5}
        ListHeaderComponent={
          <View style={{ gap: s(3), paddingBottom: s(1) }}>
            <StoryRow items={companies.map((co) => ({ id: co.id, name: co.name, image_path: co.logo_path, verified: co.verified, onPress: () => router.push(`/company/${co.id}`) }))} />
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
