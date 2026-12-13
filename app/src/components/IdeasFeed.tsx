import { router } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { ScrollView, Text, View } from 'react-native';
import { c } from '../theme';
import { useUserId } from '../lib/auth';
import { hasAcceptedTerms } from '../lib/safety';
import { errorText, supabase } from '../lib/supabase';
import { CHANNELS, type Idea, type IdeaChannel } from '../lib/types';
import { Button, Chip, Empty, ErrorText, Field, Loading } from './ui';
import { IdeaCard } from './IdeaCard';
import { GuestNotice, useIsGuest } from './GuestNotice';

const PAGE = 20;
const SELECT = '*, author:profiles!author_id(id,full_name,username,avatar_path)';

/** Explore Ideas: channels, a composer and a feed (Twitter-style posts in Discord-style channels). */
export function IdeasFeed({ communityId, canPostHere = true, canModerate = false }: { communityId?: string; canPostHere?: boolean; canModerate?: boolean } = {}) {
  const uid = useUserId();
  const [sort, setSort] = useState<'new' | 'top'>('new');
  const [channel, setChannel] = useState<IdeaChannel | 'all'>('all');
  const [ideas, setIdeas] = useState<Idea[] | null>(null);
  const [liked, setLiked] = useState<Set<string>>(new Set());
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [more, setMore] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  const load = useCallback(async (from = 0) => {
    let q = supabase.from('ideas').select(SELECT);
    q = communityId ? q.eq('community_id', communityId) : q.is('community_id', null);
    if (!communityId && channel !== 'all') q = q.eq('channel', channel);
    if (sort === 'top') q = q.order('like_count', { ascending: false });
    q = q.order('created_at', { ascending: false }).range(from, from + PAGE - 1);
    const { data, error } = await q;
    if (error) return setErr(errorText(error));
    const rows = (data as unknown as Idea[]) ?? [];
    setMore(rows.length === PAGE);
    setIdeas((prev) => (from === 0 ? rows : [...(prev ?? []), ...rows]));
    if (rows.length) {
      const { data: l } = await supabase.from('idea_likes').select('idea_id').eq('user_id', uid).in('idea_id', rows.map((r) => r.id));
      setLiked((prev) => new Set([...prev, ...(l ?? []).map((x) => x.idea_id)]));
    }
  }, [channel, uid, sort, communityId]);

  useEffect(() => { setIdeas(null); setErr(null); load(0); }, [load]);

  async function post() {
    const body = text.trim();
    if (!body) return;
    setBusy(true); setErr(null);
    if (!(await hasAcceptedTerms(uid))) { setBusy(false); return router.push('/terms'); }
    const { error } = await supabase.from('ideas').insert({ body, channel: channel === 'all' ? 'general' : channel, ...(communityId ? { community_id: communityId } : {}) });
    setBusy(false);
    if (error) return setErr(errorText(error));
    setText(''); load(0);
  }

  async function toggleLike(idea: Idea) {
    const on = !liked.has(idea.id);
    setLiked((p) => { const n = new Set(p); on ? n.add(idea.id) : n.delete(idea.id); return n; });
    setIdeas((p) => (p ?? []).map((i) => (i.id === idea.id ? { ...i, like_count: Math.max(0, i.like_count + (on ? 1 : -1)) } : i)));
    const { error } = on
      ? await supabase.from('idea_likes').insert({ idea_id: idea.id })
      : await supabase.from('idea_likes').delete().eq('idea_id', idea.id).eq('user_id', uid);
    if (error) { setErr(errorText(error)); load(0); }
  }

  const isGuest = useIsGuest();

  return (
    <View style={{ gap: 12 }}>
      {communityId ? null : (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
          <Chip label="All" active={channel === 'all'} onPress={() => setChannel('all')} />
          {CHANNELS.map((ch) => <Chip key={ch.id} label={ch.label} active={channel === ch.id} onPress={() => setChannel(ch.id)} />)}
        </ScrollView>
      )}
      <View style={{ flexDirection: 'row', gap: 8 }}>
        <Chip label="Latest" active={sort === 'new'} onPress={() => setSort('new')} />
        <Chip label="Top" active={sort === 'top'} onPress={() => setSort('top')} />
      </View>
      {isGuest ? <GuestNotice what="post ideas" /> : !canPostHere ? <Text style={{ color: c.muted }}>Join this community to post.</Text> : (
        <>
          <Field label="Share an idea" value={text} onChangeText={setText} multiline maxLength={500}
            placeholder={communityId ? 'Share something with this community' : channel === 'all' ? 'What is on your mind? (posts to # general)' : `Post in ${CHANNELS.find((x) => x.id === channel)?.label}`}
            hint={`${text.length}/500`} />
          <Button title="Post" onPress={post} busy={busy} disabled={!text.trim()} />
        </>
      )}
      <ErrorText text={err} />
      {ideas === null ? <Loading /> : ideas.length === 0 ? (
        <Empty title="No ideas here yet" body="Be the first to share an idea in this channel." />
      ) : (
        <View>
          {ideas.map((i) => (
            <IdeaCard key={i.id} idea={i} mine={i.author_id === uid} liked={liked.has(i.id)} onLike={() => toggleLike(i)} onChanged={() => load(0)} canRemove={canModerate} />
          ))}
          {more ? <Button title="Load more" kind="ghost" onPress={() => load(ideas.length)} style={{ marginTop: 12 }} /> : null}
        </View>
      )}
    </View>
  );
}
