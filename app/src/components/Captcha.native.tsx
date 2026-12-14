import { useCallback } from 'react';
import { View } from 'react-native';
import { WebView } from 'react-native-webview';

// Cloudflare Turnstile (bot check) for the Android/iOS app.
// The page runs inside a small WebView whose address is the website (the key is allowed for that host).
// The site key is public by design; the matching secret lives only in Supabase (Auth -> Attack Protection).
const SITE_KEY = process.env.EXPO_PUBLIC_TURNSTILE_SITE_KEY ?? '0x4AAAAAAGf0aLBCDOFsLqfO';
const BASE_URL = 'https://dedro.onrender.com';
export const captchaEnabled = !!SITE_KEY;

const PAGE = `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<style>html,body{margin:0;height:100%;background:transparent}body{display:flex;align-items:center;justify-content:center}</style>
<script src="https://challenges.cloudflare.com/turnstile/v0/api.js?onload=ready&render=explicit" async defer></script></head>
<body><div id="c"></div>
<script>
function post(t){window.ReactNativeWebView.postMessage(JSON.stringify({t:t}));}
function ready(){turnstile.render('#c',{sitekey:${JSON.stringify(SITE_KEY)},theme:'dark',
callback:function(t){post(t);},'expired-callback':function(){post(null);},'error-callback':function(){post(null);}});}
</script></body></html>`;

/** Shows the check in the app. Calls onToken(token) when passed, onToken(null) when it expires or fails.
 *  Change `resetKey` after each attempt: a token can be used only once (the box is rebuilt). */
export function Captcha({ onToken, resetKey }: { onToken: (t: string | null) => void; resetKey: number }) {
  const onMessage = useCallback((e: { nativeEvent: { data: string } }) => {
    try {
      const m = JSON.parse(e.nativeEvent.data);
      onToken(typeof m.t === 'string' && m.t.length > 0 ? m.t : null);
    } catch { onToken(null); }
  }, [onToken]);

  if (!captchaEnabled) return null;
  return (
    <View style={{ height: 75, alignSelf: 'stretch' }}>
      <WebView
        key={resetKey}
        source={{ html: PAGE, baseUrl: BASE_URL }}
        originWhitelist={['https://*', 'about:*']}
        javaScriptEnabled
        domStorageEnabled
        style={{ backgroundColor: 'transparent' }}
        scrollEnabled={false}
        onMessage={onMessage}
        onError={() => onToken(null)}
        // Only the check itself may load here; nothing else can navigate this box.
        onShouldStartLoadWithRequest={(r) => r.url === 'about:blank' || r.url.startsWith(BASE_URL) || r.url.startsWith('https://challenges.cloudflare.com')}
      />
    </View>
  );
}
