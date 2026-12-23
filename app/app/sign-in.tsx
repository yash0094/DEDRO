import { Link } from 'expo-router';
import { useState } from 'react';
import { Platform, Pressable, Text, View } from 'react-native';
import { Captcha, captchaEnabled } from '../src/components/Captcha';
import { LogoMark } from '../src/components/Logo';
import { Badge, Button, Card, ErrorText, Field, Notice, Screen, Segmented } from '../src/components/ui';
import { errorText, supabase } from '../src/lib/supabase';
import { googleSignInNative } from '../src/lib/googleNative';
import { c, sp } from '../src/theme';

/**
 * Sign in. Three ways in:
 *  - Guest: just a name (Supabase anonymous sign-in, a real session under every database rule; can look but not move money).
 *  - Email and password (sign in or create an account).
 *  - Google (website).
 * Every attempt passes a Cloudflare check; each token works once, so it resets after every try.
 */
export default function SignIn() {
  const [mode, setMode] = useState<'guest' | 'signin' | 'signup'>('signin');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);
  const [token, setToken] = useState<string | null>(null);
  const [resetKey, setResetKey] = useState(0);
  const needsCheck = captchaEnabled && !token;
  const next = () => { setToken(null); setResetKey((k) => k + 1); };

  async function go() {
    setBusy(true); setErr(null); setInfo(null);
    const captchaToken = token ?? undefined;
    let error: unknown = null;
    if (mode === 'guest') {
      ({ error } = await supabase.auth.signInAnonymously({ options: { data: { full_name: name.trim() }, captchaToken } }));
    } else if (mode === 'signin') {
      ({ error } = await supabase.auth.signInWithPassword({ email: email.trim(), password, options: { captchaToken } }));
    } else {
      const res = await supabase.auth.signUp({ email: email.trim(), password, options: { captchaToken, data: { full_name: name.trim() },
        emailRedirectTo: Platform.OS === 'web' && typeof window !== 'undefined' ? window.location.origin : undefined } });
      error = res.error;
      if (!error && !res.data.session) setInfo('Check your email and tap the link to finish creating your account.');
    }
    setBusy(false); next();
    if (error) setErr(errorText(error));
  }

  async function google() {
    setBusy(true); setErr(null);
    if (Platform.OS !== 'web') {   // phone app: Google opens in a secure browser tab and comes back to dedro://auth-callback
      const e = await googleSignInNative().catch((x: unknown) => String((x as Error)?.message ?? x));
      setBusy(false);
      if (e && e !== 'cancelled') setErr(/not enabled/.test(e) ? 'Google sign-in is not switched on yet.' : e);
      return;
    }
    const { error } = await supabase.auth.signInWithOAuth({ provider: 'google', options: { redirectTo: typeof window !== 'undefined' ? window.location.origin : undefined } });
    if (error) { setBusy(false); setErr(/not enabled/.test(error.message) ? 'Google sign-in is not switched on yet.' : errorText(error)); }
  }

  async function forgot() {
    if (!/\S+@\S+\.\S+/.test(email.trim())) return setErr('Type your email above first, then tap "Forgot password?" again.');
    setBusy(true); setErr(null); setInfo(null);
    const { error } = await supabase.auth.resetPasswordForEmail(email.trim(), { captchaToken: token ?? undefined, redirectTo: typeof window !== 'undefined' && window.location?.origin ? `${window.location.origin}/reset-password` : undefined });
    setBusy(false); setToken(null); setResetKey((k) => k + 1);
    if (error) return setErr(errorText(error));
    setInfo('If that email has an account, a link to choose a new password is on its way. Look in spam too. The link works once.');   // the same answer for every email, so nobody can test who has an account
  }

  const valid = mode === 'guest' ? name.trim().length >= 2 : /\S+@\S+\.\S+/.test(email.trim()) && password.length >= (mode === 'signup' ? 8 : 1) && (mode === 'signin' || name.trim().length >= 2);
  return (
    <Screen withNav={false}>
      <View style={{ width: '100%', maxWidth: 440, alignSelf: 'center', gap: sp.lg, paddingTop: sp.xl }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
          <LogoMark size={34} />
          <View><Text style={{ color: c.ink, fontSize: 16, fontWeight: '800', letterSpacing: 5 }}>DEDRO</Text><Text style={{ color: c.faint, fontSize: 9, fontWeight: '600', letterSpacing: 1.6, marginTop: 1 }}>THE INTEGRATED WORLD OF BUSINESS</Text></View>
          <View style={{ flex: 1 }} />
          <Badge label="Demo environment" tone="caution" />
        </View>
        <View style={{ gap: 6, marginTop: sp.md }}>
          <Text accessibilityRole="header" style={{ color: c.ink, fontSize: 30, fontWeight: '800', letterSpacing: -0.6 }}>{mode === 'signup' ? 'Create your account' : 'Welcome to DEDRO'}</Text>
          <Text style={{ color: c.amethystBright, fontSize: 12, fontWeight: '700', letterSpacing: 2, textTransform: 'uppercase' }}>The integrated world of business</Text>
          <Text style={{ color: c.muted, fontSize: 15, lineHeight: 21 }}>Discover companies. Work, invest and grow.</Text>
        </View>
        <Segmented value={mode} onChange={(m) => { setMode(m); setErr(null); setInfo(null); }} options={[['signin', 'Sign in'], ['signup', 'Create account'], ['guest', 'Guest']]} />
        <Card style={{ gap: 14, padding: sp.xl - 4 }}>
          {mode !== 'guest' ? (
            <>
              <Button title="Continue with Google" kind="secondary" onPress={google} busy={busy} disabled={Platform.OS !== 'web'} />
              {Platform.OS !== 'web' ? <Text style={{ color: c.faint, fontSize: 12.5, textAlign: 'center' }}>Google sign-in works on the website. In the app, use email.</Text> : null}
              <Text style={{ color: c.faint, fontSize: 12.5, textAlign: 'center' }}>or use your email</Text>
            </>
          ) : null}
          {mode !== 'signin' ? <Field label="Your name" value={name} onChangeText={setName} autoComplete="name" maxLength={80} /> : null}
          {mode !== 'guest' ? (
            <>
              <Field label="Email" value={email} onChangeText={setEmail} autoCapitalize="none" keyboardType="email-address" autoComplete="email" />
              <Field label="Password" value={password} onChangeText={setPassword} secureTextEntry autoComplete={mode === 'signup' ? 'new-password' : 'current-password'}
                hint={mode === 'signup' ? 'At least 8 characters.' : undefined} onSubmitEditing={() => valid && !needsCheck && go()} />
            </>
          ) : <Text style={{ color: c.faint, fontSize: 13, lineHeight: 19 }}>Guests can look around. To use the demo wallet, apply for roles or register a company, create an account.</Text>}
          <ErrorText text={err} />
          {info ? <Notice text={info} /> : null}
          <Captcha onToken={setToken} resetKey={resetKey} />
          <Button title={mode === 'signin' ? 'Sign in' : mode === 'signup' ? 'Create account' : 'Continue as guest'} onPress={go} busy={busy} disabled={!valid || needsCheck} />
          {mode === 'signin' ? <Text accessibilityRole="button" onPress={() => { if (!busy && !needsCheck) void forgot(); else if (needsCheck) setErr('Finish the bot check first.'); }} style={{ color: c.faint, fontSize: 12.5, textAlign: 'center' }}>Forgot password?</Text> : null}
        </Card>
        <Notice text="Demo product: some companies and all money are simulated. Every account is protected by the same database security rules." />
        <View style={{ flexDirection: 'row', justifyContent: 'center', gap: sp.lg }}>
          {Platform.OS === 'web' ? <Link href="/welcome" style={{ color: c.faint, fontSize: 12.5 }}>About DEDRO</Link> : null}
          <Link href="/privacy" style={{ color: c.faint, fontSize: 12.5 }}>Privacy</Link>
          <Link href="/terms" style={{ color: c.faint, fontSize: 12.5 }}>Terms</Link>
        </View>
        <Pressable onPress={() => {}} />
      </View>
    </Screen>
  );
}
