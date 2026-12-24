/**
 * Phone app: the cinematic change of mode, the same picture as on the website (see src/lib/cinemaStage.ts).
 * The mode has already changed underneath when this starts; it only covers the screen for 3 seconds and shows the
 * DEDRO mark and name arriving in that mode's light. A tap skips it. With "reduce motion" it is a still picture.
 * Everything is drawn once (react-native-svg) and then only moved and faded by the phone's graphics side,
 * so it stays smooth on ordinary phones.
 */
import { useEffect, useMemo, useRef, useState } from 'react';
import { AccessibilityInfo, Animated, Easing, Image, Pressable, StyleSheet, useWindowDimensions, View } from 'react-native';
import Svg, { Circle, Defs, Ellipse, G, Line, LinearGradient, Path, Polygon, RadialGradient, Rect, Stop } from 'react-native-svg';
import { PALETTES, SWITCH_EXIT_MS, SWITCH_MS, type Palette } from '../lib/cinema';
import { onModeChange, type Mode } from '../lib/mode';
import { motion } from '../lib/prefs';

const MARK = 76;
const WORD = 'DEDRO'.split('');
const MONO = 'monospace';
const loadedAt = Date.now();
const QUIET_START_MS = 4000;   // the saved mode is read back while the app opens: that is not a change to show

const rnd = (i: number, k: number) => { const x = Math.sin(i * 12.9898 + k * 78.233) * 43758.5453; return x - Math.floor(x); };

export function Sky({ W, H, P, cy }: { W: number; H: number; P: Palette; cy: number }) {
  const stars = useMemo(() => Array.from({ length: 70 }, (_, i) => ({ x: rnd(i, 1) * W, y: rnd(i, 2) * H, r: i < 56 ? 0.5 + rnd(i, 3) * 0.6 : 1.1 + rnd(i, 4) * 0.7, a: 0.25 + rnd(i, 5) * 0.5 })), [W, H]);
  return (
    <Svg width={W} height={H} style={StyleSheet.absoluteFill}>
      <Defs>
        <RadialGradient id="deep" cx={W / 2} cy={cy} r={Math.max(W, H) * 0.8} gradientUnits="userSpaceOnUse">
          <Stop offset="0" stopColor={P.a} stopOpacity="0.22" /><Stop offset="1" stopColor={P.a} stopOpacity="0" />
        </RadialGradient>
        <RadialGradient id="vig" cx={W / 2} cy={H * 0.45} r={Math.max(W, H) * 0.75} gradientUnits="userSpaceOnUse">
          <Stop offset="0.45" stopColor="#000" stopOpacity="0" /><Stop offset="1" stopColor="#000" stopOpacity="0.5" />
        </RadialGradient>
      </Defs>
      <Rect x={0} y={0} width={W} height={H} fill="url(#deep)" />
      <Rect x={0} y={0} width={W} height={H} fill="url(#vig)" />
      {stars.map((s, i) => <Circle key={i} cx={s.x} cy={s.y} r={s.r} fill={P.star} opacity={s.a} />)}
    </Svg>
  );
}

/** Three soft bands of northern light with a bright lower edge. */
export function Aurora({ W, H, P, flip }: { W: number; H: number; P: Palette; flip?: boolean }) {
  const bands = [[P.a, 0.3, -0.13, 0.19, 1], [P.b, 0.37, -0.17, 0.24, 4.3], [P.c, 0.19, 0.08, 0.12, 8.7]] as const;
  return (
    <Svg width={W * 1.2} height={H} style={{ position: 'absolute', left: -W * 0.1, top: 0 }}>
      <Defs>
        {bands.map(([colour], i) => (
          <LinearGradient key={i} id={`b${i}`} x1="0" y1="0" x2="0" y2="1">
            <Stop offset="0" stopColor={colour} stopOpacity="0" /><Stop offset="0.7" stopColor={colour} stopOpacity="0.09" />
            <Stop offset="0.93" stopColor={colour} stopOpacity="0.3" /><Stop offset="1" stopColor={colour} stopOpacity="0" />
          </LinearGradient>
        ))}
      </Defs>
      {bands.map(([, base, slope, height, seed], i) => {
        const w = W * 1.2, n = 12, edge = (x: number) => H * (base + slope * (x / w - 0.5) + P.wave * 0.045 * Math.sin((x / w) * 6 + seed + (flip ? 2 : 0)));
        const top = (x: number) => edge(x) - H * height * 1.6;
        let d = `M0 ${top(0)}`;
        for (let k = 1; k <= n; k++) d += ` L${(k / n) * w} ${top((k / n) * w)}`;
        for (let k = n; k >= 0; k--) d += ` L${(k / n) * w} ${edge((k / n) * w) + 6}`;
        return <Path key={i} d={`${d} Z`} fill={`url(#b${i})`} />;
      })}
    </Svg>
  );
}

/** What makes each mode its own: Member constellations, Investor measured arcs, Founder orbits. */
export function Motif({ W, H, P, cx, cy }: { W: number; H: number; P: Palette; cx: number; cy: number }) {
  const k = Math.min(W / 390, H / 700, 1.8);
  if (P.motif === 'investor') {
    return (
      <Svg width={W} height={H} style={StyleSheet.absoluteFill}>
        {Array.from({ length: 7 }, (_, i) => <Line key={i} x1={W * 0.1} x2={W * 0.9} y1={H * (0.11 + i * 0.128)} y2={H * (0.11 + i * 0.128)} stroke={P.c} strokeOpacity={0.16} strokeWidth={0.6} />)}
        {[100, 138, 176].map((r, i) => <Circle key={r} cx={cx} cy={cy} r={r * k} fill="none" stroke={i ? P.b : P.c} strokeOpacity={0.4 - i * 0.1} strokeWidth={0.8} />)}
        {Array.from({ length: 60 }, (_, i) => { const q = -Math.PI / 2 + (i / 60) * Math.PI * 2, r0 = 184 * k, r1 = r0 + (i % 5 ? 4 : 9) * k;
          return <Line key={`t${i}`} x1={cx + Math.cos(q) * r0} y1={cy + Math.sin(q) * r0} x2={cx + Math.cos(q) * r1} y2={cy + Math.sin(q) * r1} stroke={P.c} strokeOpacity={i % 5 ? 0.16 : 0.36} strokeWidth={0.7} />; })}
      </Svg>
    );
  }
  if (P.motif === 'founder') {
    return (
      <Svg width={W} height={H} style={StyleSheet.absoluteFill}>
        {([[122, 45, -26], [170, 63, 20], [218, 82, -9]] as const).map(([rx, ry, deg], i) => (
          <G key={i} rotation={deg} origin={`${cx}, ${cy}`}>
            <Ellipse cx={cx} cy={cy} rx={rx * k} ry={ry * k} fill="none" stroke={i === 1 ? P.c : P.b} strokeOpacity={0.36 - i * 0.07} strokeWidth={0.8} />
            <Circle cx={cx + rx * k * Math.cos(1 + i * 2.1)} cy={cy + ry * k * Math.sin(1 + i * 2.1)} r={2.6} fill={P.c} opacity={0.9} />
          </G>
        ))}
        {Array.from({ length: 14 }, (_, i) => <Circle key={`p${i}`} cx={(i * 0.247 * W) % W} cy={H * (0.95 - ((i / 14) % 1) * 0.6)} r={1.8} fill={i % 3 ? P.b : P.c} opacity={0.55} />)}
      </Svg>
    );
  }
  const shapes: [number, number][][] = [
    [[0.12, 0.19], [0.24, 0.15], [0.34, 0.18], [0.38, 0.25], [0.28, 0.27]],
    [[0.67, 0.12], [0.78, 0.16], [0.9, 0.14], [0.87, 0.22]],
    [[0.6, 0.76], [0.72, 0.71], [0.82, 0.75], [0.91, 0.82], [0.75, 0.85]],
  ];
  return (
    <Svg width={W} height={H} style={StyleSheet.absoluteFill}>
      {shapes.map((sh, n) => (
        <G key={n}>
          {sh.slice(1).map(([x, y], i) => <Line key={i} x1={sh[i][0] * W} y1={sh[i][1] * H} x2={x * W} y2={y * H} stroke={P.b} strokeOpacity={0.34} strokeWidth={0.7} />)}
          {sh.map(([x, y], i) => <Circle key={`d${i}`} cx={x * W} cy={y * H} r={1.5} fill={P.star} opacity={0.85} />)}
        </G>
      ))}
    </Svg>
  );
}

export const hexPoints = (r: number) => Array.from({ length: 6 }, (_, i) => { const q = (i * Math.PI) / 3; return `${100 + Math.cos(q) * r},${100 + Math.sin(q) * r}`; }).join(' ');

function Stage({ P, still, onDone }: { P: Palette; still: boolean; onDone: () => void }) {
  const { width: W, height: H } = useWindowDimensions();
  const cx = W / 2, cy = H * 0.46;
  const v = (from: number) => useRef(new Animated.Value(still ? 1 : from)).current;   // eslint-disable-line react-hooks/rules-of-hooks
  const veil = useRef(new Animated.Value(0.9)).current;
  const sky = v(0), light = v(0), drift = v(0), shapes = v(0), halo = v(0), mark = v(0), streak = v(0), flash = useRef(new Animated.Value(0)).current;
  const rings = [v(0), v(0), v(0)].map((x) => x);
  const letters = WORD.map(() => v(0));
  const done = useRef(false);
  const finish = () => { if (!done.current) { done.current = true; onDone(); } };

  useEffect(() => {
    const t = (value: Animated.Value, to: number, delay: number, duration: number, easing = Easing.bezier(0.4, 0, 0.2, 1)) =>
      Animated.timing(value, { toValue: to, delay, duration, easing, useNativeDriver: true });
    if (still) {
      const id = setTimeout(() => Animated.timing(veil, { toValue: 0, duration: 150, useNativeDriver: true }).start(finish), 450);
      return () => clearTimeout(id);
    }
    rings.forEach((r) => r.setValue(0));
    Animated.parallel([
      Animated.sequence([t(veil, 1, 0, 150), Animated.delay(SWITCH_EXIT_MS - 150), t(veil, 0, 0, SWITCH_MS - SWITCH_EXIT_MS)]),
      t(sky, 1, 0, 1400), t(light, 1, 0, 700), t(drift, 1, 0, SWITCH_MS, Easing.linear), t(shapes, 1, 150, 900), t(halo, 1, 100, 900),
      Animated.sequence([t(flash, 0.9, 0, 270), t(flash, 0, 0, 630)]),
      Animated.sequence([t(streak, 1, 300, 600), t(streak, 0, 0, 900)]),
      t(mark, 1, 200, 700),
      ...rings.map((r, i) => t(r, 1, 350 + i * 420, 1500, Easing.out(Easing.quad))),
      ...letters.map((l, i) => t(l, 1, 850 + i * 100, 400, Easing.out(Easing.quad))),
    ]).start(finish);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const skip = () => Animated.timing(veil, { toValue: 0, duration: 180, useNativeDriver: true }).start(finish);
  const turn = P.motif === 'founder' ? ['-12deg', '7deg'] : P.motif === 'investor' ? ['-7deg', '0deg'] : ['0deg', '0deg'];
  const grow = P.motif === 'user' ? [0.94, 1] : P.motif === 'investor' ? [0.86, 1] : [0.8, 1];

  return (
    <Animated.View style={[StyleSheet.absoluteFill, { opacity: veil, zIndex: 1000, elevation: 1000 }]}>
      <Pressable style={[StyleSheet.absoluteFill, { backgroundColor: P.bg }]} onPress={skip} accessibilityRole="button" accessibilityLabel="Skip" />
      <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, { opacity: sky, transform: [{ scale: sky.interpolate({ inputRange: [0, 1], outputRange: [1.08, 1] }) }] }]}><Sky W={W} H={H} P={P} cy={cy} /></Animated.View>
      <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, { opacity: Animated.multiply(light, P.motif === 'investor' ? 0.65 : 1), transform: [{ translateX: drift.interpolate({ inputRange: [0, 1], outputRange: [-W * 0.05, W * 0.03] }) }] }]}><Aurora W={W} H={H} P={P} /></Animated.View>
      <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, { opacity: Animated.multiply(light, 0.6), transform: [{ translateX: drift.interpolate({ inputRange: [0, 1], outputRange: [W * 0.05, -W * 0.05] }) }] }]}><Aurora W={W} H={H} P={P} flip /></Animated.View>
      <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, { opacity: shapes, transform: [{ rotate: drift.interpolate({ inputRange: [0, 1], outputRange: turn }) }, { scale: shapes.interpolate({ inputRange: [0, 1], outputRange: grow }) }] }]}>
        <Motif W={W} H={H} P={P} cx={cx} cy={cy} />
      </Animated.View>
      <View pointerEvents="none" style={{ position: 'absolute', left: cx - 150, top: cy - 140, width: 300, height: 320 }}>
        <Svg width={300} height={320}><Defs><RadialGradient id="calm" cx="50%" cy="50%" r="50%"><Stop offset="0" stopColor={P.bg} stopOpacity="0.85" /><Stop offset="1" stopColor={P.bg} stopOpacity="0" /></RadialGradient></Defs><Rect width={300} height={320} fill="url(#calm)" /></Svg>
      </View>
      <Animated.View pointerEvents="none" style={{ position: 'absolute', left: cx - MARK * 1.4, top: cy - MARK * 1.4, width: MARK * 2.8, height: MARK * 2.8, opacity: halo }}>
        <Svg width={MARK * 2.8} height={MARK * 2.8}><Defs><RadialGradient id="h" cx="50%" cy="50%" r="50%"><Stop offset="0" stopColor={P.b} stopOpacity="0.32" /><Stop offset="1" stopColor={P.b} stopOpacity="0" /></RadialGradient></Defs><Rect width="100%" height="100%" fill="url(#h)" /></Svg>
      </Animated.View>
      {rings.map((r, i) => (
        <Animated.View key={i} pointerEvents="none" style={{ position: 'absolute', left: cx - 100, top: cy - 100, width: 200, height: 200,
          opacity: r.interpolate({ inputRange: [0, 0.02, 1], outputRange: [0, 0.5, 0] }), transform: [{ scale: r.interpolate({ inputRange: [0, 1], outputRange: [0.44, 1.7] }) }, { rotate: r.interpolate({ inputRange: [0, 1], outputRange: ['0deg', '24deg'] }) }] }}>
          <Svg width={200} height={200}><Polygon points={hexPoints(96)} fill="none" stroke={P.b} strokeWidth={1.2} strokeOpacity={0.9} /></Svg>
        </Animated.View>
      ))}
      <Animated.View pointerEvents="none" style={{ position: 'absolute', left: 0, width: W, top: cy - 0.6, height: 1.2, opacity: streak, transform: [{ scaleX: streak.interpolate({ inputRange: [0, 1], outputRange: [0.2, 1] }) }] }}>
        <Svg width={W} height={2}><Defs><LinearGradient id="s" x1="0" y1="0" x2="1" y2="0"><Stop offset="0" stopColor={P.b} stopOpacity="0" /><Stop offset="0.5" stopColor="#BEECFF" stopOpacity="0.7" /><Stop offset="1" stopColor={P.a} stopOpacity="0" /></LinearGradient></Defs><Rect width={W} height={2} fill="url(#s)" /></Svg>
      </Animated.View>
      <Animated.View pointerEvents="none" style={{ position: 'absolute', left: cx - MARK * 0.4, top: cy - MARK * 0.4, width: MARK * 0.8, height: MARK * 0.8, opacity: flash }}>
        <Svg width={MARK * 0.8} height={MARK * 0.8}><Defs><RadialGradient id="f" cx="50%" cy="50%" r="50%"><Stop offset="0" stopColor="#E6F6FF" stopOpacity="0.95" /><Stop offset="1" stopColor="#E6F6FF" stopOpacity="0" /></RadialGradient></Defs><Rect width="100%" height="100%" fill="url(#f)" /></Svg>
      </Animated.View>
      <Animated.View pointerEvents="none" style={{ position: 'absolute', left: cx - MARK / 2, top: cy - MARK / 2, width: MARK, height: MARK, opacity: mark, transform: [{ scale: mark.interpolate({ inputRange: [0, 1], outputRange: [0.86, 1] }) }] }}>
        <Image source={require('../../assets/logo-d.png')} style={{ width: MARK, height: MARK }} resizeMode="contain" />
      </Animated.View>
      <View pointerEvents="none" style={{ position: 'absolute', left: 0, width: W, top: cy + 52, flexDirection: 'row', justifyContent: 'center', paddingLeft: 11 }}>
        {WORD.map((ch, i) => (
          <Animated.Text key={i} style={{ color: '#FFFFFF', fontFamily: MONO, fontSize: 22, fontWeight: '700', letterSpacing: 11, textShadowColor: P.b, textShadowRadius: 12, textShadowOffset: { width: 0, height: 0 },
            opacity: letters[i], transform: [{ translateY: letters[i].interpolate({ inputRange: [0, 1], outputRange: [9, 0] }) }] }}>{ch}</Animated.Text>
        ))}
      </View>
    </Animated.View>
  );
}

export function ModeCinema() {
  const [show, setShow] = useState<{ mode: Mode; n: number; still: boolean } | null>(null);
  useEffect(() => {
    let last: Mode | null = null, n = 0;
    return onModeChange((m) => {
      const changed = last !== null && m !== last;
      last = m;
      if (!changed || Date.now() - loadedAt < QUIET_START_MS) return;
      AccessibilityInfo.isReduceMotionEnabled().catch(() => false).then((sys) => setShow({ mode: m, n: ++n, still: motion.reduced || !!sys }));
    });
  }, []);
  if (!show) return null;
  return <Stage key={show.n} P={PALETTES[show.mode]} still={show.still} onDone={() => setShow((s) => (s && s.n === show.n ? null : s))} />;
}
