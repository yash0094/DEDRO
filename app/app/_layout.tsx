import { Stack, router, useSegments } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';
import { Platform } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { AuthProvider, useAuth } from '../src/lib/auth';
import { AnimatedSplash } from '../src/components/AnimatedSplash';
import { Loading } from '../src/components/ui';
import { c } from '../src/theme';

// Website only: one clean sans-serif font everywhere (San Francisco on iPhone/Mac, the phone's own sans font elsewhere).
// The web build is a single page, so the font is set here when the app starts.
if (Platform.OS === 'web' && typeof document !== 'undefined' && !document.getElementById('dedro-font')) {
  const el = document.createElement('style');
  el.id = 'dedro-font';
  el.textContent = `html, body, #root { background-color: ${c.obsidian}; }
*, *::before, *::after, body, input, textarea, button, select, div, span, a { font-family: -apple-system, BlinkMacSystemFont, "SF Pro Text", "SF Pro Display", system-ui, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif !important; -webkit-font-smoothing: antialiased; }`;
  document.head.appendChild(el);
}

function Gate() {
  const { session, loading } = useAuth();
  const segments = useSegments();

  // Real Supabase session only. There is no demo or offline login.
  useEffect(() => {
    if (loading) return;
    const inAuth = segments[0] === '(auth)';
    // Privacy policy and terms must be readable without signing in (sign-up links and the Play Store listing use them).
    const isPublic = segments[0] === 'privacy' || segments[0] === 'terms-of-use';
    if (!session && !inAuth && !isPublic) router.replace('/sign-in');
    if (session && inAuth) router.replace('/');
  }, [session, loading, segments]);

  if (loading) return <Loading />;
  return (
    <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: c.obsidian }, animation: 'slide_from_right' }} />
  );
}

export default function Root() {
  return (
    <SafeAreaProvider style={{ backgroundColor: c.obsidian }}>
      <StatusBar style="light" />
      <AuthProvider><Gate /><AnimatedSplash /></AuthProvider>
    </SafeAreaProvider>
  );
}
