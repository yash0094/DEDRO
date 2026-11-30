import { Link } from 'expo-router';
import { useState } from 'react';
import { Text, View } from 'react-native';
import { Button, ErrorText, Field, Screen } from '../../src/components/ui';
import { errorText, supabase } from '../../src/lib/supabase';
import { c } from '../../src/theme';

export default function SignIn() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);

  async function signIn() {
    setBusy(true); setErr(null);
    const { error } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
    setBusy(false);
    if (error) setErr(errorText(error));
  }

  async function reset() {
    if (!email.trim()) return setErr('Enter your email first.');
    const { error } = await supabase.auth.resetPasswordForEmail(email.trim());
    if (error) setErr(errorText(error)); else setInfo('Check your inbox for a reset link.');
  }

  return (
    <Screen withNav={false}>
      <View style={{ paddingTop: 60, gap: 8 }}>
        <Text style={{ color: c.ink, fontSize: 40, fontWeight: '900', letterSpacing: 6 }}>DEDRO</Text>
        <Text style={{ color: c.muted, fontSize: 16 }}>Discover companies. Work, invest and grow.</Text>
      </View>
      <Field label="Email" value={email} onChangeText={setEmail} autoCapitalize="none" keyboardType="email-address" autoComplete="email" textContentType="emailAddress" />
      <Field label="Password" value={password} onChangeText={setPassword} secureTextEntry autoComplete="password" textContentType="password" />
      <ErrorText text={err} />
      {info ? <Text style={{ color: c.gain }}>{info}</Text> : null}
      <Button title="Sign in" onPress={signIn} busy={busy} disabled={!email || !password} />
      <Button title="Forgot password" kind="ghost" onPress={reset} />
      <Link href="/sign-up" style={{ color: c.amethystBright, textAlign: 'center', padding: 12 }}>New here? Create an account</Link>
    </Screen>
  );
}
