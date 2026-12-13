import { useState } from 'react';
import { Text } from 'react-native';
import { Header } from '../src/components/Header';
import { Button, ErrorText, Field, Screen } from '../src/components/ui';
import { useUserId } from '../src/lib/auth';
import { errorText, supabase } from '../src/lib/supabase';
import { c } from '../src/theme';

/** Best effort: remove this user's uploaded files before the account is erased. */
async function removeMyFiles(uid: string) {
  for (const bucket of ['public-media', 'private-docs']) {
    const { data } = await supabase.storage.from(bucket).list(uid, { limit: 1000 });
    const paths = (data ?? []).map((f) => `${uid}/${f.name}`);
    if (paths.length) await supabase.storage.from(bucket).remove(paths);
  }
}

export default function DeleteAccount() {
  const uid = useUserId();
  const [word, setWord] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  async function erase() {
    setBusy(true);
    setErr(null);
    try { await removeMyFiles(uid); } catch { /* files are removed on a best-effort basis */ }
    const { error } = await supabase.rpc('delete_my_account');
    if (error) {
      setBusy(false);
      return setErr(errorText(error));
    }
    await supabase.auth.signOut(); // the auth gate then returns to sign-in
    setBusy(false);
  }

  return (
    <Screen header={<Header variant="inner" title="Delete account" />} withNav={false}>
      <Text style={{ color: c.ink, fontWeight: '600' }}>This permanently erases your account.</Text>
      <Text style={{ color: c.muted, lineHeight: 18.5 }}>
        Your profile, follows, portfolio records, applications, messages and company listings are deleted. This cannot be undone.
      </Text>
      <Field label='Type DELETE to confirm' value={word} onChangeText={setWord} autoCapitalize="characters" autoCorrect={false} />
      <ErrorText text={err} />
      <Button title="Delete my account" kind="danger" onPress={erase} busy={busy} disabled={word.trim() !== 'DELETE'} />
    </Screen>
  );
}
