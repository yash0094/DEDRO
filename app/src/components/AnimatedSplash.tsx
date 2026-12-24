import { useEffect, useRef, useState } from 'react';
import { Animated, Easing, Platform, Pressable, StyleSheet, View, useWindowDimensions } from 'react-native';
import Svg, { Defs, LinearGradient, Polygon, RadialGradient, Rect, Stop } from 'react-native-svg';
import { OPENING_EXIT_MS, OPENING_MS, PALETTES } from '../lib/cinema';
import { useAuth } from '../lib/auth';
import { motion } from '../lib/prefs';
import { isVoiceOn, playIntroSound } from '../lib/voice';
import { LogoMark } from './Logo';
import { Aurora, hexPoints, ModeCinema, Motif, Sky } from './ModeCinema';

/*
 * Opening screen in the phone app (24 December 2026: the same northern-lights opening as the website).
 * Same mark, word and tagline in the same places; behind them stars, northern lights, constellations and hexagon light.
 * Three seconds in all. A tap anywhere enters at once, and plays the intro sound if it is on in Appearance.
 * If the app is still loading, the last picture stays until it is ready. Shown once per app launch.
 * With "reduce motion" (Appearance, or the system setting) the finished picture is shown without movement.
 */
const MARK = 76;
const WORD = 'DEDRO'.split('');
const TAGLINE = 'THE INTEGRATED WORLD OF BUSINESS';
const SEEN = 'dedro.introSeen';
const NEON = '#20D1FF';
const MONO = Platform.select({ ios: 'Menlo', android: 'monospace', default: 'ui-monospace, Menlo, Consolas, monospace' }) as string;
let shownThisLaunch = false;

// The page sets one font for every element, so on the website the monospace font is forced for the intro only.
if (Platform.OS === 'web' && typeof document !== 'undefined' && !document.getElementById('dedro-splash-css')) {
  const el = document.createElement('style');
  el.id = 'dedro-splash-css';
  el.textContent = `[data-dedro-mono], [data-dedro-mono] * { font-family: ${MONO} !important; }`;
  document.head.appendChild(el);
}

function seenOnWeb() {
  try { return Platform.OS === 'web' && typeof sessionStorage !== 'undefined' && sessionStorage.getItem(SEEN) === '1'; } catch { return false; }
}
function markSeen() {
  shownThisLaunch = true;
  try { if (Platform.OS === 'web' && typeof sessionStorage !== 'undefined') sessionStorage.setItem(SEEN, '1'); } catch { /* ignore */ }
}


/** The opening screen, plus the cinematic change of mode that plays over the app on every switch (ModeCinema). */
export function AnimatedSplash() {
  return <><OpeningSplash /><ModeCinema /></>;
}

function OpeningSplash() {
  const { loading } = useAuth();
  const { width: W, height: H } = useWindowDimensions();
  const [visible, setVisible] = useState(!shownThisLaunch && !seenOnWeb());
  const [centre, setCentre] = useState<{ x: number; y: number } | null>(null);
  const nd = Platform.OS !== 'web';
  const still = motion.reduced;
  const v = (from: number) => useRef(new Animated.Value(still ? 1 : from)).current;   // eslint-disable-line react-hooks/rules-of-hooks
  const sky = v(0), deep = v(0), light = v(0), drift = v(0), lines = v(0), glint = useRef(new Animated.Value(0)).current;
  const streak = useRef(new Animated.Value(0)).current, mark = v(0), sweep = useRef(new Animated.Value(0)).current, mirror = v(0), tag = v(0);
  const rings = [useRef(new Animated.Value(0)).current, useRef(new Animated.Value(0)).current, useRef(new Animated.Value(0)).current];
  const letters = WORD.map(() => v(0));
  const out = useRef(new Animated.Value(1)).current;
  const [ready, setReady] = useState(false);
  const closing = useRef(false);

  // The story: 0-1 s dark and stars; 1-2 s northern lights, constellations, the mark appears with light passing through it;
  // 2-3 s the name and tagline, then the app. Matches the website (src/lib/cinemaStage.ts).
  useEffect(() => {
    if (!visible) return;
    if (still) { const t = setTimeout(() => setReady(true), 900); return () => clearTimeout(t); }
    const t = (x: Animated.Value, to: number, delay: number, duration: number, easing = Easing.bezier(0.4, 0, 0.2, 1)) =>
      Animated.timing(x, { toValue: to, delay, duration, easing, useNativeDriver: nd });
    Animated.parallel([
      t(sky, 1, 0, 1800), t(deep, 1, 100, 1500), t(light, 1, 650, 1250), t(drift, 1, 0, 3400, Easing.linear), t(lines, 1, 1000, 1100),
      Animated.sequence([t(glint, 0.9, 650, 225), t(glint, 0, 0, 525)]),
      Animated.sequence([t(streak, 1, 1150, 540), t(streak, 0, 0, 810)]),
      t(mark, 1, 850, 650), t(sweep, 1, 1300, 900, Easing.inOut(Easing.cubic)), t(mirror, 1, 850, 650),
      ...rings.map((r, i) => t(r, 1, 1200 + i * 260, 1500, Easing.out(Easing.quad))),
      ...letters.map((l, i) => t(l, 1, 1550 + i * 70, 400, Easing.out(Easing.quad))),
      t(tag, 1, 1950, 400),
    ]).start();
    const ok = setTimeout(() => setReady(true), OPENING_EXIT_MS);
    return () => clearTimeout(ok);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function close(withSound: boolean, ms: number) {
    if (closing.current) return;
    closing.current = true;
    if (withSound) isVoiceOn().then((on) => { if (on) playIntroSound(); });
    markSeen();
    Animated.timing(out, { toValue: 0, duration: ms, easing: Easing.in(Easing.quad), useNativeDriver: nd }).start(() => setVisible(false));
  }
  // Leaves by itself once the story has played and the app has loaded (the last picture stays while it loads).
  useEffect(() => {
    if (visible && ready && !loading) close(false, still ? 200 : OPENING_MS - OPENING_EXIT_MS);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visible, ready, loading]);
  // Never stays stuck, even if loading never finishes.
  useEffect(() => { if (!visible) return; const t = setTimeout(() => close(false, 300), 12000); return () => clearTimeout(t); // eslint-disable-line react-hooks/exhaustive-deps
  }, [visible]);

  if (!visible) return null;
  const P = PALETTES.opening, cx = centre?.x ?? W / 2, cy = centre?.y ?? H / 2 - 35;
  return (
    <Animated.View style={[styles.root, { opacity: out }]} accessibilityViewIsModal {...({ dataSet: { dedroMono: '1' } } as object)}>
      <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, { opacity: sky, transform: [{ scale: sky.interpolate({ inputRange: [0, 1], outputRange: [1.08, 1] }) }] }]}><Sky W={W} H={H} P={P} cy={cy} /></Animated.View>
      <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, { opacity: light, transform: [{ translateX: drift.interpolate({ inputRange: [0, 1], outputRange: [-W * 0.05, W * 0.03] }) }] }]}><Aurora W={W} H={H} P={P} /></Animated.View>
      <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, { opacity: Animated.multiply(light, 0.6), transform: [{ translateX: drift.interpolate({ inputRange: [0, 1], outputRange: [W * 0.05, -W * 0.05] }) }] }]}><Aurora W={W} H={H} P={P} flip /></Animated.View>
      <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, { opacity: lines }]}><Motif W={W} H={H} P={{ ...P, motif: 'user' }} cx={cx} cy={cy} /></Animated.View>
      <Animated.View pointerEvents="none" style={{ position: 'absolute', left: cx - MARK * 1.4, top: cy - MARK * 1.4, width: MARK * 2.8, height: MARK * 2.8, opacity: deep }}>
        <Svg width={MARK * 2.8} height={MARK * 2.8}><Defs><RadialGradient id="oh" cx="50%" cy="50%" r="50%"><Stop offset="0" stopColor={P.b} stopOpacity="0.3" /><Stop offset="1" stopColor={P.b} stopOpacity="0" /></RadialGradient></Defs><Rect width="100%" height="100%" fill="url(#oh)" /></Svg>
      </Animated.View>
      {still ? null : rings.map((r, i) => (
        <Animated.View key={i} pointerEvents="none" style={{ position: 'absolute', left: cx - 100, top: cy - 100, width: 200, height: 200,
          opacity: r.interpolate({ inputRange: [0, 0.02, 1], outputRange: [0, 0.3, 0] }), transform: [{ scale: r.interpolate({ inputRange: [0, 1], outputRange: [0.44, 1.7] }) }, { rotate: r.interpolate({ inputRange: [0, 1], outputRange: ['0deg', '20deg'] }) }] }}>
          <Svg width={200} height={200}><Polygon points={hexPoints(96)} fill="none" stroke={P.b} strokeWidth={1.2} /></Svg>
        </Animated.View>
      ))}
      <Animated.View pointerEvents="none" style={{ position: 'absolute', left: 0, width: W, top: cy - 0.6, height: 1.2, opacity: streak, transform: [{ scaleX: streak.interpolate({ inputRange: [0, 1], outputRange: [0.2, 1] }) }] }}>
        <Svg width={W} height={2}><Defs><LinearGradient id="os" x1="0" y1="0" x2="1" y2="0"><Stop offset="0" stopColor={P.b} stopOpacity="0" /><Stop offset="0.5" stopColor="#BEECFF" stopOpacity="0.65" /><Stop offset="1" stopColor={P.a} stopOpacity="0" /></LinearGradient></Defs><Rect width={W} height={2} fill="url(#os)" /></Svg>
      </Animated.View>
      <Animated.View pointerEvents="none" style={{ position: 'absolute', left: cx - MARK * 0.36, top: cy - MARK * 0.36, width: MARK * 0.72, height: MARK * 0.72, opacity: glint }}>
        <Svg width={MARK * 0.72} height={MARK * 0.72}><Defs><RadialGradient id="og" cx="50%" cy="50%" r="50%"><Stop offset="0" stopColor="#E6F6FF" stopOpacity="0.95" /><Stop offset="1" stopColor="#E6F6FF" stopOpacity="0" /></RadialGradient></Defs><Rect width="100%" height="100%" fill="url(#og)" /></Svg>
      </Animated.View>
      {/* the mark's faint reflection, fading away below it */}
      <Animated.View pointerEvents="none" style={{ position: 'absolute', left: cx - MARK / 2, top: cy + MARK / 2 + 3, width: MARK, height: MARK, opacity: Animated.multiply(mirror, 0.16), transform: [{ scaleY: -1 }] }}>
        <LogoMark size={MARK} />
        <View style={StyleSheet.absoluteFill}><Svg width={MARK} height={MARK}><Defs><LinearGradient id="of" x1="0" y1="1" x2="0" y2="0"><Stop offset="0" stopColor={P.bg} stopOpacity="0" /><Stop offset="0.62" stopColor={P.bg} stopOpacity="1" /></LinearGradient></Defs><Rect width={MARK} height={MARK} fill="url(#of)" /></Svg></View>
      </Animated.View>

      <Pressable style={StyleSheet.absoluteFill} onPress={() => close(true, 240)} accessibilityRole="button" accessibilityLabel="Enter DEDRO" />
      <View pointerEvents="none" style={{ width: 230, height: 230, alignItems: 'center', justifyContent: 'center' }}
        onLayout={(e) => { const { x, y, width, height } = e.nativeEvent.layout; setCentre({ x: x + width / 2, y: y + height / 2 }); }}>
        <Animated.View style={{ opacity: mark, transform: [{ scale: mark.interpolate({ inputRange: [0, 1], outputRange: [0.9, 1] }) }] }}>
          <LogoMark size={MARK} />
          {/* refraction: a soft white band and a thin cyan one cross the mark at an angle, inside a circle the size of the mark */}
          <View pointerEvents="none" style={{ position: 'absolute', left: -6, top: -6, width: 88, height: 88, borderRadius: 44, overflow: 'hidden' }}>
            <Animated.View style={{ position: 'absolute', top: -30, left: 0, width: 22, height: 150, backgroundColor: 'rgba(255,255,255,0.22)',
              opacity: sweep.interpolate({ inputRange: [0, 0.15, 0.85, 1], outputRange: [0, 1, 1, 0] }),
              transform: [{ translateX: sweep.interpolate({ inputRange: [0, 1], outputRange: [-60, 130] }) }, { rotate: '24deg' }] }} />
            <Animated.View style={{ position: 'absolute', top: -30, left: 0, width: 5, height: 150, backgroundColor: 'rgba(32,209,255,0.55)',
              opacity: sweep.interpolate({ inputRange: [0, 0.2, 0.9, 1], outputRange: [0, 1, 1, 0] }),
              transform: [{ translateX: sweep.interpolate({ inputRange: [0, 1], outputRange: [-34, 156] }) }, { rotate: '24deg' }] }} />
          </View>
        </Animated.View>
      </View>

      <View pointerEvents="none" style={{ flexDirection: 'row', marginTop: 18 }} accessibilityLabel="DEDRO">
        {WORD.map((ch, i) => (
          <Animated.Text key={i} style={[styles.word, { opacity: letters[i], transform: [{ translateY: letters[i].interpolate({ inputRange: [0, 1], outputRange: [8, 0] }) }] }]}>{ch}</Animated.Text>
        ))}
      </View>
      <Animated.Text pointerEvents="none" style={[styles.tag, { opacity: Animated.multiply(tag, 0.9) }]} accessibilityLabel="The integrated world of business">{TAGLINE}</Animated.Text>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  root: { ...StyleSheet.absoluteFillObject, backgroundColor: '#04060F', alignItems: 'center', justifyContent: 'center', zIndex: 999, elevation: 999, overflow: 'hidden' },
  word: { color: '#FFFFFF', fontSize: 22, fontWeight: '700', letterSpacing: 11, marginRight: -3, textShadowColor: NEON, textShadowRadius: 12, textShadowOffset: { width: 0, height: 0 } },
  tag: { color: NEON, fontSize: 9.5, letterSpacing: 2.6, marginTop: 12, minHeight: 14, textAlign: 'center', paddingHorizontal: 16 },
});
