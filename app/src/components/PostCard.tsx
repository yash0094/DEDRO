import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { Image, Platform, Pressable, Share, Text, View } from 'react-native';
import { useAuth } from '../lib/auth';
import { purgeCleanup } from '../lib/cleanup';
import { tick } from '../lib/haptics';
import { errorText, mediaUrl, supabase } from '../lib/supabase';
import { c, r, sp } from '../theme';
import { ago, Avatar, Sheet } from './kit';
import { FormatBody } from './FormatBody';
import { Button, Field } from './ui';
import { ActionIcon, type ActionKey } from './ActionIcon';

export type FeedPost = {
  id: string; author_id: string; company_id: string | null; topic: string; body: string; image_paths: string[]; created_at: string; quote_of: string | null;
  author: { full_name: string; headline: string; avatar_path: string | null } | null;
  company: { name: string; logo_path: string | null; verified: boolean } | null;
  reactions: { user_id: string; kind: string }[]; comments: { count: number }[];
  format: string; title: string; tags: string[]; video_path: string | null; cover_path: string | null; duration_s: number | null; visibility: string; poll_options: string[] | null; view_count: number; held: boolean; edited_at: string | null;
};
export const POST_SELECT = '*, author:profiles!posts_author_id_fkey(full_name,headline,avatar_path), company:companies(name,logo_path,verified), reactions(user_id,kind), comments(count)';

const KINDS: [string, string, string][] = [['like', '👍', 'Like'], ['insightful', '💡', 'Insightful'], ['celebrate', '🎉', 'Celebrate'], ['support', '🤝', 'Support']];

/** Highlights #hashtags and @mentions in a post. */
function Body({ text }: { text: string }) {
  const parts = text.split(/(#[\w]+|@[\w.]+)/g);
  return (
    <Text style={{ color: c.ink, fontSize: 15, lineHeight: 22 }}>
      {parts.map((p, i) => (/^[#@]/.test(p)
        ? <Text key={i} style={{ color: c.amethystBright, fontWeight: '600' }} onPress={() => router.push({ pathname: '/search', params: { q: p.slice(1) } })}>{p}</Text>
        : p))}
    </Text>
  );
}

export function PostCard({ post, bookmarked, onChanged, onHide }: { post: FeedPost; bookmarked: boolean; onChanged: () => void; onHide: (id: string) => void }) {
  const { uid } = useAuth();
  const mine = post.reactions.find((x) => x.user_id === uid)?.kind ?? null;
  const [picker, setPicker] = useState(false);
  const [menu, setMenu] = useState(false);
  const [report, setReport] = useState('');
  const [err, setErr] = useState<string | null>(null);
  const [following, setFollowing] = useState(false);
  const name = post.company?.name ?? post.author?.full_name ?? 'Member';
  const sub = post.company ? `Posted by ${post.author?.full_name ?? 'a member'}` : post.author?.headline ?? '';
  const count = post.reactions.length;
  const comments = post.comments?.[0]?.count ?? 0;

  async function react(kind: string | null) {
    tick();
    setPicker(false);
    const res = kind === null || kind === mine
      ? await supabase.from('reactions').delete().eq('post_id', post.id).eq('user_id', uid)
      : await supabase.from('reactions').upsert({ post_id: post.id, user_id: uid, kind });
    if (res.error) setErr(errorText(res.error)); else onChanged();
  }
  async function toggleBookmark() {
    tick();
    const res = bookmarked ? await supabase.from('bookmarks').delete().eq('post_id', post.id).eq('user_id', uid) : await supabase.from('bookmarks').insert({ post_id: post.id });
    if (res.error) setErr(errorText(res.error)); else onChanged();
  }
  useEffect(() => {
    if (!menu || post.author_id === uid) return;
    supabase.from('creator_follows').select('creator_id').eq('follower_id', uid).eq('creator_id', post.author_id).maybeSingle().then(({ data }) => setFollowing(!!data), () => {});
  }, [menu]); // eslint-disable-line react-hooks/exhaustive-deps
  async function toggleFollow() {
    const res = following ? await supabase.from('creator_follows').delete().eq('follower_id', uid).eq('creator_id', post.author_id) : await supabase.from('creator_follows').insert({ creator_id: post.author_id });
    if (res.error) setErr(errorText(res.error)); else { setFollowing(!following); setMenu(false); }
  }
  async function hide() { setMenu(false); const res = await supabase.from('hidden_posts').insert({ post_id: post.id }); if (res.error) setErr(errorText(res.error)); else onHide(post.id); }
  async function remove() { setMenu(false); const res = await supabase.from('posts').delete().eq('id', post.id); if (res.error) setErr(errorText(res.error)); else { void purgeCleanup(supabase); onHide(post.id); } }
  async function sendReport() {
    const res = await supabase.from('reports').insert({ target_type: 'post', target_id: post.id, reason: report.trim() });
    if (res.error) setErr(errorText(res.error)); else { setMenu(false); setReport(''); }
  }
  const share = () => {
    const msg = `${name} on DEDRO: ${post.body.slice(0, 140)}`;
    if (Platform.OS === 'web' && typeof navigator !== 'undefined' && navigator.clipboard) navigator.clipboard.writeText(msg).catch(() => {});
    else Share.share({ message: msg }).catch(() => {});
  };

  return (
    <View {...({ dataSet: { dedroCard: '1' } } as object)} style={{ backgroundColor: c.surface, borderRadius: r.md, borderWidth: 0, borderColor: c.lineSubtle, padding: sp.lg, gap: sp.md }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: sp.md }}>
        <Pressable onPress={() => router.push(post.company_id ? `/company/${post.company_id}` : `/person/${post.author_id}`)}>
          <Avatar name={name} path={post.company?.logo_path ?? post.author?.avatar_path} size={42} />
        </Pressable>
        <View style={{ flex: 1 }}>
          <Text style={{ color: c.ink, fontWeight: '700', fontSize: 14.5 }} numberOfLines={1}>{name}{post.company?.verified ? <Text style={{ color: c.amethystBright }}>  ✓</Text> : null}<Text style={{ color: c.faint, fontWeight: '500' }}>  · {ago(post.created_at)}</Text></Text>
          {sub ? <Text style={{ color: c.faint, fontSize: 12.5 }} numberOfLines={1}>{sub}</Text> : null}
        </View>
        <Pressable onPress={() => setMenu(true)} hitSlop={10} accessibilityLabel="Post options"><Text style={{ color: c.faint, fontSize: 18 }}>⋯</Text></Pressable>
      </View>

      <FormatBody post={post} body={<Pressable onPress={() => router.push(`/post/${post.id}`)}><Body text={post.body} /></Pressable>} />

      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: sp.md, flexShrink: 1 }}>
          {count ? <View accessible accessibilityLabel={`Appreciate: ${count}`}><ActionIcon k="appreciate" size={15} n={count} color={c.faint} /></View> : null}
          {post.view_count > 0 && post.author_id === uid ? <View accessible accessibilityLabel={`Views: ${post.view_count}`}><ActionIcon k="reach" size={15} n={post.view_count} color={c.faint} /></View> : null}
          <Text style={{ color: c.faint, fontSize: 12.5 }}>{post.visibility === 'connections' ? 'Connections only' : ''}{post.edited_at ? `${post.visibility === 'connections' ? ' · ' : ''}edited` : ''}</Text>
        </View>
        <Pressable onPress={() => router.push(`/post/${post.id}`)} accessibilityRole="button" accessibilityLabel={`Discuss: ${comments}`}><ActionIcon k="discuss" size={15} n={comments} color={c.faint} /></Pressable>
      </View>
      {picker ? (
        <View style={{ flexDirection: 'row', gap: 6, backgroundColor: c.input, borderRadius: r.md, padding: 6, alignSelf: 'flex-start', borderWidth: 0, borderColor: c.line }}>
          {KINDS.map(([k, e, l]) => (
            <Pressable key={k} onPress={() => react(k)} accessibilityLabel={l} style={{ paddingHorizontal: 10, paddingVertical: 6, borderRadius: r.sm, backgroundColor: mine === k ? c.active : 'transparent' }}>
              <Text style={{ fontSize: 18 }}>{e}</Text>
            </Pressable>
          ))}
        </View>
      ) : null}
      <View style={{ flexDirection: 'row', borderTopWidth: 0, borderTopColor: c.lineSubtle, paddingTop: sp.sm }}>
        {([
          ['appreciate', mine ? `Appreciate: ${KINDS.find((k) => k[0] === mine)![2]}` : 'Appreciate', !!mine, () => (mine ? react(null) : setPicker((v) => !v)), () => setPicker(true)],
          ['discuss', 'Discuss', false, () => router.push(`/post/${post.id}`)],
          ['amplify', 'Amplify', false, () => router.push({ pathname: '/compose', params: { quote: post.id } })],
          ['bookmark', bookmarked ? 'Bookmarked' : 'Bookmark', bookmarked, toggleBookmark],
          ['circulate', 'Circulate', false, share],
        ] as [ActionKey, string, boolean, () => void, (() => void)?][]).map(([k, l, on, fn, long]) => (
          <Pressable key={k} onPress={fn} onLongPress={long} accessibilityRole="button" accessibilityLabel={l}
            style={({ pressed }) => ({ flex: 1, alignItems: 'center', paddingVertical: 8, borderRadius: r.sm, backgroundColor: pressed ? c.elevated : 'transparent' })}>
            <ActionIcon k={k} on={on} size={19} />
          </Pressable>
        ))}
      </View>
      {err ? <Text style={{ color: c.loss, fontSize: 12.5 }}>{err}</Text> : null}

      <Sheet open={menu} onClose={() => setMenu(false)} title="Post options">
        <Button title="Hide this post" kind="secondary" onPress={hide} />
        {post.author_id === uid ? <Button title="Edit post" kind="secondary" onPress={() => { setMenu(false); router.push({ pathname: '/compose', params: { edit: post.id } }); }} /> : null}
        {post.author_id === uid ? <Button title="Delete post" kind="danger" onPress={remove} /> : null}
        {post.author_id !== uid ? <Button title={following ? 'Unfollow creator' : 'Follow creator'} kind="secondary" onPress={toggleFollow} /> : null}
        <Field label="Report this post" value={report} onChangeText={setReport} placeholder="What is wrong with it?" maxLength={500} />
        <Button title="Send report" kind="secondary" disabled={report.trim().length < 3} onPress={sendReport} />
      </Sheet>
    </View>
  );
}
