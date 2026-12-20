import { router } from 'expo-router';
import { Pressable, Text, View } from 'react-native';
import { STATUS_LABEL, type Idea } from '../lib/ideas';
import { c, r, sp } from '../theme';
import { Glyph } from './icons';
import { ago } from './kit';
import { Badge } from './ui';

export const IDEA_SELECT = 'id,created_by,title,problem,solution,details,category,needs,status,created_at,author:profiles!ideas_created_by_fkey(full_name,avatar_path,kyc_verified)';

/** One idea in a list: name, category, status, the problem, what help they need and how many are interested. */
export function IdeaCard({ x, n, mine }: { x: Idea; n: number; mine?: boolean }) {
  return (
    <Pressable onPress={() => router.push(`/idea/${x.id}`)} accessibilityRole="button" accessibilityLabel={`${x.title}. ${x.category}. ${n} interested`}
      style={({ pressed }) => ({ padding: sp.lg, gap: 8, borderRadius: r.md, backgroundColor: pressed ? c.elevated : c.surface })}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
        <Text style={{ color: c.amethystBright, fontSize: 11.5, fontWeight: '800', letterSpacing: 0.8 }}>{x.category.toUpperCase()}</Text>
        {x.status !== 'open' ? <Badge label={STATUS_LABEL[x.status]} tone={x.status === 'shortlisted' ? 'caution' : 'neutral'} /> : null}
      </View>
      <Text style={{ color: c.ink, fontSize: 16, fontWeight: '800' }} numberOfLines={2}>{x.title}</Text>
      <Text style={{ color: c.muted, fontSize: 13, lineHeight: 19 }} numberOfLines={2}>{x.problem}</Text>
      {x.needs.length ? <Text style={{ color: c.faint, fontSize: 12 }} numberOfLines={1}>Needs: {x.needs.join(' · ')}</Text> : null}
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
        <Glyph name="heart" size={14} color={n ? c.gold : c.faint} />
        <Text style={{ color: c.faint, fontSize: 12 }}>{n} interested · {mine ? 'your idea' : x.author?.full_name || 'Member'} · {ago(x.created_at)}</Text>
      </View>
    </Pressable>
  );
}

