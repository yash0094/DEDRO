import { useState } from 'react';
import { Text } from 'react-native';
import { Header } from '../src/components/Header';
import { Button, ErrorText, Field, Screen } from '../src/components/ui';
import { errorText, supabase } from '../src/lib/supabase';
import { c } from '../src/theme';

export default function DeleteAccount() {
  const [word, setWord] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  async function erase() {
    setBusy(true);
    setErr(null);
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
      <Text style={{ color: c.ink, fontWeight: '700' }}>This permanently erases your account.</Text>
      <Text style={{ color: c.muted, lineHeight: 20 }}>
        Your profile, follows, portfolio records, applications, messages and company listings are deleted. This cannot be undone.
      </Text>
      <Field label='Type DELETE to confirm' value={word} onChangeText={setWord} autoCapitalize="characters" autoCorrect={false} />
      <ErrorText text={err} />
      <Button title="Delete my account" kind="danger" onPress={erase} busy={busy} disabled={word.trim() !== 'DELETE'} />
    </Screen>
  );
}
