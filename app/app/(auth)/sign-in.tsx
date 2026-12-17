import { Link } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { Animated, Easing, Platform, Pressable, Text, View } from 'react-native';
import Svg, { Defs, RadialGradient, Rect, Stop } from 'react-native-svg';
import { Captcha, captchaEnabled } from '../../src/components/Captcha';
import { Button, ErrorText, Field, Screen } from '../../src/components/ui';
import { errorText, supabase } from '../../src/lib/supabase';
import { c } from '../../src/theme';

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

  const enter = useRef(new Animated.Value(0)).current;
  const pulse = useRef(new Animated.Value(0)).current;
  const shine = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    Animated.loop(Animated.sequence([
      Animated.timing(pulse, { toValue: 1, duration: 2600, easing: Easing.inOut(Easing.sin), useNativeDriver: true }),
      Animated.timing(pulse, { toValue: 0, duration: 2600, easing: Easing.inOut(Easing.sin), useNativeDriver: true }),
    ])).start();
    Animated.loop(Animated.sequence([
      Animated.delay(1800),
      Animated.timing(shine, { toValue: 1, duration: 1300, easing: Easing.inOut(Easing.cubic), useNativeDriver: true }),
      Animated.timing(shine, { toValue: 0, duration: 0, useNativeDriver: true }),
      Animated.delay(2600),
    ])).start();
  }, [pulse, shine]);
  useEffect(() => { Animated.timing(enter, { toValue: 1, duration: 700, easing: Easing.out(Easing.cubic), useNativeDriver: true }).start(); }, [enter]);

  return (
    <Screen withNav={false}>
      <View style={{ alignItems: 'center', paddingTop: 36 }}>
        <View style={{ width: 260, height: 260, alignItems: 'center', justifyContent: 'center' }}>
          <Animated.View style={{ position: 'absolute', width: 260, height: 260, opacity: pulse.interpolate({ inputRange: [0, 1], outputRange: [0.6, 1] }), transform: [{ scale: pulse.interpolate({ inputRange: [0, 1], outputRange: [0.94, 1.06] }) }] }} pointerEvents="none">
            <Svg width="100%" height="100%" viewBox="0 0 100 100">
              <Defs>
                <RadialGradient id="h" cx="50" cy="50" r="50" gradientUnits="userSpaceOnUse">
                  <Stop offset="0" stopColor={c.amethyst} stopOpacity="0.45" />
                  <Stop offset="0.55" stopColor={c.amethystDeep} stopOpacity="0.18" />
                  <Stop offset="1" stopColor={c.obsidian} stopOpacity="0" />
                </RadialGradient>
              </Defs>
              <Rect x="0" y="0" width="100" height="100" fill="url(#h)" />
            </Svg>
          </Animated.View>
          <Animated.Image source={require('../../assets/logo-d.png')} resizeMode="contain"
            style={{ width: 120, height: 120, opacity: enter, transform: [{ scale: enter.interpolate({ inputRange: [0, 1], outputRange: [0.85, 1] }) }] }} />
          <View pointerEvents="none" style={{ position: 'absolute', width: 120, height: 120, overflow: 'hidden' }}>
            <Animated.View style={{ position: 'absolute', top: -30, width: 26, height: 180, backgroundColor: 'rgba(255,255,255,0.22)',
              transform: [{ translateX: shine.interpolate({ inputRange: [0, 1], outputRange: [-60, 150] }) }, { rotate: '20deg' }] }} />
          </View>
        </View>
        <Text style={{ color: c.ink, fontSize: 34, fontWeight: '700', letterSpacing: 0.4, marginTop: -30 }}>Welcome to DEDRO</Text>
        <Text style={{ color: c.muted, fontSize: 16, marginTop: 8, textAlign: 'center' }}>Discover companies. Work, invest and grow.</Text>
      </View>
      <Animated.View style={{ opacity: enter, transform: [{ translateY: enter.interpolate({ inputRange: [0, 1], outputRange: [24, 0] }) }], gap: 14, marginTop: 8,
        backgroundColor: 'rgba(255,255,255,0.06)', borderColor: 'rgba(255,255,255,0.14)', borderWidth: 1, borderRadius: 28, padding: 18 }}>
      {mode === 'quick' ? (
        <>
          <Field label="Your name" value={name} onChangeText={setName} autoComplete="name" maxLength={80}
            returnKeyType="go" onSubmitEditing={() => name.trim().length >= 2 && quickStart()} />
          <ErrorText text={err} />
          {Platform.OS === 'web' ? <Button title="Continue with Google" kind="ghost" onPress={google} busy={busy} /> : null}
          <Captcha onToken={setToken} resetKey={resetKey} />
          <Button kind="light" title="Get started" onPress={quickStart} busy={busy} disabled={name.trim().length < 2 || needsCheck} />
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
      </Animated.View>
    </Screen>
  );
}
