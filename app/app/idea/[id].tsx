import { router, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { Header } from '../../src/components/Header';
import { Avatar, ago } from '../../src/components/IdeaCard';
import { SafetyMenu } from '../../src/components/SafetyMenu';
import { Button, ErrorText, Field, Loading, Screen } from '../../src/components/ui';
import { useUserId } from '../../src/lib/auth';
import { hasAcceptedTerms } from '../../src/lib/safety';
import { errorText, supabase } from '../../src/lib/supabase';
import type { Idea, IdeaReply } from '../../src/lib/types';
import { c } from '../../src/theme';

const AUTHOR = 'author:profiles!author_id(id,full_name,username,avatar_path)';

export default function IdeaThread() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const uid = useUserId();
  const [idea, setIdea] = useState<Idea | null>(null);
  const [replies, setReplies] = useState<IdeaReply[]>([]);
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [gone, setGone] = useState(false);

  const load = useCallback(async () => {
    const [i, r] = await Promise.all([
      supabase.from('ideas').select(`*, ${AUTHOR}`).eq('id', id).maybeSingle(),
      supabase.from('idea_replies').select(`*, ${AUTHOR}`).eq('idea_id', id).order('created_at').limit(200),
    ]);
    if (i.error || r.error) return setErr(errorText(i.error || r.error));
    if (!i.data) return setGone(true);
    setIdea(i.data as unknown as Idea);
    setReplies((r.data as unknown as IdeaReply[]) ?? []);
  }, [id]);

  useEffect(() => {
    load();
    // Live updates: a new reply anywhere refreshes this thread.
    const ch = supabase.channel(`idea-${id}`)
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'idea_replies', filter: `idea_id=eq.${id}` }, () => load())
      .subscribe();
    return () => { supabase.removeChannel(ch); };
  }, [id, load]);

  async function reply() {
    const body = text.trim();
    if (!body) return;
    setBusy(true); setErr(null);
    if (!(await hasAcceptedTerms(uid))) { setBusy(false); return router.push('/terms'); }
    const { error } = await supabase.from('idea_replies').insert({ idea_id: id, body });
    setBusy(false);
    if (error) return setErr(errorText(error));
    setText(''); load();
  }

  async function remove(table: 'ideas' | 'idea_replies', rid: string) {
    const { error } = await supabase.from(table).delete().eq('id', rid);
    if (error) return setErr(errorText(error));
    if (table === 'ideas') router.back(); else load();
  }

  return (
    <Screen header={<Header variant="inner" title="Idea" />} withNav={false}>
      {gone ? <Text style={{ color: c.muted }}>This idea is no longer available.</Text> : !idea ? <Loading /> : (
        <>
          <View style={{ flexDirection: 'row', gap: 12 }}>
            <Avatar name={idea.author?.full_name ?? ''} path={idea.author?.avatar_path ?? null} size={44} />
            <View style={{ flex: 1, gap: 6 }}>
              <Text style={{ color: c.ink, fontWeight: '700' }}>{idea.author?.full_name || 'Member'} <Text style={{ color: c.muted, fontWeight: '400' }}>· {ago(idea.created_at)} · #{idea.channel}</Text></Text>
              <Text style={{ color: c.ink, fontSize: 14.5, lineHeight: 22 }}>{idea.body}</Text>
              <Text style={{ color: c.muted }}>♥ {idea.like_count}   💬 {idea.reply_count}</Text>
              {idea.author_id === uid
                ? <Pressable onPress={() => remove('ideas', idea.id)}><Text style={{ color: c.loss, fontSize: 11 }}>Delete my idea</Text></Pressable>
                : <SafetyMenu type="idea" id={idea.id} authorId={idea.author_id} onBlocked={() => router.back()} />}
            </View>
          </View>
          <View style={{ borderTopWidth: 1, borderTopColor: c.line }}>
            {replies.length === 0 ? <Text style={{ color: c.muted, paddingVertical: 14 }}>No replies yet. Start the conversation.</Text> : replies.map((r) => (
              <View key={r.id} style={{ flexDirection: 'row', gap: 10, paddingVertical: 12, borderBottomWidth: 1, borderBottomColor: c.line }}>
                <Avatar name={r.author?.full_name ?? ''} path={r.author?.avatar_path ?? null} size={32} />
                <View style={{ flex: 1, gap: 4 }}>
                  <Text style={{ color: c.ink, fontWeight: '600' }}>{r.author?.full_name || 'Member'} <Text style={{ color: c.muted, fontWeight: '400' }}>· {ago(r.created_at)}</Text></Text>
                  <Text style={{ color: c.ink, lineHeight: 18.5 }}>{r.body}</Text>
                  {r.author_id === uid
                    ? <Pressable onPress={() => remove('idea_replies', r.id)}><Text style={{ color: c.loss, fontSize: 11 }}>Delete</Text></Pressable>
                    : <SafetyMenu type="reply" id={r.id} authorId={r.author_id} onBlocked={load} />}
                </View>
              </View>
            ))}
          </View>
          <Field label="Your reply" value={text} onChangeText={setText} multiline maxLength={500} hint={`${text.length}/500`} />
          <ErrorText text={err} />
          <Button title="Reply" onPress={reply} busy={busy} disabled={!text.trim()} />
        </>
      )}
    </Screen>
  );
}
