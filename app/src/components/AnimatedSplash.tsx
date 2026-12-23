import { useEffect, useMemo, useRef, useState } from 'react';
import { Animated, Easing, Platform, Pressable, StyleSheet, View, useWindowDimensions } from 'react-native';
import { useAuth } from '../lib/auth';
import { motion } from '../lib/prefs';
import { isVoiceOn, playIntroSound } from '../lib/voice';
import { LogoMark } from './Logo';
import { ModeCinema } from './ModeCinema';

/*
 * Opening screen: only the DEDRO mark, the word and the tagline appear. Behind them, soft glows drift,
 * data motes rise, and small lights orbit the mark. No lines or borders.
 * It closes by itself a moment after it is ready; a tap closes it at once (and plays the intro sound if
 * sound is on in settings; browsers only allow sound after a tap).
 * Shown once per app launch on phones, and once per browser visit on the website.
 * About 2.4 seconds in all (December 2026): the mark appears, a light passes through the crystal once, the word and the tagline follow.
 * With "reduce motion" (Appearance, or the system setting) everything is shown at once, without movement.
 */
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

const rnd = (i: number, k: number) => { const x = Math.sin(i * 12.9898 + k * 78.233) * 43758.5453; return x - Math.floor(x); };
const glow = { shadowColor: NEON, shadowOpacity: 0.9, shadowRadius: 8, shadowOffset: { width: 0, height: 0 } } as const;

/** The opening screen, plus the cinematic change of mode that plays over the app on every switch (ModeCinema). */
export function AnimatedSplash() {
  return <><OpeningSplash /><ModeCinema /></>;
}

function OpeningSplash() {
  const { loading } = useAuth();
  const { width: W, height: H } = useWindowDimensions();
  const [visible, setVisible] = useState(!shownThisLaunch && !seenOnWeb());
  const [ready, setReady] = useState(false);
  const [typed, setTyped] = useState(0);
  const nd = Platform.OS !== 'web';
  const mark = useRef(new Animated.Value(0)).current;
  const letters = useRef(WORD.map(() => new Animated.Value(0))).current;
  const halo = useRef(new Animated.Value(0)).current;
  const spin = useRef(new Animated.Value(0)).current;
  const drift = useRef(new Animated.Value(0)).current;
  const out = useRef(new Animated.Value(1)).current;
  const sweep = useRef(new Animated.Value(0)).current;   // light passing through the crystal, once
  const closing = useRef(false);
  const motes = useMemo(() => Array.from({ length: 34 }, (_, i) => ({
    x: rnd(i, 1) * W, y: H * (0.45 + rnd(i, 2) * 0.55), size: 2 + rnd(i, 3) * 3, dur: 3800 + rnd(i, 4) * 3800, delay: rnd(i, 5) * 3000, rise: H * (0.25 + rnd(i, 6) * 0.3), v: new Animated.Value(0),
  })), [W, H]);

  useEffect(() => {
    if (!visible) return;
    if (motion.reduced) { [mark, ...letters].forEach((v) => v.setValue(1)); setTyped(TAGLINE.length); setReady(true); return; }
    const loops = [
      Animated.loop(Animated.sequence([Animated.timing(halo, { toValue: 1, duration: 1800, easing: Easing.inOut(Easing.sin), useNativeDriver: nd }), Animated.timing(halo, { toValue: 0, duration: 1800, easing: Easing.inOut(Easing.sin), useNativeDriver: nd })])),
      Animated.loop(Animated.timing(spin, { toValue: 1, duration: 7000, easing: Easing.linear, useNativeDriver: nd })),
      Animated.loop(Animated.sequence([Animated.timing(drift, { toValue: 1, duration: 6000, easing: Easing.inOut(Easing.sin), useNativeDriver: nd }), Animated.timing(drift, { toValue: 0, duration: 6000, easing: Easing.inOut(Easing.sin), useNativeDriver: nd })])),
      ...motes.map((m) => Animated.loop(Animated.sequence([Animated.delay(m.delay), Animated.timing(m.v, { toValue: 1, duration: m.dur, easing: Easing.out(Easing.quad), useNativeDriver: nd }), Animated.timing(m.v, { toValue: 0, duration: 0, useNativeDriver: nd })]))),
    ];
    loops.forEach((l) => l.start());
    Animated.sequence([Animated.delay(380), Animated.timing(sweep, { toValue: 1, duration: 950, easing: Easing.inOut(Easing.cubic), useNativeDriver: nd })]).start();
    Animated.sequence([
      Animated.timing(mark, { toValue: 1, duration: 600, easing: Easing.out(Easing.cubic), useNativeDriver: nd }),
      Animated.stagger(80, letters.map((v) => Animated.timing(v, { toValue: 1, duration: 360, easing: Easing.out(Easing.quad), useNativeDriver: nd }))),
    ]).start();
    let i = 0;
    let typer: ReturnType<typeof setInterval> | undefined;
    const startTyping = setTimeout(() => { typer = setInterval(() => { i += 2; setTyped(Math.min(i, TAGLINE.length)); if (i >= TAGLINE.length) { if (typer) clearInterval(typer); setReady(true); } }, 34); }, 850);
    const safety = setTimeout(() => { setReady(true); setTyped(TAGLINE.length); }, 3000);
    return () => { loops.forEach((l) => l.stop()); clearTimeout(startTyping); clearTimeout(safety); if (typer) clearInterval(typer); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function close(withSound: boolean) {
    if (closing.current) return;
    closing.current = true;
    if (withSound) isVoiceOn().then((on) => { if (on) playIntroSound(); });
    markSeen();
    Animated.timing(out, { toValue: 0, duration: 380, easing: Easing.in(Easing.quad), useNativeDriver: nd }).start(() => setVisible(false));
  }
  // Closes by itself once the tagline is typed and the app has loaded.
  useEffect(() => {
    if (!visible || !ready || loading) return;
    const t = setTimeout(() => close(false), 450);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visible, ready, loading]);

  if (!visible) return null;
  const pulse = (a: number, b: number) => ({ opacity: halo.interpolate({ inputRange: [0, 1], outputRange: [a, b] }), transform: [{ scale: halo.interpolate({ inputRange: [0, 1], outputRange: [0.94, 1.06] }) }] });
  const orbit = (size: number, dots: number[], dir: 1 | -1, dot: number) => (
    <Animated.View pointerEvents="none" style={{ position: 'absolute', width: size, height: size, transform: [{ rotate: spin.interpolate({ inputRange: [0, 1], outputRange: dir === 1 ? ['0deg', '360deg'] : ['360deg', '0deg'] }) }] }}>
      {dots.map((deg) => (
        <View key={deg} style={{ position: 'absolute', width: size, height: size, transform: [{ rotate: `${deg}deg` }], alignItems: 'center' }}>
          <View style={[{ width: dot, height: dot, borderRadius: dot, backgroundColor: NEON }, glow]} />
        </View>
      ))}
    </Animated.View>
  );
  return (
    <Animated.View style={[styles.root, { opacity: out }]} accessibilityViewIsModal {...({ dataSet: { dedroMono: '1' } } as object)}>
      <Pressable style={StyleSheet.absoluteFill} onPress={() => close(true)} accessibilityRole="button" accessibilityLabel="Enter DEDRO" />
      <Animated.View pointerEvents="none" style={[styles.ambient, { top: -H * 0.15, left: -W * 0.35, backgroundColor: 'rgba(32,209,255,0.07)', transform: [{ translateX: drift.interpolate({ inputRange: [0, 1], outputRange: [0, W * 0.2] }) }] }]} />
      <Animated.View pointerEvents="none" style={[styles.ambient, { bottom: -H * 0.2, right: -W * 0.4, backgroundColor: 'rgba(32,112,255,0.08)', transform: [{ translateX: drift.interpolate({ inputRange: [0, 1], outputRange: [0, -W * 0.2] }) }] }]} />

      {motes.map((m, i) => (
        <Animated.View key={i} pointerEvents="none" style={[{ position: 'absolute', left: m.x, top: m.y, width: m.size, height: m.size, borderRadius: m.size, backgroundColor: i % 5 === 0 ? '#3DDC97' : NEON },
          { opacity: m.v.interpolate({ inputRange: [0, 0.2, 1], outputRange: [0, 0.8, 0] }), transform: [{ translateY: m.v.interpolate({ inputRange: [0, 1], outputRange: [0, -m.rise] }) }] }]} />
      ))}

      <View pointerEvents="none" style={{ width: 230, height: 230, alignItems: 'center', justifyContent: 'center' }}>
        <Animated.View style={[styles.disc, { width: 230, height: 230, backgroundColor: 'rgba(32,209,255,0.035)' }, pulse(0.7, 1)]} />
        <Animated.View style={[styles.disc, { width: 170, height: 170, backgroundColor: 'rgba(32,209,255,0.055)' }, pulse(0.6, 1)]} />
        <Animated.View style={[styles.disc, { width: 120, height: 120, backgroundColor: 'rgba(32,209,255,0.09)' }, pulse(0.5, 1)]} />
        <Animated.View style={[styles.disc, { width: 110, height: 110, backgroundColor: 'rgba(32,209,255,0.16)', opacity: sweep.interpolate({ inputRange: [0, 0.5, 1], outputRange: [0, 1, 0] }) }]} />
        {orbit(150, [0, 120, 240], 1, 5)}
        {orbit(200, [60, 200], -1, 4)}
        <Animated.View style={{ opacity: mark, transform: [{ scale: mark.interpolate({ inputRange: [0, 1], outputRange: [0.7, 1] }) }] }}>
          <LogoMark size={76} />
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
      <Animated.Text pointerEvents="none" style={styles.tag} accessibilityLabel="The integrated world of business">{TAGLINE.slice(0, typed)}</Animated.Text>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  root: { ...StyleSheet.absoluteFillObject, backgroundColor: '#050812', alignItems: 'center', justifyContent: 'center', zIndex: 999, elevation: 999, overflow: 'hidden' },
  ambient: { position: 'absolute', width: 460, height: 460, borderRadius: 230 },
  disc: { position: 'absolute', borderRadius: 999 },
  word: { color: '#FFFFFF', fontSize: 22, fontWeight: '700', letterSpacing: 11, marginRight: -3, textShadowColor: NEON, textShadowRadius: 12, textShadowOffset: { width: 0, height: 0 } },
  tag: { color: NEON, fontSize: 9.5, letterSpacing: 2.6, marginTop: 12, minHeight: 14, textAlign: 'center', paddingHorizontal: 16, opacity: 0.9 },
});
