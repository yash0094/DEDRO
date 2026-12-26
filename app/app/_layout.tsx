import { DefaultTheme, ThemeProvider } from '@react-navigation/native';
import { Stack, router, useSegments, type ErrorBoundaryProps } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { cloneElement, useEffect } from 'react';
import { Platform, StyleSheet, Text, TextInput, View, useWindowDimensions } from 'react-native';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import { AnimatedSplash } from '../src/components/AnimatedSplash';
import { AppLock } from '../src/components/AppLock';
import { ScreenTimeTracker } from '../src/components/ScreenTimeTracker';
import { Sidebar } from '../src/components/Sidebar';
import { Button, Empty, Loading, Notice } from '../src/components/ui';
import { AuthProvider, useAuth } from '../src/lib/auth';
import { StepGate } from '../src/components/StepGate';
import { reportError, watchErrors } from '../src/lib/errors';
import { loadPrefs } from '../src/lib/prefs';
import { TERMS_VERSION } from '../src/lib/legal';
import { activeModes, modeFromProfile, setMode, useMode } from '../src/lib/mode';
import { screenBg } from '../src/lib/modeColours';
import { useMaintenance } from '../src/lib/site';
import { useUniverseSync } from '../src/lib/universeSync';
import { supabase } from '../src/lib/supabase';
import { bp, c, FONT } from '../src/theme';

// Website: Times New Roman everywhere, soft sky-blue light at the top of the page, focus rings.
if (Platform.OS === 'web' && typeof document !== 'undefined' && !document.getElementById('dedro-css')) {
  const el = document.createElement('style');
  el.id = 'dedro-css';
  el.textContent = `html, body, #root { background-color: ${c.obsidian}; background-image: radial-gradient(90% 50% at 15% -10%, rgba(32,209,255,0.10), rgba(5,8,18,0) 60%), radial-gradient(70% 45% at 100% 0%, rgba(32,112,255,0.10), rgba(5,8,18,0) 60%); background-attachment: fixed; }
*, input, textarea, button { font-family: ${FONT} !important; -webkit-font-smoothing: antialiased; }
:focus-visible { outline: 2px solid ${c.amethystBright}; outline-offset: 2px; border-radius: 8px; }
::selection { background: rgba(32,209,255,0.35); }`;
  document.head.appendChild(el);
}
// Phones: give every Text and TextInput the serif font. (The website does it with the CSS above.)
if (Platform.OS !== 'web') try {
  const family = Platform.OS === 'ios' ? 'Times New Roman' : 'serif';
  for (const Comp of [Text, TextInput] as any[]) {
    const orig = Comp.render;
    if (typeof orig !== 'function' || Comp.__dedroFont) continue;
    Comp.__dedroFont = true;
    Comp.render = function (...args: any[]) {
      const el = orig.apply(this, args);
      return el && el.props ? cloneElement(el, { style: [{ fontFamily: family }, el.props.style] }) : el;
    };
  }
} catch { /* if the patch is not possible, phones keep the default font */ }
// Website and phones: every Text and TextInput is at least bold (700). Text already bolder (headings at 800 and 900) keeps its weight.
try {
  for (const Comp of [Text, TextInput] as any[]) {
    const orig = Comp.render;
    if (typeof orig !== 'function' || Comp.__dedroBold) continue;
    Comp.__dedroBold = true;
    Comp.render = function (props: any, ...rest: any[]) {
      const w = Number(StyleSheet.flatten(props?.style)?.fontWeight ?? 400);
      return orig.call(this, w >= 700 ? props : { ...props, style: [props?.style, { fontWeight: '700' }] }, ...rest);
    };
  }
} catch { /* if the patch is not possible, text keeps its normal weight */ }
loadPrefs();
watchErrors();

/** Shown instead of a blank page when a screen breaks. The rest of the app keeps working. */
export function ErrorBoundary({ error, retry }: ErrorBoundaryProps) {
  useEffect(() => { reportError('crash', error); }, [error]);
  return (
    <View style={{ flex: 1, backgroundColor: c.obsidian, justifyContent: 'center', padding: 20 }}>
      <Empty title="This screen had a problem" body="Nothing you saved is lost. Try again, or go back to the start."
        action={<View style={{ flexDirection: 'row', gap: 10, marginTop: 6 }}><Button title="Try again" size="sm" onPress={() => retry()} /><Button title="Go to start" size="sm" kind="secondary" onPress={() => { if (Platform.OS === 'web') location.assign('/'); else { router.replace('/'); retry(); } }} /></View>} />
    </View>
  );
}

const PUBLIC = ['welcome', 'privacy', 'terms', 'refunds', 'contact'];
const SOLO = ['sign-in', 'onboarding', 'accept-terms', 'reset-password']; // full-screen pages without the desktop sidebar

function Gate() {
  const { session, loading, profile, isGuest, paused, needsStep } = useAuth();
  const work = useMaintenance();
  useUniverseSync();
  const seg = useSegments();
  const { width } = useWindowDimensions();
  const first = seg[0] ?? '';

  useEffect(() => {
    if (loading || needsStep || first === 'reset-password') return;   // choosing a new password comes before anything else
    const inAuth = first === 'sign-in';
    if (!session && !inAuth && !PUBLIC.includes(first)) router.replace(Platform.OS === 'web' ? '/welcome' : '/sign-in');
    if (session && (inAuth || first === 'welcome')) router.replace('/');
    // Everyone with an account agrees to the Terms once (guests only look around, so they skip it).
    else if (session && !isGuest && profile && (profile.terms_version !== TERMS_VERSION || !profile.adult_confirmed_at) && first !== 'accept-terms' && !PUBLIC.includes(first)) router.replace('/accept-terms');
    // First sign-in: choose User, Investor or Founder (guests skip this; they can only look around).
    else if (session && !isGuest && profile && !profile.account_type && first !== 'onboarding' && first !== 'accept-terms' && !PUBLIC.includes(first)) router.replace('/onboarding');
  }, [session, loading, first, profile, isGuest, needsStep]);
  // The link in the "reset password" e-mail may land on the start page: take the person to the right screen.
  useEffect(() => { const { data } = supabase.auth.onAuthStateChange((e) => { if (e === 'PASSWORD_RECOVERY') router.replace('/reset-password'); }); return () => data.subscription.unsubscribe(); }, []);
  useEffect(() => { modeFromProfile(profile?.account_type); }, [profile?.account_type]);
  // A saved environment that this account has not switched on (another account used this device, or it was reset) falls back to Member.
  const openMode = useMode();
  useEffect(() => { if (profile && Array.isArray(profile.modes) && !activeModes(profile).includes(openMode)) setMode('user'); }, [profile, openMode]);

  // Ctrl+K or "/" on the website opens search, like a command palette.
  useEffect(() => {
    if (Platform.OS !== 'web' || typeof window === 'undefined' || !session) return;
    const onKey = (e: KeyboardEvent) => {
      const typing = (e.target as HTMLElement | null)?.closest?.('input, textarea');
      if ((e.key === 'k' && (e.ctrlKey || e.metaKey)) || (e.key === '/' && !typing)) { e.preventDefault(); router.push('/search'); }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [session]);

  if (loading) return <Loading />;
  if (needsStep) return <StepGate />;   // the code from the authenticator app comes before everything, a new password included
  const screens = <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: screenBg }, animation: 'slide_from_right' }} />;
  const banner = work !== null ? `DEDRO is being worked on${work ? `: ${work}` : ''}. ${profile?.role === 'admin' ? 'Only admins can save things now.' : 'You can look around, but nothing can be saved until it is done.'}` : paused !== null ? `Your account is paused${paused ? `: ${paused}` : ''}. You can look around, download your data or write to us in Support.` : null;
  // Always the same frame, so a banner that comes or goes never restarts the screen you are on.
  const stack = (
    <View style={{ flex: 1, backgroundColor: screenBg }}>
      {banner !== null ? <SafeAreaView edges={['top']} style={{ paddingHorizontal: 12, paddingTop: 8 }}><Notice tone="caution" text={banner} /></SafeAreaView> : null}
      <View style={{ flex: 1 }}>{screens}</View>
    </View>
  );
  const sidebar = Platform.OS === 'web' && width >= bp.desktop && !!session && !SOLO.includes(first) && !PUBLIC.includes(first);
  if (!sidebar) return stack;
  return (
    <View style={{ flex: 1, flexDirection: 'row', backgroundColor: screenBg }}>
      <Sidebar />
      <View style={{ flex: 1 }}>{stack}</View>
    </View>
  );
}

export default function Root() {
  return (
    <SafeAreaProvider style={{ backgroundColor: screenBg }}>
      <StatusBar style="light" />
      {/* The navigator paints its own background behind every screen: it follows the screen colour, so a chosen universe shows through. */}
      <ThemeProvider value={{ ...DefaultTheme, colors: { ...DefaultTheme.colors, background: screenBg } }}>
        <AuthProvider><Gate /><AppLock /><ScreenTimeTracker /><AnimatedSplash /></AuthProvider>
      </ThemeProvider>
    </SafeAreaProvider>
  );
}
