import { useEffect, useMemo, useRef, useState } from 'react';
import { Animated, Easing, Platform, Pressable, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import Svg, { Line, Path } from 'react-native-svg';
import { useAuth } from '../lib/auth';
import { motion } from '../lib/prefs';
import { isVoiceOn, playIntroSound, setVoiceOn } from '../lib/voice';
import { c } from '../theme';
import { LogoMark } from './Logo';

/*
 * Opening screen, "from the future" look: glowing grid, a scan line, HUD brackets round the DEDRO mark,
 * pulsing rings, the word glowing in, the tagline typed out, and a neon market line drawing itself.
 * Sound plays only after the tap (browsers require it) and can be switched off here. Skip closes it at once.
 * Shown once per app launch on phones, and once per browser visit on the website.
 * The market line is decoration only: it is not real data.
 */
const WORD = 'DEDRO'.split('');
const TAGLINE = 'THE INTEGRATED WORLD OF BUSINESS';
const STATUS = ['SYSTEM  ONLINE', 'MODE  SIMULATED MONEY', 'READY'];
const SEEN = 'dedro.introSeen';
const NEON = '#4FD8FF', GREEN = '#3DDC97';
const MONO = Platform.select({ ios: 'Menlo', android: 'monospace', default: 'ui-monospace, Menlo, Consolas, monospace' }) as string;
const AnimatedPath = Animated.createAnimatedComponent(Path);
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

// A fixed rising line with small dips, so it looks the same every launch.
const SERIES = [0.1, 0.16, 0.12, 0.2, 0.26, 0.22, 0.3, 0.38, 0.33, 0.42, 0.5, 0.46, 0.55, 0.62, 0.58, 0.68, 0.76, 0.72, 0.84, 0.92];
function chartPath(w: number, h: number) {
  const pts = SERIES.map((v, i) => [(i / (SERIES.length - 1)) * w, h - v * h * 0.9 - 6] as const);
  let len = 0;
  pts.forEach((p, i) => { if (i) len += Math.hypot(p[0] - pts[i - 1][0], p[1] - pts[i - 1][1]); });
  return { d: pts.map((p, i) => `${i ? 'L' : 'M'}${p[0].toFixed(1)} ${p[1].toFixed(1)}`).join(' '), len: Math.ceil(len) + 4 };
}

export function AnimatedSplash() {
  const { loading } = useAuth();
  const { width: W, height: H } = useWindowDimensions();
  const [visible, setVisible] = useState(!shownThisLaunch && !seenOnWeb());
  const [ready, setReady] = useState(false);
  const [sound, setSound] = useState(true);
  const [typed, setTyped] = useState(0);
  const [cursor, setCursor] = useState(true);
  const nd = Platform.OS !== 'web';
  const mark = useRef(new Animated.Value(0)).current;
  const letters = useRef(WORD.map(() => new Animated.Value(0))).current;
  const draw = useRef(new Animated.Value(0)).current;
  const scan = useRef(new Animated.Value(0)).current;
  const ringA = useRef(new Animated.Value(0)).current;
  const ringB = useRef(new Animated.Value(0)).current;
  const status = useRef(STATUS.map(() => new Animated.Value(0))).current;
  const cta = useRef(new Animated.Value(0)).current;
  const out = useRef(new Animated.Value(1)).current;
  const chart = useMemo(() => chartPath(W, 120), [W]);
  const grid = useMemo(() => {
    const g: { x1: number; y1: number; x2: number; y2: number }[] = [];
    for (let x = 0; x <= W; x += 40) g.push({ x1: x, y1: 0, x2: x, y2: H });
    for (let y = 0; y <= H; y += 40) g.push({ x1: 0, y1: y, x2: W, y2: y });
    return g;
  }, [W, H]);

  useEffect(() => { isVoiceOn().then(setSound); }, []);

  useEffect(() => {
    if (!visible) return;
    if (motion.reduced) {
      [mark, draw, ...letters, ...status].forEach((v) => v.setValue(1));
      setTyped(TAGLINE.length); setCursor(false); setReady(true);
      return;
    }
    const loops = [
      Animated.loop(Animated.timing(scan, { toValue: 1, duration: 2600, easing: Easing.linear, useNativeDriver: nd })),
      Animated.loop(Animated.timing(ringA, { toValue: 1, duration: 2400, easing: Easing.out(Easing.quad), useNativeDriver: nd })),
      Animated.loop(Animated.sequence([Animated.delay(1200), Animated.timing(ringB, { toValue: 1, duration: 2400, easing: Easing.out(Easing.quad), useNativeDriver: nd })])),
    ];
    loops.forEach((l) => l.start());
    Animated.timing(draw, { toValue: 1, duration: 2300, easing: Easing.inOut(Easing.cubic), useNativeDriver: false }).start();
    Animated.sequence([
      Animated.timing(mark, { toValue: 1, duration: 650, easing: Easing.out(Easing.cubic), useNativeDriver: nd }),
      Animated.stagger(90, letters.map((v) => Animated.timing(v, { toValue: 1, duration: 320, easing: Easing.out(Easing.quad), useNativeDriver: nd }))),
      Animated.stagger(260, status.map((v) => Animated.timing(v, { toValue: 1, duration: 240, useNativeDriver: nd }))),
    ]).start(() => setReady(true));
    let i = 0;
    let typer: ReturnType<typeof setInterval> | undefined;
    const startTyping = setTimeout(() => { typer = setInterval(() => { i += 1; setTyped(i); if (i >= TAGLINE.length && typer) clearInterval(typer); }, 38); }, 1000);
    const blink = setInterval(() => setCursor((x) => !x), 480);
    const safety = setTimeout(() => { setReady(true); setTyped(TAGLINE.length); }, 4200);
    return () => { loops.forEach((l) => l.stop()); clearTimeout(startTyping); clearTimeout(safety); clearInterval(blink); if (typer) clearInterval(typer); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (ready && !loading) Animated.timing(cta, { toValue: 1, duration: 300, useNativeDriver: nd }).start();
  }, [ready, loading, cta, nd]);

  function close(withSound: boolean) {
    if (withSound) playIntroSound();
    markSeen();
    Animated.timing(out, { toValue: 0, duration: 360, easing: Easing.in(Easing.quad), useNativeDriver: nd }).start(() => setVisible(false));
  }
  function toggleSound() { const next = !sound; setSound(next); setVoiceOn(next); }

  if (!visible) return null;
  const canEnter = ready && !loading;
  const ring = (v: Animated.Value) => ({
    opacity: v.interpolate({ inputRange: [0, 0.15, 1], outputRange: [0, 0.45, 0] }),
    transform: [{ scale: v.interpolate({ inputRange: [0, 1], outputRange: [0.7, 2.3] }) }],
  });
  const BOX = 150, B = 22;
  const bracket = (pos: object, edge: object) => <View style={[{ position: 'absolute', width: B, height: B, borderColor: NEON }, pos, edge]} />;
  return (
    <Animated.View style={[styles.root, { opacity: out }]} accessibilityViewIsModal {...({ dataSet: { dedroMono: '1' } } as object)}>
      <Svg width={W} height={H} style={StyleSheet.absoluteFill} pointerEvents="none">
        {grid.map((g, i) => <Line key={i} {...g} stroke={NEON} strokeOpacity={0.07} strokeWidth={1} />)}
      </Svg>
      <Animated.View pointerEvents="none" style={[styles.scanGlow, { transform: [{ translateY: scan.interpolate({ inputRange: [0, 1], outputRange: [-80, H] }) }] }]} />
      <Animated.View pointerEvents="none" style={[styles.scanLine, { transform: [{ translateY: scan.interpolate({ inputRange: [0, 1], outputRange: [-80, H] }) }] }]} />

      <View style={styles.top}>
        <Pressable onPress={toggleSound} hitSlop={10} accessibilityRole="switch" accessibilityState={{ checked: sound }} accessibilityLabel="Intro sound">
          <Text style={styles.topText}>{sound ? '♪ SOUND ON' : '♪ SOUND OFF'}</Text>
        </Pressable>
        <Pressable onPress={() => close(false)} hitSlop={10} accessibilityRole="button" accessibilityLabel="Skip intro">
          <Text style={styles.topText}>SKIP ›</Text>
        </Pressable>
      </View>

      <View style={{ width: BOX, height: BOX, alignItems: 'center', justifyContent: 'center' }}>
        <Animated.View pointerEvents="none" style={[styles.ring, ring(ringA)]} />
        <Animated.View pointerEvents="none" style={[styles.ring, ring(ringB)]} />
        {bracket({ top: 0, left: 0 }, { borderTopWidth: 2, borderLeftWidth: 2 })}
        {bracket({ top: 0, right: 0 }, { borderTopWidth: 2, borderRightWidth: 2 })}
        {bracket({ bottom: 0, left: 0 }, { borderBottomWidth: 2, borderLeftWidth: 2 })}
        {bracket({ bottom: 0, right: 0 }, { borderBottomWidth: 2, borderRightWidth: 2 })}
        <Animated.View style={{ opacity: mark, transform: [{ scale: mark.interpolate({ inputRange: [0, 1], outputRange: [0.8, 1] }) }] }}>
          <LogoMark size={84} />
        </Animated.View>
      </View>

      <View style={{ flexDirection: 'row', marginTop: 30 }} accessibilityLabel="DEDRO">
        {WORD.map((ch, i) => (
          <Animated.Text key={i} style={[styles.word, { opacity: letters[i], transform: [{ translateY: letters[i].interpolate({ inputRange: [0, 1], outputRange: [10, 0] }) }] }]}>{ch}</Animated.Text>
        ))}
      </View>
      <Text style={styles.tag} accessibilityLabel="The integrated world of business">{TAGLINE.slice(0, typed)}<Text style={{ opacity: cursor && typed < TAGLINE.length + 4 ? 1 : 0, color: NEON }}>▍</Text></Text>

      <View style={{ marginTop: 22, gap: 5, alignSelf: 'center', minWidth: 210 }}>
        {STATUS.map((s, i) => (
          <Animated.Text key={s} style={[styles.status, { opacity: status[i] }]}><Text style={{ color: GREEN }}>● </Text>{s}</Animated.Text>
        ))}
      </View>

      <Animated.View style={{ opacity: cta, marginTop: 34, minHeight: 48 }}>
        <Pressable onPress={() => canEnter && close(true)} disabled={!canEnter} accessibilityRole="button" accessibilityLabel="Tap to enter"
          style={({ pressed }) => [styles.enter, pressed && { backgroundColor: 'rgba(79,216,255,0.16)' }]}>
          <Text style={{ color: NEON, fontWeight: '700', fontSize: 14, letterSpacing: 3 }}>TAP TO ENTER</Text>
        </Pressable>
      </Animated.View>

      <Svg width={W} height={120} style={{ position: 'absolute', bottom: 0, left: 0 }} pointerEvents="none">
        <AnimatedPath d={chart.d} stroke={GREEN} strokeWidth={2} strokeOpacity={0.35} fill="none" strokeLinejoin="round"
          strokeDasharray={`${chart.len}`} strokeDashoffset={draw.interpolate({ inputRange: [0, 1], outputRange: [chart.len, 0] })} />
      </Svg>
      <Text style={styles.foot}>DEMO PRODUCT · SIMULATED MONEY</Text>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  root: { ...StyleSheet.absoluteFillObject, backgroundColor: '#030816', alignItems: 'center', justifyContent: 'center', zIndex: 999, elevation: 999, overflow: 'hidden' },
  top: { position: 'absolute', top: 48, left: 22, right: 22, flexDirection: 'row', justifyContent: 'space-between' },
  topText: { color: c.faint, fontSize: 12, fontWeight: '700', letterSpacing: 2 },
  ring: { position: 'absolute', width: 120, height: 120, borderRadius: 60, borderWidth: 1, borderColor: NEON },
  scanLine: { position: 'absolute', top: 0, left: 0, right: 0, height: 1, backgroundColor: NEON, opacity: 0.35 },
  scanGlow: { position: 'absolute', top: 0, left: 0, right: 0, height: 80, backgroundColor: NEON, opacity: 0.04 },
  word: { color: '#FFFFFF', fontSize: 34, fontWeight: '800', letterSpacing: 14, marginRight: -4, textShadowColor: NEON, textShadowRadius: 16, textShadowOffset: { width: 0, height: 0 } },
  tag: { color: NEON, fontSize: 11.5, letterSpacing: 3, marginTop: 14, minHeight: 16, textAlign: 'center', paddingHorizontal: 16 },
  status: { color: c.muted, fontSize: 11, letterSpacing: 2 },
  enter: { minWidth: 210, minHeight: 48, borderRadius: 4, borderWidth: 1, borderColor: NEON, backgroundColor: 'rgba(79,216,255,0.06)', alignItems: 'center', justifyContent: 'center', paddingHorizontal: 28 },
  foot: { position: 'absolute', bottom: 18, color: c.faint, fontSize: 10, letterSpacing: 1.5, textAlign: 'center', paddingHorizontal: 12 },
});
