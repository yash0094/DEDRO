import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { Header } from '../../src/components/Header';
import { Glyph } from '../../src/components/icons';
import { IDEA_SELECT, IdeaCard } from '../../src/components/IdeaCard';
import { Empty, ErrorText, Screen, Segmented, Shimmer } from '../../src/components/ui';
import { useAuth } from '../../src/lib/auth';
import { type Idea } from '../../src/lib/ideas';
import { supabase } from '../../src/lib/supabase';
import { rows, useLoad } from '../../src/lib/useLoad';
import { c, r, sp } from '../../src/theme';

/** Ideas tab: pitch an idea, explore others, see your pitches and the ideas you backed. */
export default function Ideas() {
  const { uid, isGuest } = useAuth();
  const [tab, setTab] = useState<'explore' | 'mine' | 'liked'>('explore');
  const d = useLoad(async () => {
    const [all, cnt, liked] = await Promise.all([
      supabase.from('ideas').select(IDEA_SELECT).order('created_at', { ascending: false }).limit(200),
      supabase.rpc('idea_interest_counts'),
      supabase.from('idea_interests').select('idea_id').eq('user_id', uid),
    ]);
    const counts = new Map<string, number>(((cnt.data ?? []) as { idea_id: string; n: number }[]).map((x) => [x.idea_id, Number(x.n)]));
    return { all: rows(all) as unknown as Idea[], counts, liked: new Set(rows(liked).map((x) => x.idea_id as string)) };
  }, [uid]);
  const list = (d.data?.all ?? []).filter((x) => tab === 'mine' ? x.created_by === uid : tab === 'liked' ? d.data!.liked.has(x.id) : x.status !== 'closed');

  return (
    <Screen header={<Header />}>
      <Pressable onPress={() => router.push('/idea/new')} disabled={isGuest} accessibilityRole="button" accessibilityLabel="Pitch your idea"
        style={({ pressed }) => ({ borderRadius: 18, padding: sp.lg, gap: 8, backgroundColor: pressed ? c.elevated : c.active })}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: sp.md }}>
          <View style={{ width: 46, height: 46, borderRadius: 14, backgroundColor: c.amethyst, alignItems: 'center', justifyContent: 'center' }}><Glyph name="bulb" size={24} color={c.obsidian} sw={2} /></View>
          <View style={{ flex: 1 }}>
            <Text accessibilityRole="header" style={{ color: c.ink, fontSize: 19, fontWeight: '800' }}>Pitch your idea</Text>
            <Text style={{ color: c.muted, fontSize: 13 }}>{isGuest ? 'Sign in to pitch.' : 'Problem, solution, done. Two minutes.'}</Text>
          </View>
          <Glyph name="plus" size={22} color={c.amethystBright} sw={2.2} />
        </View>
        <Text style={{ color: c.faint, fontSize: 12, lineHeight: 17 }}>Others can show interest and connect with you. DEDRO shortlists ideas to pitch at Founder Meetups.</Text>
      </Pressable>
      <Segmented value={tab} onChange={setTab} options={[['explore', 'Explore'], ['mine', 'My ideas'], ['liked', 'Interested']]} />
      <ErrorText text={d.err} />
      {!d.data && !d.err ? <Shimmer width="100%" height={160} radius={12} /> : list.length === 0 ? (
        <Empty icon="bulb" title={tab === 'mine' ? 'No ideas pitched yet' : tab === 'liked' ? 'Nothing here yet' : 'No ideas yet'}
          body={tab === 'liked' ? 'Tap “I’m interested” on an idea and it shows here.' : 'Be the first. Pitch an idea in two minutes.'} />
      ) : list.map((x) => <IdeaCard key={x.id} x={x} n={d.data!.counts.get(x.id) ?? 0} mine={x.created_by === uid} />)}
    </Screen>
  );
}
