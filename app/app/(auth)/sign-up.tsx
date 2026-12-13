import { Link } from 'expo-router';
import { useState } from 'react';
import { Text, View } from 'react-native';
import { Captcha, captchaEnabled } from '../../src/components/Captcha';
import { Button, ErrorText, Field, Screen } from '../../src/components/ui';
import { errorText, supabase } from '../../src/lib/supabase';
import { c } from '../../src/theme';

export default function SignUp() {
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [done, setDone] = useState(false);
  const [token, setToken] = useState<string | null>(null);
  const [resetKey, setResetKey] = useState(0);

  async function signUp() {
    if (password.length < 8) return setErr('Use at least 8 characters for your password.');
    setBusy(true); setErr(null);
    const { data, error } = await supabase.auth.signUp({
      email: email.trim(), password, options: { data: { full_name: name.trim() }, captchaToken: token ?? undefined },
    });
    setBusy(false); setToken(null); setResetKey((k) => k + 1);
    if (error) return setErr(errorText(error));
    if (!data.session) setDone(true); // email confirmation is on
  }

  return (
    <Screen withNav={false}>
      <View style={{ paddingTop: 60 }}>
        <Text style={{ color: c.ink, fontSize: 26, fontWeight: '700' }}>Create your account</Text>
      </View>
      {done ? (
        <Text style={{ color: c.gain, fontSize: 14.5 }}>Check your inbox to confirm your email, then sign in.</Text>
      ) : (
        <>
          <Field label="Full name" value={name} onChangeText={setName} autoComplete="name" />
          <Field label="Email" value={email} onChangeText={setEmail} autoCapitalize="none" keyboardType="email-address" autoComplete="email" />
          <Field label="Password" value={password} onChangeText={setPassword} secureTextEntry hint="At least 8 characters" autoComplete="new-password" />
          <ErrorText text={err} />
          <Captcha onToken={setToken} resetKey={resetKey} />
          <Text style={{ color: c.muted, fontSize: 12 }}>By creating an account you agree to the <Link href="/terms-of-use" style={{ color: c.amethystBright }}>Terms of use</Link> and <Link href="/privacy" style={{ color: c.amethystBright }}>Privacy policy</Link>.</Text>
          <Button title="Create account" onPress={signUp} busy={busy} disabled={!name || !email || !password || (captchaEnabled && !token)} />
        </>
      )}
      <Link href="/sign-in" style={{ color: c.amethystBright, textAlign: 'center', padding: 12 }}>Already have an account? Sign in</Link>
    </Screen>
  );
}
