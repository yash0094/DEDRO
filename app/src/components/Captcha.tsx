import { useEffect, useRef } from 'react';
import { Platform, View } from 'react-native';

// Cloudflare Turnstile (bot check). The site key is public by design;
// the matching secret lives only in Supabase (Auth → Attack Protection).
const SITE_KEY = process.env.EXPO_PUBLIC_TURNSTILE_SITE_KEY ?? '0x4AAAAAAGf0aLBCDOFsLqfO';
export const captchaEnabled = Platform.OS === 'web' && !!SITE_KEY;

let loader: Promise<void> | null = null;
function loadScript(): Promise<void> {
  if (!loader) {
    loader = new Promise((resolve, reject) => {
      const s = document.createElement('script');
      s.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';
      s.async = true;
      s.onload = () => resolve();
      s.onerror = () => { loader = null; reject(new Error('captcha script failed')); };
      document.head.appendChild(s);
    });
  }
  return loader;
}

/** Shows the check on web. Calls onToken(token) when passed, onToken(null) when it expires or fails.
 *  Change `resetKey` after each attempt: a token can be used only once. */
export function Captcha({ onToken, resetKey }: { onToken: (t: string | null) => void; resetKey: number }) {
  const ref = useRef<any>(null);
  useEffect(() => {
    if (!captchaEnabled) return;
    let dead = false;
    let id: string | undefined;
    loadScript().then(() => {
      const ts = (window as any).turnstile;
      if (dead || !ref.current || !ts) return;
      id = ts.render(ref.current, {
        sitekey: SITE_KEY,
        theme: 'dark',
        callback: (t: string) => onToken(t),
        'expired-callback': () => onToken(null),
        'error-callback': () => onToken(null),
      });
    }).catch(() => onToken(null));
    return () => { dead = true; try { (window as any).turnstile?.remove(id); } catch { /* ignore */ } };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [resetKey]);
  if (!captchaEnabled) return null;
  return <View ref={ref} style={{ minHeight: 65, alignItems: 'center' }} />;
}
