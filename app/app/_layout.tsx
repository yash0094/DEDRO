import { Stack, router, useSegments } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';
import { Platform, View, useWindowDimensions } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { AnimatedSplash } from '../src/components/AnimatedSplash';
import { Sidebar } from '../src/components/Sidebar';
import { Loading } from '../src/components/ui';
import { AuthProvider, useAuth } from '../src/lib/auth';
import { loadPrefs } from '../src/lib/prefs';
import { bp, c } from '../src/theme';

// Website: Manrope everywhere, a soft blue light at the top of the page, hover styles for focus rings.
if (Platform.OS === 'web' && typeof document !== 'undefined' && !document.getElementById('dedro-css')) {
  const el = document.createElement('style');
  el.id = 'dedro-css';
  el.textContent = `@font-face { font-family: 'Manrope'; src: url('/fonts/Manrope.ttf') format('truetype'); font-weight: 200 800; font-display: swap; }
html, body, #root { background-color: ${c.obsidian}; background-image: radial-gradient(110% 55% at 50% -12%, rgba(57,120,216,0.18), rgba(8,12,20,0) 62%); background-attachment: fixed; }
*, input, textarea, button { font-family: 'Manrope', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif !important; -webkit-font-smoothing: antialiased; }
:focus-visible { outline: 2px solid ${c.amethystBright}; outline-offset: 2px; border-radius: 8px; }
::selection { background: rgba(57,120,216,0.35); }`;
  document.head.appendChild(el);
}
loadPrefs();

const PUBLIC = ['welcome', 'privacy', 'terms'];

function Gate() {
  const { session, loading } = useAuth();
  const seg = useSegments();
  const { width } = useWindowDimensions();
  const first = seg[0] ?? '';

  useEffect(() => {
    if (loading) return;
    const inAuth = first === 'sign-in';
    if (!session && !inAuth && !PUBLIC.includes(first)) router.replace(Platform.OS === 'web' ? '/welcome' : '/sign-in');
    if (session && (inAuth || first === 'welcome')) router.replace('/');
  }, [session, loading, first]);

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
  const stack = <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: c.obsidian }, animation: 'slide_from_right' }} />;
  const sidebar = Platform.OS === 'web' && width >= bp.desktop && !!session && first !== 'sign-in' && !PUBLIC.includes(first);
  if (!sidebar) return stack;
  return (
    <View style={{ flex: 1, flexDirection: 'row', backgroundColor: c.obsidian }}>
      <Sidebar />
      <View style={{ flex: 1 }}>{stack}</View>
    </View>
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
