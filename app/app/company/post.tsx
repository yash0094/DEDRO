import { GuestNotice, useIsGuest } from '../../src/components/GuestNotice';
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { Image, Text } from 'react-native';
import { Header } from '../../src/components/Header';
import { Button, Chip, Empty, ErrorText, Field, Screen } from '../../src/components/ui';
import { useUserId } from '../../src/lib/auth';
import { errorText, mediaUrl, supabase } from '../../src/lib/supabase';
import { POST_LABELS, type Post } from '../../src/lib/types';
import { pickAndUploadImage } from '../../src/lib/upload';
import { c } from '../../src/theme';

/** Image-only advertisement post. Videos are intentionally not supported yet. */
function NewPostInner() {
  const uid = useUserId();
  const params = useLocalSearchParams<{ company?: string }>();
  const [companies, setCompanies] = useState<{ id: string; name: string }[]>([]);
  const [companyId, setCompanyId] = useState(params.company ?? '');
  const [image, setImage] = useState<string | null>(null);
  const [caption, setCaption] = useState('');
  const [label, setLabel] = useState<Post['label']>('sponsored');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  useEffect(() => {
    supabase.from('companies').select('id,name').eq('owner_id', uid).then(({ data }) => {
      setCompanies(data ?? []); if (!companyId && data?.[0]) setCompanyId(data[0].id);
    });
  }, [uid]);

  async function publish() {
    if (!image) return;
    setBusy(true);
    const { error } = await supabase.from('posts').insert({ company_id: companyId, author_id: uid, image_path: image, caption, label });
    setBusy(false);
    if (error) return setErr(errorText(error));
    router.replace('/');
  }

  if (!companies.length) return (
    <Screen header={<Header variant="inner" title="Post an ad" />} withNav={false}>
      <Empty title="Register a company first" body="Only registered companies can publish ads." action={<Button title="Register your company" onPress={() => router.replace('/company/register')} />} />
    </Screen>
  );

  return (
    <Screen header={<Header variant="inner" title="Post an ad" />} withNav={false}>
      <Text style={{ color: c.muted }}>Company</Text>
      {companies.map((co) => <Chip key={co.id} label={co.name} active={co.id === companyId} onPress={() => setCompanyId(co.id)} />)}
      {image ? <Image source={{ uri: mediaUrl(image) }} style={{ width: '100%', aspectRatio: 4 / 5, borderRadius: 16 }} /> : null}
      <Button title={image ? 'Change image' : 'Choose ad image (JPG/PNG/WebP, ≤5 MB)'} kind="ghost" onPress={async () => { try { setImage(await pickAndUploadImage(uid)); } catch (e) { setErr(errorText(e)); } }} />
      <Text style={{ color: c.muted }}>Label</Text>
      {(Object.keys(POST_LABELS) as Post['label'][]).map((k) => <Chip key={k} label={POST_LABELS[k]} active={label === k} onPress={() => setLabel(k)} />)}
      <Field label="Short description" value={caption} onChangeText={setCaption} multiline maxLength={600} />
      <ErrorText text={err} />
      <Button title="Publish" onPress={publish} busy={busy} disabled={!image || !companyId} />
    </Screen>
  );
}

export default function NewPost() {
  const isGuest = useIsGuest();
  if (isGuest) return <Screen header={<Header variant="inner" title="Post an ad" />} withNav={false}><GuestNotice what="post ads" /></Screen>;
  return <NewPostInner />;
}
