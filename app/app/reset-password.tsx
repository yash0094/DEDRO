import { router } from 'expo-router';
import { useState } from 'react';
import { Text, View } from 'react-native';
import { LogoMark } from '../src/components/Logo';
import { Button, Card, ErrorText, Field, Notice, Screen } from '../src/components/ui';
import { useAuth } from '../src/lib/auth';
import { errorText, supabase } from '../src/lib/supabase';
import { c, sp } from '../src/theme';

/** Opened from the "reset password" e-mail. The link signs the person in for this one job: choosing a new password. */
export default function ResetPassword() {
  const { session, isGuest } = useAuth();
  const [a, setA] = useState('');
  const [b, setB] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [done, setDone] = useState(false);
  async function save() {
    if (a !== b) return setErr('The two passwords are not the same.');
    setBusy(true); setErr(null);
    const { error } = await supabase.auth.updateUser({ password: a });
    if (error) { setBusy(false); return setErr(/different from the old/i.test(error.message) ? 'Choose a password you have not used here before.' : errorText(error)); }
    await supabase.auth.signOut({ scope: 'others' }).catch(() => {});      // anyone else still signed in with the old password is signed out
    setBusy(false); setDone(true);
  }
  return (
    <Screen withNav={false}>
      <View style={{ width: '100%', maxWidth: 440, alignSelf: 'center', gap: sp.lg, paddingTop: sp.xl }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}><LogoMark size={34} /><Text style={{ color: c.ink, fontSize: 16, fontWeight: '800', letterSpacing: 5 }}>DEDRO</Text></View>
        <Text accessibilityRole="header" style={{ color: c.ink, fontSize: 24, fontWeight: '800' }}>Choose a new password</Text>
        {!session || isGuest ? (
          <Card style={{ gap: sp.md }}>
            <Notice tone="caution" text="This link has expired or was already used. Ask for a new one from the sign-in page." />
            <Button title="Go to sign in" onPress={() => router.replace('/sign-in')} />
          </Card>
        ) : done ? (
          <Card style={{ gap: sp.md }}>
            <Text style={{ color: c.gain, fontWeight: '700' }}>Your password is changed.</Text>
            <Button title="Continue to DEDRO" onPress={() => router.replace('/')} />
          </Card>
        ) : (
          <Card style={{ gap: 14 }}>
            <Field label="New password" value={a} onChangeText={setA} secureTextEntry autoComplete="new-password" hint="At least 8 characters." />
            <Field label="New password again" value={b} onChangeText={setB} secureTextEntry autoComplete="new-password" />
            <ErrorText text={err} />
            <Button title="Save new password" onPress={save} busy={busy} disabled={a.length < 8 || !b} />
          </Card>
        )}
      </View>
    </Screen>
  );
}
