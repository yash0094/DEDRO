import { Link } from 'expo-router';
import { useState } from 'react';
import { Platform, Pressable, Text, View } from 'react-native';
import { LogoMark } from '../../src/components/Logo';
import { Captcha, captchaEnabled } from '../../src/components/Captcha';
import { Badge, Button, Card, ErrorText, Field, Notice, Screen } from '../../src/components/ui';
import { errorText, supabase } from '../../src/lib/supabase';
import { c, sp } from '../../src/theme';

/**
 * Demo-friendly login.
 * Default: type your name → "Get started" (Supabase anonymous sign-in: a real
 * account with a real session, so every database security rule still applies).
 * Optional: email + password for people who want to keep their account across devices.
 * Google login (web) sits above Quick start.
 */
export default function SignIn() {
  const [mode, setMode] = useState<'quick' | 'email'>('quick');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [token, setToken] = useState<string | null>(null);
  const [resetKey, setResetKey] = useState(0);
  const needsCheck = captchaEnabled && !token;
  const nextCheck = () => { setToken(null); setResetKey((k) => k + 1); };

  async function quickStart() {
    setBusy(true); setErr(null);
    const { error } = await supabase.auth.signInAnonymously({ options: { data: { full_name: name.trim() }, captchaToken: token ?? undefined } });
    setBusy(false); nextCheck();
    if (error) setErr(error.message.includes('Anonymous') ? 'Quick start is switched off on the server. Use email instead.' : errorText(error));
  }

  // Google login (web). The Android build gets native Google sign-in with the Play release.
  async function google() {
    setBusy(true); setErr(null);
    const { error } = await supabase.auth.signInWithOAuth({
      provider: 'google',
      options: { redirectTo: typeof window !== 'undefined' ? window.location.origin : undefined },
    });
    if (error) { setBusy(false); setErr(error.message.includes('provider is not enabled') ? 'Google login is not switched on yet.' : errorText(error)); }
  }

  async function emailSignIn() {
    setBusy(true); setErr(null);
    const { error } = await supabase.auth.signInWithPassword({ email: email.trim(), password, options: { captchaToken: token ?? undefined } });
    setBusy(false); nextCheck();
    if (error) setErr(errorText(error));
  }

  return (
    <Screen withNav={false}>
      <View style={{ width: '100%', maxWidth: 440, alignSelf: 'center', gap: sp.lg, paddingTop: sp.xl }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
          <LogoMark size={34} />
          <Text style={{ color: c.ink, fontSize: 16, fontWeight: '800', letterSpacing: 5 }}>DEDRO</Text>
          <View style={{ flex: 1 }} />
          <Badge label="Demo environment" tone="caution" />
        </View>
        <View style={{ gap: 6, marginTop: sp.lg }}>
          <Text style={{ color: c.ink, fontSize: 30, fontWeight: '800', letterSpacing: -0.6 }}>{mode === 'quick' ? 'Welcome to DEDRO' : 'Sign in with email'}</Text>
          <Text style={{ color: c.muted, fontSize: 15, lineHeight: 21 }}>Discover companies. Work, invest and grow.</Text>
        </View>
      <Card style={{ gap: 14, padding: sp.xl - 4 }}>
      {mode === 'quick' ? (
        <>
          <Field label="Your name" value={name} onChangeText={setName} autoComplete="name" maxLength={80}
            returnKeyType="go" onSubmitEditing={() => name.trim().length >= 2 && quickStart()} />
          <ErrorText text={err} />
          {Platform.OS === 'web' ? <Button title="Continue with Google" kind="secondary" onPress={google} busy={busy} /> : null}
          <Captcha onToken={setToken} resetKey={resetKey} />
          <Button title="Get started" onPress={quickStart} busy={busy} disabled={name.trim().length < 2 || needsCheck} />
          <Text style={{ color: c.muted, fontSize: 12, textAlign: 'center' }}>No email or password needed. Your account stays on this device until you log out.</Text>
          <Pressable onPress={() => { setMode('email'); setErr(null); }} style={{ padding: 12 }}>
            <Text style={{ color: c.amethystBright, textAlign: 'center' }}>Sign in with email instead</Text>
          </Pressable>
        </>
      ) : (
        <>
          <Field label="Email" value={email} onChangeText={setEmail} autoCapitalize="none" keyboardType="email-address" autoComplete="email" />
          <Field label="Password" value={password} onChangeText={setPassword} secureTextEntry autoComplete="password" />
          <ErrorText text={err} />
          <Captcha onToken={setToken} resetKey={resetKey} />
          <Button title="Sign in" onPress={emailSignIn} busy={busy} disabled={!email || !password || needsCheck} />
          <Link href="/sign-up" style={{ color: c.amethystBright, textAlign: 'center', padding: 12 }}>New here? Create an email account</Link>
          <Pressable onPress={() => { setMode('quick'); setErr(null); }} style={{ padding: 8 }}>
            <Text style={{ color: c.muted, textAlign: 'center' }}>← Back to quick start</Text>
          </Pressable>
        </>
      )}
      </Card>
        <Notice text="Demo product: companies are fictional and all money is simulated. Every account is protected by the same database security rules as a real one." />
        <View style={{ flexDirection: 'row', justifyContent: 'center', gap: sp.lg }}>
          <Link href="/privacy" style={{ color: c.faint, fontSize: 12.5 }}>Privacy</Link>
          <Link href="/terms-of-use" style={{ color: c.faint, fontSize: 12.5 }}>Terms</Link>
        </View>
      </View>
    </Screen>
  );
}
