import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Image, Text, View } from 'react-native';
import { Header } from '../src/components/Header';
import { Pills } from '../src/components/kit';
import { Button, Card, ErrorText, Field, Notice, PageTitle, Screen } from '../src/components/ui';
import { useAuth } from '../src/lib/auth';
import { errorText, mediaUrl, supabase } from '../src/lib/supabase';
import { pickImage } from '../src/lib/upload';
import { rows, useLoad } from '../src/lib/useLoad';
import { c, r, sp } from '../src/theme';

/** Write a post as yourself or as one of your approved companies. Up to 4 photos, #hashtags and @mentions. */
export default function Compose() {
  const { uid, profile } = useAuth();
  const { quote } = useLocalSearchParams<{ quote?: string }>();
  const mine = useLoad(async () => rows(await supabase.from('companies').select('id,name').eq('owner_id', uid).eq('status', 'approved')) as { id: string; name: string }[], [uid]);
  const quoted = useLoad(async () => (quote ? (await supabase.from('posts').select('body').eq('id', quote).maybeSingle()).data : null), [quote]);
  const [as, setAs] = useState<string>('me');
  const [topic, setTopic] = useState('general');
  const [body, setBody] = useState('');
  const [imgs, setImgs] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  async function post() {
    setBusy(true); setErr(null);
    const { error } = await supabase.from('posts').insert({ body: body.trim(), topic, image_paths: imgs, company_id: as === 'me' ? null : as, quote_of: quote ?? null });
    setBusy(false);
    if (error) return setErr(errorText(error));
    router.replace('/?tab=feed');
  }
  return (
    <Screen header={<Header variant="inner" />} withNav={false}>
      <ErrorText text={mine.err} />
      <PageTitle title={quote ? 'Repost with a comment' : 'New post'} />
      <Text style={{ color: c.muted, fontSize: 12.5, fontWeight: '600' }}>Post as</Text>
      <Pills value={as} onChange={setAs} options={[['me', profile?.full_name || 'Me'], ...(mine.data ?? []).map((x) => [x.id, x.name] as [string, string])]} />
      <Text style={{ color: c.muted, fontSize: 12.5, fontWeight: '600' }}>Topic</Text>
      <Pills value={topic} onChange={setTopic} options={[['general', 'General'], ['business', 'Business'], ['finance', 'Finance'], ['opportunity', 'Opportunity'], ['network', 'Network']]} />
      <Field label="Your post" value={body} onChangeText={setBody} multiline maxLength={3000} placeholder="Share an update, a result or an opportunity. Use #tags and @mentions." />
      <Text style={{ color: c.faint, fontSize: 12, textAlign: 'right' }}>{body.length} / 3000</Text>
      {quoted.data ? <Card style={{ backgroundColor: c.input }}><Text style={{ color: c.faint, fontSize: 12 }}>Quoting</Text><Text style={{ color: c.muted }} numberOfLines={4}>{quoted.data.body}</Text></Card> : null}
      {imgs.length ? (
        <View style={{ flexDirection: 'row', gap: sp.sm, flexWrap: 'wrap' }}>
          {imgs.map((p) => <View key={p}><Image source={{ uri: mediaUrl(p) }} style={{ width: 84, height: 84, borderRadius: r.sm }} /><Text onPress={() => setImgs(imgs.filter((x) => x !== p))} style={{ color: c.loss, fontSize: 12, textAlign: 'center' }}>Remove</Text></View>)}
        </View>
      ) : null}
      <Button title={`Add photo (${imgs.length}/4)`} kind="secondary" disabled={imgs.length >= 4} onPress={async () => { try { const p = await pickImage(uid); if (p) setImgs([...imgs, p]); } catch (e) { setErr(errorText(e)); } }} />
      <ErrorText text={err} />
      <Button title="Post" busy={busy} disabled={!body.trim()} onPress={post} />
      <Notice text="Posts are visible to everyone signed in to DEDRO. Be kind; reported posts are reviewed by admins." />
    </Screen>
  );
}
