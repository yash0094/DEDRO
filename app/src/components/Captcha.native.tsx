import { useCallback, useEffect, useState } from 'react';
import { Text, View } from 'react-native';
import { WebView } from 'react-native-webview';
import { c } from '../theme';

// Cloudflare Turnstile (bot check) for the Android/iOS app.
// Cloudflare asks that the check runs on a real web page, so the app opens the website's small page
// /human-check.html inside a WebView (a page made inside the app gets stuck on "Verifying...").
// The site key is public by design; the matching secret lives only in Supabase (Auth -> Attack Protection).
const SITE_KEY = process.env.EXPO_PUBLIC_TURNSTILE_SITE_KEY ?? '0x4AAAAAAGf0aLBCDOFsLqfO';
const BASE_URL = 'https://dedro.onrender.com';
const PAGE = `${BASE_URL}/human-check.html?k=${encodeURIComponent(SITE_KEY)}`;
export const captchaEnabled = !!SITE_KEY;

/** Shows the check in the app. Calls onToken(token) when passed, onToken(null) when it expires or fails.
 *  Change `resetKey` after each attempt: a token can be used only once (the box is rebuilt). */
export function Captcha({ onToken, resetKey }: { onToken: (t: string | null) => void; resetKey: number }) {
  const [again, setAgain] = useState(0);
  const [slow, setSlow] = useState(false);
  const [passed, setPassed] = useState(false);

  // If it has not passed after 20 seconds, offer to start the check again.
  useEffect(() => { setSlow(false); setPassed(false); const t = setTimeout(() => setSlow(true), 20000); return () => clearTimeout(t); }, [resetKey, again]);

  const onMessage = useCallback((e: { nativeEvent: { data: string } }) => {
    try {
      const m = JSON.parse(e.nativeEvent.data);
      const ok = typeof m.t === 'string' && m.t.length > 0;
      setPassed(ok);
      onToken(ok ? m.t : null);
    } catch { onToken(null); }
  }, [onToken]);

  if (!captchaEnabled) return null;
  return (
    <View style={{ alignSelf: 'stretch', gap: 6 }}>
      <View style={{ height: 75, alignSelf: 'stretch' }}>
        <WebView
          key={`${resetKey}-${again}`}
          source={{ uri: PAGE }}
          originWhitelist={['https://*', 'about:blank', 'about:srcdoc']}
          javaScriptEnabled
          domStorageEnabled
          thirdPartyCookiesEnabled
          sharedCookiesEnabled
          allowsInlineMediaPlayback
          setSupportMultipleWindows={false}
          style={{ backgroundColor: 'transparent' }}
          scrollEnabled={false}
          onMessage={onMessage}
          onError={() => onToken(null)}
          // Only the check itself may load here; nothing else can navigate this box.
          onShouldStartLoadWithRequest={(r) => r.url.startsWith('about:') || r.url.startsWith(BASE_URL) || r.url.startsWith('https://challenges.cloudflare.com')}
        />
      </View>
      {slow && !passed ? (
        <Text accessibilityRole="button" onPress={() => { onToken(null); setAgain((n) => n + 1); }} style={{ color: c.faint, fontSize: 12.5, textAlign: 'center' }}>
          Bot check taking long? Tap here to start it again.
        </Text>
      ) : null}
    </View>
  );
}
