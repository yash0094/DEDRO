import { Stack, router, useSegments } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import React, { useEffect } from 'react';
import { Platform, Text, TextInput, View, useWindowDimensions } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { AuthProvider, useAuth } from '../src/lib/auth';
import { loadPrefs } from '../src/lib/prefs';
import { AnimatedSplash } from '../src/components/AnimatedSplash';
import { Sidebar } from '../src/components/Sidebar';
import { Loading } from '../src/components/ui';
import { bp, c } from '../src/theme';

// Website only: one clean sans-serif font everywhere (San Francisco on iPhone/Mac, the phone's own sans font elsewhere).
// The web build is a single page, so the font is set here when the app starts.
if (Platform.OS === 'web' && typeof document !== 'undefined' && !document.getElementById('dedro-font')) {
  const el = document.createElement('style');
  el.id = 'dedro-font';
  el.textContent = `@font-face { font-family: 'ManropeDedro'; src: url('/fonts/Manrope.ttf') format('truetype'); font-weight: 100 900; font-style: normal; font-display: swap; }
html, body, #root { background-color: ${c.obsidian}; background-image: radial-gradient(120% 60% at 50% -10%, rgba(57,120,216,0.22), rgba(8,12,20,0) 60%); background-attachment: fixed; }
*, *::before, *::after, body, input, textarea, button, select, div, span, a { font-family: 'ManropeDedro', -apple-system, BlinkMacSystemFont, "SF Pro Text", "SF Pro Display", system-ui, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif !important; -webkit-font-smoothing: antialiased; }`;
  document.head.appendChild(el);
}

// Second safety net (website only): give every Text and TextInput the sans-serif font directly,
// so it no longer depends on the page's CSS being applied.
if (Platform.OS === 'web') {
  const FONT = '"ManropeDedro", -apple-system, BlinkMacSystemFont, "SF Pro Text", system-ui, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif';
  for (const Comp of [Text, TextInput] as any[]) {
    if (Comp.__dedroFont || typeof Comp.render !== 'function') continue;
    const orig = Comp.render;
    Comp.render = function (...args: any[]) {
      const el = orig.apply(this, args);
      // Nested text renders straight to a DOM <span>, which only accepts a style object. Leave those alone:
      // the page-wide CSS rule above already gives them the font.
      if (!el || typeof el.type === 'string') return el;
      return React.cloneElement(el, { style: [{ fontFamily: FONT }, el.props.style] });
    };
    Comp.__dedroFont = true;
  }
}

function Gate() {
  const { session, loading } = useAuth();
  const segments = useSegments();
  const { width } = useWindowDimensions();

  // Real Supabase session only. There is no demo or offline login.
  useEffect(() => {
    if (loading) return;
    const inAuth = segments[0] === '(auth)';
    // Privacy policy and terms must be readable without signing in (sign-up links and the Play Store listing use them).
    // The website's landing page is public too; signed-out web visitors start there, the phone app goes straight to sign-in.
    const isPublic = segments[0] === 'privacy' || segments[0] === 'terms-of-use' || segments[0] === 'welcome';
    if (!session && !inAuth && !isPublic) router.replace(Platform.OS === 'web' ? '/welcome' : '/sign-in');
    if (session && (inAuth || segments[0] === 'welcome')) router.replace('/');
  }, [session, loading, segments]);

  if (loading) return <Loading />;
  const stack = <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: c.obsidian }, animation: 'slide_from_right' }} />;
  // Wide screens on the website get a left sidebar instead of the bottom bar.
  const sidebar = Platform.OS === 'web' && width >= bp.desktop && !!session && segments[0] !== '(auth)' && segments[0] !== 'welcome';
  if (!sidebar) return stack;
  return (
    <View style={{ flex: 1, flexDirection: 'row', backgroundColor: c.obsidian }}>
      <Sidebar />
      <View style={{ flex: 1 }}>{stack}</View>
    </View>
  );
}

loadPrefs();

export default function Root() {
  return (
    <SafeAreaProvider style={{ backgroundColor: c.obsidian }}>
      <StatusBar style="light" />
      <AuthProvider><Gate /><AnimatedSplash /></AuthProvider>
    </SafeAreaProvider>
  );
}
