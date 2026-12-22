import { useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Text, View } from 'react-native';
import { Header } from '../../src/components/Header';
import { ago, Avatar } from '../../src/components/kit';
import { PostCard, POST_SELECT, type FeedPost } from '../../src/components/PostCard';
import { ReportLink } from '../../src/components/ReportLink';
import { TextAction } from '../../src/components/TextAction';
import { Button, Card, Empty, ErrorText, Field, Screen, SectionHeader, Shimmer } from '../../src/components/ui';
import { useAuth } from '../../src/lib/auth';
import { errorText, supabase } from '../../src/lib/supabase';
import { rows, useLoad } from '../../src/lib/useLoad';
import { c, sp } from '../../src/theme';

type Comment = { id: string; user_id: string; body: string; created_at: string; author: { full_name: string; avatar_path: string | null } | null };

export default function PostPage() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { uid } = useAuth();
  const [text, setText] = useState('');
  const [err, setErr] = useState<string | null>(null);
  const d = useLoad(async () => {
    const [p, cm, bm] = await Promise.all([
      supabase.from('posts').select(POST_SELECT).eq('id', id).maybeSingle(),
      supabase.from('comments').select('*, author:profiles(full_name,avatar_path)').eq('post_id', id).order('created_at'),
      supabase.from('bookmarks').select('post_id').eq('user_id', uid).eq('post_id', id),
    ]);
    if (p.error) throw p.error;
    return { post: p.data as unknown as FeedPost | null, comments: rows(cm) as unknown as Comment[], saved: rows(bm).length > 0 };
  }, [id, uid]);
  async function send() {
    const { error } = await supabase.from('comments').insert({ post_id: id, body: text.trim() });
    if (error) return setErr(errorText(error));
    setText(''); d.reload();
  }
  return (
    <Screen header={<Header variant="inner" />} withNav={false}>
      <ErrorText text={err || d.err} />
      {!d.data ? <Shimmer width="100%" height={200} radius={12} /> : !d.data.post ? <Empty title="Post not found" body="It may have been deleted." /> : (
        <>
          <PostCard post={d.data.post} bookmarked={d.data.saved} onChanged={d.reload} onHide={() => {}} />
          <Card style={{ gap: sp.md }}>
            <SectionHeader title="Discussion" caption={`${d.data.comments.length}`} />
            {d.data.comments.map((x) => (
              <View key={x.id} style={{ flexDirection: 'row', gap: sp.md }}>
                <Avatar name={x.author?.full_name ?? '?'} path={x.author?.avatar_path} size={32} />
                <View style={{ flex: 1, gap: 2 }}>
                  <Text style={{ color: c.ink, fontWeight: '700', fontSize: 13.5 }}>{x.author?.full_name ?? 'Member'} <Text style={{ color: c.faint, fontWeight: '500' }}>· {ago(x.created_at)}</Text></Text>
                  <Text style={{ color: c.muted, lineHeight: 20 }}>{x.body}</Text>
                  {x.user_id === uid ? <TextAction label="Delete" style={{ color: c.faint, fontSize: 12 }} onPress={async () => { const { error } = await supabase.from('comments').delete().eq('id', x.id); setErr(error ? errorText(error) : null); d.reload(); }} /> : <ReportLink type="comment" id={x.id} what="this comment" />}
                </View>
              </View>
            ))}
            <Field label="Add to the discussion" value={text} onChangeText={setText} multiline maxLength={1000} />
            <Button title="Discuss" size="sm" disabled={!text.trim()} onPress={send} />
          </Card>
        </>
      )}
    </Screen>
  );
}
