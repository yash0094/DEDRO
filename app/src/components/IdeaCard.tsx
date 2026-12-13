import { router } from 'expo-router';
import { useState } from 'react';
import { Image, Pressable, Text, View } from 'react-native';
import type { Idea } from '../lib/types';
import { errorText, mediaUrl, supabase } from '../lib/supabase';
import { c } from '../theme';
import { SafetyMenu } from './SafetyMenu';

export function ago(iso: string) {
  const m = Math.max(1, Math.round((Date.now() - new Date(iso).getTime()) / 60000));
  return m < 60 ? `${m}m` : m < 1440 ? `${Math.round(m / 60)}h` : `${Math.round(m / 1440)}d`;
}

export function Avatar({ name, path, size = 38 }: { name: string; path: string | null; size?: number }) {
  return path
    ? <Image source={{ uri: mediaUrl(path) }} style={{ width: size, height: size, borderRadius: size / 2 }} />
    : <View style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: c.amethystDeep, alignItems: 'center', justifyContent: 'center' }}>
        <Text style={{ color: c.ink, fontWeight: '700' }}>{(name || '?').slice(0, 1).toUpperCase()}</Text>
      </View>;
}

export function IdeaCard({ idea, mine, liked, onLike, onChanged, canRemove = false }: {
  idea: Idea; mine: boolean; liked: boolean; onLike: () => void; onChanged: () => void; canRemove?: boolean;
}) {
  const name = idea.author?.full_name || 'Member';
  const [sure, setSure] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  // Authors can delete their own post. Community owners and moderators can remove anyone's post in their community (the database enforces this).
  async function remove() {
    setErr(null);
    const { error } = await supabase.from('ideas').delete().eq('id', idea.id);
    if (error) { setErr(errorText(error)); return; }
    setSure(false); onChanged();
  }
  return (
    <View style={{ flexDirection: 'row', gap: 12, paddingVertical: 14, borderBottomWidth: 1, borderBottomColor: c.line }}>
      <Avatar name={name} path={idea.author?.avatar_path ?? null} />
      <View style={{ flex: 1, gap: 6 }}>
        <View style={{ flexDirection: 'row', gap: 6, alignItems: 'center', flexWrap: 'wrap' }}>
          <Text style={{ color: c.ink, fontWeight: '700' }}>{name}</Text>
          {idea.author?.username ? <Text style={{ color: c.muted }}>@{idea.author.username}</Text> : null}
          <Text style={{ color: c.muted }}>· {ago(idea.created_at)}</Text>
          {idea.community_id ? null : <Text style={{ color: c.amethystBright, fontSize: 11 }}>#{idea.channel}</Text>}
        </View>
        <Pressable onPress={() => router.push(`/idea/${idea.id}`)}>
          <Text style={{ color: c.ink, lineHeight: 19.5 }}>{idea.body}</Text>
        </Pressable>
        <View style={{ flexDirection: 'row', gap: 22, alignItems: 'center' }}>
          <Pressable onPress={() => router.push(`/idea/${idea.id}`)} hitSlop={8}>
            <Text style={{ color: c.muted }}>💬 {idea.reply_count}</Text>
          </Pressable>
          <Pressable onPress={onLike} hitSlop={8} accessibilityLabel={liked ? 'Unlike' : 'Like'}>
            <Text style={{ color: liked ? c.amethystBright : c.muted, fontWeight: liked ? '800' : '400' }}>{liked ? '♥' : '♡'} {idea.like_count}</Text>
          </Pressable>
        </View>
        {!mine ? <SafetyMenu type="idea" id={idea.id} authorId={idea.author_id} onBlocked={onChanged} /> : null}
        {mine || canRemove ? (
          sure ? (
            <View style={{ flexDirection: 'row', gap: 16, alignItems: 'center' }}>
              <Text style={{ color: c.muted }}>{mine ? 'Delete your post?' : 'Remove this post from the community?'}</Text>
              <Pressable onPress={remove} hitSlop={8}><Text style={{ color: c.loss, fontWeight: '700' }}>Yes, {mine ? 'delete' : 'remove'}</Text></Pressable>
              <Pressable onPress={() => setSure(false)} hitSlop={8}><Text style={{ color: c.muted }}>Cancel</Text></Pressable>
            </View>
          ) : (
            <Pressable onPress={() => setSure(true)} hitSlop={8} accessibilityLabel={mine ? 'Delete my post' : 'Remove post'}><Text style={{ color: c.muted, fontSize: 12 }}>{mine ? 'Delete' : 'Remove (moderator)'}</Text></Pressable>
          )
        ) : null}
        {err ? <Text style={{ color: c.loss }}>{err}</Text> : null}
      </View>
    </View>
  );
}
