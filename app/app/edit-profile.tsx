import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { Image } from 'react-native';
import { Header } from '../src/components/Header';
import { Button, ErrorText, Field, Screen } from '../src/components/ui';
import { useUserId } from '../src/lib/auth';
import { errorText, mediaUrl, supabase } from '../src/lib/supabase';
import { pickAndUploadImage } from '../src/lib/upload';

export default function EditProfile() {
  const uid = useUserId();
  const [v, setV] = useState({ full_name: '', username: '', headline: '', bio: '' });
  const [avatar, setAvatar] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  useEffect(() => {
    supabase.from('profiles').select('full_name,username,headline,bio,avatar_path').eq('id', uid).single().then(({ data }) => {
      if (data) { setV({ full_name: data.full_name ?? '', username: data.username ?? '', headline: data.headline ?? '', bio: data.bio ?? '' }); setAvatar(data.avatar_path); }
    });
  }, [uid]);

  async function save() {
    const username = v.username.trim().toLowerCase() || null;
    if (username && !/^[a-z0-9_.]{3,30}$/.test(username)) return setErr('Username: 3–30 letters, numbers, _ or .');
    setBusy(true); setErr(null);
    // Only editable columns are sent; role and premium are protected in the database.
    const { error } = await supabase.from('profiles').update({ full_name: v.full_name.trim(), username, headline: v.headline, bio: v.bio, avatar_path: avatar }).eq('id', uid);
    setBusy(false);
    if (error) setErr(errorText(error)); else router.back();
  }

  return (
    <Screen header={<Header variant="inner" title="Settings" />} withNav={false}>
      {avatar ? <Image source={{ uri: mediaUrl(avatar) }} style={{ width: 96, height: 96, borderRadius: 48 }} /> : null}
      <Button title={avatar ? 'Change photo' : 'Add photo'} kind="ghost" onPress={async () => { try { const p = await pickAndUploadImage(uid, [1, 1]); if (p) setAvatar(p); } catch (e) { setErr(errorText(e)); } }} />
      <Field label="Full name" value={v.full_name} onChangeText={(t) => setV({ ...v, full_name: t })} maxLength={80} />
      <Field label="Username" value={v.username} onChangeText={(t) => setV({ ...v, username: t })} autoCapitalize="none" />
      <Field label="Headline" value={v.headline} onChangeText={(t) => setV({ ...v, headline: t })} maxLength={120} placeholder="e.g. Founder at …, Student, Investor" />
      <Field label="Bio" value={v.bio} onChangeText={(t) => setV({ ...v, bio: t })} multiline maxLength={500} />
      <ErrorText text={err} />
      <Button title="Save" onPress={save} busy={busy} />
    </Screen>
  );
}
