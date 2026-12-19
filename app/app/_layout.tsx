import { Stack, router, useSegments } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { cloneElement, useEffect } from 'react';
import { Platform, Text, TextInput, View, useWindowDimensions } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { AnimatedSplash } from '../src/components/AnimatedSplash';
import { Sidebar } from '../src/components/Sidebar';
import { Loading } from '../src/components/ui';
import { AuthProvider, useAuth } from '../src/lib/auth';
import { loadPrefs } from '../src/lib/prefs';
import { bp, c, FONT } from '../src/theme';

// Website: Times New Roman everywhere, soft violet and pink light at the top of the page, focus rings.
if (Platform.OS === 'web' && typeof document !== 'undefined' && !document.getElementById('dedro-css')) {
  const el = document.createElement('style');
  el.id = 'dedro-css';
  el.textContent = `html, body, #root { background-color: ${c.obsidian}; background-image: radial-gradient(90% 50% at 15% -10%, rgba(139,92,246,0.28), rgba(9,7,20,0) 60%), radial-gradient(70% 45% at 100% 0%, rgba(244,114,182,0.14), rgba(9,7,20,0) 60%); background-attachment: fixed; }
*, input, textarea, button { font-family: ${FONT} !important; -webkit-font-smoothing: antialiased; }
:focus-visible { outline: 2px solid ${c.amethystBright}; outline-offset: 2px; border-radius: 8px; }
::selection { background: rgba(139,92,246,0.45); }`;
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
