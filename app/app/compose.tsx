import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { Image, Text, View } from 'react-native';
import { Header } from '../src/components/Header';
import { Pills } from '../src/components/kit';
import { Button, Card, ErrorText, Field, Notice, PageTitle, Screen } from '../src/components/ui';
import { useAuth } from '../src/lib/auth';
import { purgeCleanup } from '../src/lib/cleanup';
import { FORMATS, MAX_VIDEO_SECONDS, parseTags, type Format } from '../src/lib/feed';
import { errorText, mediaUrl, supabase } from '../src/lib/supabase';
import { pickImage, pickVideo } from '../src/lib/upload';
import { rows, useLoad } from '../src/lib/useLoad';
import { c, r, sp } from '../src/theme';

/** Publish to the Pulse feed: pick a format, write, add photos / a cover / a 45 s video, choose who sees it. Also edits your own post (?edit=). */
export default function Compose() {
  const { uid, profile, isGuest } = useAuth();
  const { quote, format: fmtParam, edit } = useLocalSearchParams<{ quote?: string; format?: string; edit?: string }>();
  const mine = useLoad(async () => rows(await supabase.from('companies').select('id,name').eq('owner_id', uid).eq('status', 'approved')) as { id: string; name: string }[], [uid]);
  const quoted = useLoad(async () => (quote ? (await supabase.from('posts').select('body').eq('id', quote).maybeSingle()).data : null), [quote]);
  const [as, setAs] = useState<string>('me');
  const [format, setFormat] = useState<Format | 'video'>((fmtParam === 'video' ? 'video' : 'update'));
  const [topic, setTopic] = useState('general');
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [imgs, setImgs] = useState<string[]>([]);
  const [cover, setCover] = useState<string | null>(null);
  const [video, setVideo] = useState<{ path: string; seconds: number } | null>(null);
  const [visibility, setVisibility] = useState('public');
  const [opts, setOpts] = useState<string[]>(['', '']);
  const [busy, setBusy] = useState(false);
  const [up, setUp] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  useEffect(() => {
    if (!edit) return;
    supabase.from('posts').select('*').eq('id', edit).maybeSingle().then(({ data }) => {
      if (!data) return;
      setFormat(data.format); setTopic(data.topic); setTitle(data.title); setBody(data.body); setImgs(data.image_paths ?? []); setCover(data.cover_path); setVisibility(data.visibility);
      if (data.video_path) setVideo({ path: data.video_path, seconds: data.duration_s ?? 1 });
      if (data.poll_options) setOpts(data.poll_options);
    });
  }, [edit]);

  const isPoll = format === 'poll' || format === 'compare';
  const needsTitle = !['update', 'discussion', 'poll', 'compare'].includes(format);
  const optsOk = !isPoll || (format === 'compare' ? opts.slice(0, 2).every((x) => x.trim()) : opts.filter((x) => x.trim()).length >= 2);
  const ready = body.trim().length > 0 && (format !== 'video' || !!video) && optsOk && (!needsTitle || title.trim().length > 0);

  async function publish() {
    setBusy(true); setErr(null);
    const common = { body: body.trim(), topic, title: title.trim(), tags: parseTags(`${body} ${title}`), visibility, cover_path: cover, image_paths: imgs };
    const res = edit
      ? await supabase.from('posts').update(common).eq('id', edit)
      : await supabase.from('posts').insert({
        ...common, format, company_id: as === 'me' ? null : as, quote_of: quote ?? null,
        video_path: format === 'video' ? video!.path : null, duration_s: format === 'video' ? video!.seconds : null,
        poll_options: isPoll ? (format === 'compare' ? opts.slice(0, 2) : opts.filter((x) => x.trim())).map((x) => x.trim()) : null,
      });
    setBusy(false);
    if (res.error) return setErr(errorText(res.error));
    router.replace(format === 'video' ? '/motion' : '/?tab=feed');
  }
  async function addVideo() {
    setErr(null); setUp(true);
    try { const v = await pickVideo(uid); if (v) { setVideo(v); if (!cover) setErr(null); } } catch (e) { setErr(errorText(e)); }
    setUp(false);
  }

  return (
    <Screen header={<Header variant="inner" />} withNav={false}>
      <ErrorText text={mine.err} />
      <PageTitle title={edit ? 'Edit your post' : quote ? 'Repost with a comment' : format === 'video' ? 'New Motion video' : 'Create'} />
      {isGuest ? <Notice tone="caution" text="Guests can only look around. Sign in with an email or Google account to publish." /> : null}
      {!edit ? (<>
        {!quote ? (<>
          <Text style={{ color: c.muted, fontSize: 12.5, fontWeight: '600' }}>Format</Text>
          <Pills value={format} onChange={(v) => setFormat(v as Format)} options={[['video', 'Motion video'], ...FORMATS.map(([k, l]) => [k, l] as [string, string])]} />
          <Text style={{ color: c.faint, fontSize: 12.5 }}>{format === 'video' ? `A vertical video up to ${MAX_VIDEO_SECONDS} seconds. Viewers tap to pause and see the actions.` : FORMATS.find((x) => x[0] === format)?.[2]}</Text>
        </>) : null}
        <Text style={{ color: c.muted, fontSize: 12.5, fontWeight: '600' }}>Post as</Text>
        <Pills value={as} onChange={setAs} options={[['me', profile?.full_name || 'Me'], ...(mine.data ?? []).map((x) => [x.id, x.name] as [string, string])]} />
      </>) : null}
      <Text style={{ color: c.muted, fontSize: 12.5, fontWeight: '600' }}>Topic</Text>
      <Pills value={topic} onChange={setTopic} options={[['general', 'General'], ['business', 'Business'], ['finance', 'Finance'], ['opportunity', 'Opportunity'], ['network', 'Network']]} />
      {format !== 'update' && format !== 'discussion' && !isPoll ? <Field label={needsTitle || format === 'video' ? 'Title' : 'Title (optional)'} value={title} onChangeText={setTitle} maxLength={120} placeholder="A clear headline" /> : null}
      <Field label={isPoll ? 'Your question' : format === 'video' ? 'Description' : 'Your post'} value={body} onChangeText={setBody} multiline maxLength={3000} placeholder="Share something real. Use #tags (up to 5) and @mentions." />
      <Text style={{ color: c.faint, fontSize: 12, textAlign: 'right' }}>{body.length} / 3000 · tags: {parseTags(`${body} ${title}`).map((t) => '#' + t).join(' ') || 'none'}</Text>
      {isPoll && !edit ? (
        <View style={{ gap: sp.sm }}>
          {opts.map((o, i) => <Field key={i} label={format === 'compare' ? (i === 0 ? 'This' : 'That') : `Option ${i + 1}`} value={o} onChangeText={(v) => setOpts(opts.map((x, j) => (j === i ? v : x)))} maxLength={60} />)}
          {format === 'poll' && opts.length < 4 ? <Button title="Add an option" kind="secondary" size="sm" onPress={() => setOpts([...opts, ''])} /> : null}
        </View>
      ) : null}
      {quoted.data ? <Card style={{ backgroundColor: c.input }}><Text style={{ color: c.faint, fontSize: 12 }}>Quoting</Text><Text style={{ color: c.muted }} numberOfLines={4}>{quoted.data.body}</Text></Card> : null}

      {format === 'video' && !edit ? (
        <View style={{ gap: sp.sm }}>
          <Button title={video ? `Video ready (${video.seconds}s) · replace` : 'Choose a video'} kind="secondary" busy={up} onPress={addVideo} />
          <Text style={{ color: c.faint, fontSize: 12 }}>MP4, WebM or MOV · up to {MAX_VIDEO_SECONDS} seconds · up to 40 MB. Vertical (9:16) looks best.</Text>
        </View>
      ) : null}
      {(format === 'video' || format === 'article' || format === 'story' || format === 'showcase' || format === 'infographic') ? (
        <View style={{ gap: sp.sm }}>
          {cover ? <View><Image source={{ uri: mediaUrl(cover) }} style={{ width: 120, height: format === 'video' ? 200 : 80, borderRadius: r.sm }} /><Text onPress={() => setCover(null)} style={{ color: c.loss, fontSize: 12 }}>Remove cover</Text></View> : null}
          <Button title={cover ? 'Change cover image' : 'Choose a cover image'} kind="secondary" onPress={async () => { try { const p = await pickImage(uid, format === 'video' ? [9, 16] : [16, 9]); if (p) setCover(p); } catch (e) { setErr(errorText(e)); } }} />
        </View>
      ) : null}
      {imgs.length ? (
        <View style={{ flexDirection: 'row', gap: sp.sm, flexWrap: 'wrap' }}>
          {imgs.map((p) => <View key={p}><Image source={{ uri: mediaUrl(p) }} style={{ width: 84, height: 84, borderRadius: r.sm }} /><Text onPress={() => setImgs(imgs.filter((x) => x !== p))} style={{ color: c.loss, fontSize: 12, textAlign: 'center' }}>Remove</Text></View>)}
        </View>
      ) : null}
      {format !== 'video' ? <Button title={`Add photo (${imgs.length}/4)`} kind="secondary" disabled={imgs.length >= 4} onPress={async () => { try { const p = await pickImage(uid); if (p) setImgs([...imgs, p]); } catch (e) { setErr(errorText(e)); } }} /> : null}

      <Text style={{ color: c.muted, fontSize: 12.5, fontWeight: '600' }}>Who can see it</Text>
      <Pills value={visibility} onChange={setVisibility} options={[['public', 'Everyone on DEDRO'], ['connections', 'My connections only']]} />
      <ErrorText text={err} />
      <Button title={edit ? 'Save changes' : 'Publish'} busy={busy} disabled={!ready || isGuest} onPress={publish} />
      {edit ? <Button title="Delete this post" kind="danger" onPress={async () => { const x = await supabase.from('posts').delete().eq('id', edit); if (x.error) setErr(errorText(x.error)); else { void purgeCleanup(supabase); router.replace('/?tab=feed'); } }} /> : null}
      <Notice text="Posts follow your visibility choice. Reported posts are held and reviewed by admins. No fake engagement, ever." />
    </Screen>
  );
}
