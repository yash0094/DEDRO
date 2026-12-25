import { router } from 'expo-router';
import { useEffect, useState, type ReactElement } from 'react';
import { Image, Pressable, Text, View } from 'react-native';
import { useAuth } from '../lib/auth';
import { FORMAT_LABEL } from '../lib/feed';
import { errorText, mediaUrl, supabase } from '../lib/supabase';
import { c, r, sp } from '../theme';
import type { FeedPost } from './PostCard';

type Results = { counts: number[]; total: number; mine: number | null } | null;

function Tags({ tags }: { tags: string[] }) {
  if (!tags?.length) return null;
  return <Text style={{ color: c.amethystBright, fontSize: 12.5 }}>{tags.map((t, i) => <Text key={t} onPress={() => router.push({ pathname: '/search', params: { q: t } })}>{i ? '  ' : ''}#{t}</Text>)}</Text>;
}
const Label = ({ text, color = c.amethystBright }: { text: string; color?: string }) => <Text style={{ color, fontSize: 11, fontWeight: '800', letterSpacing: 1.2 }}>{text.toUpperCase()}</Text>;

/** A poll or a "this or that": one vote each, the totals show after you vote (or if it is your own). */
function Poll({ post }: { post: FeedPost }) {
  const { uid, isGuest } = useAuth();
  const [res, setRes] = useState<Results>(null);
  const [err, setErr] = useState<string | null>(null);
  useEffect(() => { supabase.rpc('poll_results', { p_post: post.id }).then(({ data }) => setRes((data as Results) ?? null), () => {}); }, [post.id]);
  const show = res && (res.mine !== null || post.author_id === uid);
  async function vote(i: number) {
    if (isGuest) return setErr('Sign in with an email or Google account to vote (guests can only look around).');
    const { data, error } = await supabase.rpc('vote_poll', { p_post: post.id, p_option: i });
    if (error) setErr(errorText(error)); else { setRes(data as Results); setErr(null); }
  }
  const opts = post.poll_options ?? [];
  const two = post.format === 'compare';
  return (
    <View style={{ gap: sp.sm }}>
      <View style={{ flexDirection: two ? 'row' : 'column', gap: sp.sm }}>
        {opts.map((o, i) => {
          const n = res?.counts?.[i] ?? 0, pct = res && res.total ? Math.round((n / res.total) * 100) : 0;
          return (
            <Pressable key={i} onPress={() => vote(i)} disabled={res?.mine != null} accessibilityRole="button" accessibilityLabel={`Vote ${o}`}
              style={{ flex: two ? 1 : undefined, minHeight: two ? 96 : 44, justifyContent: 'center', padding: sp.md, borderRadius: r.md, backgroundColor: res?.mine === i ? c.active : c.input, overflow: 'hidden' }}>
              {show ? <View style={{ position: 'absolute', left: 0, top: 0, bottom: 0, width: `${pct}%`, backgroundColor: 'rgba(32,209,255,0.18)' }} /> : null}
              <Text style={{ color: c.ink, fontWeight: '700', textAlign: two ? 'center' : 'left' }}>{o}{show ? <Text style={{ color: c.muted, fontWeight: '600' }}>  {pct}%</Text> : null}</Text>
            </Pressable>
          );
        })}
      </View>
      <Text style={{ color: c.faint, fontSize: 12 }}>{res ? `${res.total} vote${res.total === 1 ? '' : 's'}` : ' '}{res && res.mine == null && post.author_id !== uid ? ' · vote to see results' : ''}</Text>
      {err ? <Text style={{ color: c.loss, fontSize: 12.5 }}>{err}</Text> : null}
    </View>
  );
}

/** A post's photos: one wide, or two per row (an odd last one takes the full row).
 *  Each photo gets an exact size from the measured width. On Android a stretched photo without a size draws nothing. */
function Photos({ post }: { post: FeedPost }) {
  const [w, setW] = useState(0);
  const n = post.image_paths.length;
  if (!n) return null;
  const gap = 4, half = w ? (w - gap) / 2 : 0;
  const size = (i: number) => (n === 1 ? { width: w, height: (w * 10) / 16 } : i === n - 1 && n % 2 === 1 ? { width: w, height: half } : { width: half, height: half });
  return (
    <View onLayout={(e) => { const x = Math.floor(e.nativeEvent.layout.width); if (x && x !== w) setW(x); }} style={{ flexDirection: 'row', flexWrap: 'wrap', gap, minHeight: w ? undefined : 120 }}>
      {w ? post.image_paths.map((p, i) => <Image key={p} source={{ uri: mediaUrl(p) }} resizeMode="cover" accessibilityLabel="Post photo" style={{ ...size(i), borderRadius: r.sm, backgroundColor: c.input }} />) : null}
    </View>
  );
}

/** Each format has its own look. Anything unknown falls back to a plain update. */
export function FormatBody({ post, body }: { post: FeedPost; body: ReactElement }) {
  const open = () => router.push(`/post/${post.id}`);
  const f = post.format ?? 'update';
  const title = post.title ? <Text style={{ color: c.ink, fontSize: 19, lineHeight: 25, fontWeight: '800' }} onPress={open}>{post.title}</Text> : null;
  const cover = post.cover_path ? <Image source={{ uri: mediaUrl(post.cover_path) }} accessibilityLabel="Cover image" style={{ width: '100%', aspectRatio: 16 / 9, borderRadius: r.sm, backgroundColor: c.input }} /> : null;

  if (f === 'video') {
    return (
      <Pressable onPress={() => router.push(`/motion?id=${post.id}`)} accessibilityRole="button" accessibilityLabel="Play video in Motion" style={{ gap: sp.sm }}>
        <View style={{ alignSelf: 'flex-start', width: 190, aspectRatio: 9 / 16, borderRadius: r.md, backgroundColor: c.obsidian, overflow: 'hidden', alignItems: 'center', justifyContent: 'center' }}>
          {post.cover_path ? <Image source={{ uri: mediaUrl(post.cover_path) }} style={{ position: 'absolute', width: '100%', height: '100%' }} resizeMode="cover" /> : null}
          <View style={{ width: 52, height: 52, borderRadius: 26, backgroundColor: 'rgba(0,0,0,0.55)', alignItems: 'center', justifyContent: 'center' }}><Text style={{ color: '#fff', fontSize: 22 }}>▶</Text></View>
          {post.duration_s ? <Text style={{ position: 'absolute', right: 8, bottom: 8, color: '#fff', fontSize: 12, fontWeight: '700', backgroundColor: 'rgba(0,0,0,0.6)', paddingHorizontal: 6, paddingVertical: 2, borderRadius: 4 }}>0:{String(post.duration_s).padStart(2, '0')}</Text> : null}
        </View>
        {title}{body}
      </Pressable>
    );
  }
  if (f === 'story') return (<View style={{ borderLeftWidth: 3, borderLeftColor: c.amethyst, paddingLeft: sp.md, gap: sp.sm }}><Label text="Founder story" />{title}{cover}{body}<Photos post={post} /></View>);
  if (f === 'article') return (<View style={{ gap: sp.sm }}>{cover}<Label text="Visual article" />{title}<Text style={{ color: c.muted, lineHeight: 22 }} numberOfLines={5} onPress={open}>{post.body}</Text><Text onPress={open} style={{ color: c.amethystBright, fontWeight: '700' }}>Read the full piece →</Text><Photos post={post} /></View>);
  if (f === 'knowledge') return (<View style={{ backgroundColor: c.surface2, borderRadius: r.md, padding: sp.lg, gap: sp.sm }}><Label text="Knowledge drop" color={c.gold} />{title}<Text style={{ color: c.ink, fontSize: 17, lineHeight: 25 }} onPress={open}>{post.body}</Text><Tags tags={post.tags} /></View>);
  if (f === 'poll' || f === 'compare') return (<View style={{ gap: sp.sm }}><Label text={f === 'poll' ? 'Poll' : 'This or that'} /><Text style={{ color: c.ink, fontSize: 17, lineHeight: 24, fontWeight: '700' }}>{post.body}</Text><Poll post={post} /></View>);
  if (f === 'discussion') return (<View style={{ gap: sp.sm }}><Label text="Discussion" /><Text style={{ color: c.ink, fontSize: 18, lineHeight: 26, fontWeight: '700' }} onPress={open}>{post.body}</Text><Text onPress={open} style={{ color: c.amethystBright, fontWeight: '700' }}>Join the conversation →</Text></View>);
  if (f === 'infographic') return (<View style={{ gap: sp.sm }}><Photos post={post} />{cover}{title}{body}</View>);
  if (f === 'showcase') return (<View style={{ gap: sp.sm }}>{cover}<Label text="Company showcase" />{title}{body}<Photos post={post} /></View>);
  if (f === 'opportunity') return (<View style={{ borderWidth: 1, borderColor: c.amethystDeep, borderRadius: r.md, padding: sp.md, gap: sp.sm }}><Label text="Opportunity" color={c.gain} />{title}{body}<Photos post={post} /><Text onPress={open} style={{ color: c.gain, fontWeight: '800' }}>Respond →</Text></View>);
  if (f === 'intel') return (<View style={{ gap: sp.sm, borderTopWidth: 2, borderTopColor: c.blue, paddingTop: sp.sm }}><Label text="Industry intelligence" color={c.blue} />{title}{body}<Tags tags={post.tags} /><Photos post={post} /></View>);
  return (<View style={{ gap: sp.sm }}>{title}{body}<Photos post={post} /></View>);
}
export { FORMAT_LABEL };
