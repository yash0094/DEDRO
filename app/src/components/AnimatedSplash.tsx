import { speakWelcome } from '../lib/voice';
import { useEffect, useRef, useState } from 'react';
import { Animated, Dimensions, Easing, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import Svg, { Defs, RadialGradient, Rect, Stop } from 'react-native-svg';
import { useAuth } from '../lib/auth';
import { c } from '../theme';
import { GeminiGlow } from './GeminiGlow';

// The opening screen of the phone app: the metallic D fades in on navy with a soft blue glow,
// "DEDRO" is then written in left to right by a travelling light, like Apple's "hello", and the Gemini-style colour bar slides while the app signs in.
// It covers the app for at least MIN_MS, and until the sign-in check has finished, then fades away.
// Shown once per app launch, and only in the phone app (the website has its own loading screen).
const MIN_MS = 3000;
const MAX_MS = 6000;   // safety: never hold the user here longer than this
const logo = require('../../assets/logo-d.png');
let shownThisLaunch = false;

export function AnimatedSplash() {
  const { loading } = useAuth();
  const [visible, setVisible] = useState(Platform.OS !== 'web' && !shownThisLaunch);
  const [minDone, setMinDone] = useState(false);
  const dOpacity = useRef(new Animated.Value(0)).current;
  const dScale = useRef(new Animated.Value(0.88)).current;
  const halo = useRef(new Animated.Value(0)).current;
  const bar = useRef(new Animated.Value(0)).current;
  const reveal = useRef(new Animated.Value(0)).current;
  const shine = useRef(new Animated.Value(0)).current;
  const [wordW, setWordW] = useState(0);
  const out = useRef(new Animated.Value(1)).current;

  const { width, height } = Dimensions.get('window');
  const logoSize = Math.min(width, height) * 0.5;   // same size as the system splash picture, so the hand-over is smooth
  const haloSize = logoSize * 2.3;

  useEffect(() => {
    if (!visible) return;
    const nd = Platform.OS !== 'web';
    Animated.parallel([
      Animated.timing(dOpacity, { toValue: 1, duration: 650, easing: Easing.out(Easing.cubic), useNativeDriver: nd }),
      Animated.timing(dScale, { toValue: 1, duration: 800, easing: Easing.out(Easing.cubic), useNativeDriver: nd }),
      Animated.timing(halo, { toValue: 1, duration: 1100, easing: Easing.out(Easing.quad), useNativeDriver: nd }),
      Animated.sequence([Animated.delay(700), Animated.timing(reveal, { toValue: 1, duration: 1200, easing: Easing.inOut(Easing.cubic), useNativeDriver: false })]),
      Animated.sequence([Animated.delay(1500), Animated.timing(shine, { toValue: 1, duration: 1100, easing: Easing.inOut(Easing.cubic), useNativeDriver: nd })]),
      Animated.sequence([Animated.delay(1900), Animated.timing(bar, { toValue: 1, duration: 600, useNativeDriver: nd })]),
    ]).start();
    const t1 = setTimeout(() => setMinDone(true), MIN_MS);
    const t2 = setTimeout(() => { shownThisLaunch = true; setVisible(false); }, MAX_MS);
    return () => { clearTimeout(t1); clearTimeout(t2); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (!visible || !minDone || loading) return;
    speakWelcome();
    Animated.timing(out, { toValue: 0, duration: 380, easing: Easing.in(Easing.quad), useNativeDriver: Platform.OS !== 'web' })
      .start(() => { shownThisLaunch = true; setVisible(false); });
  }, [visible, minDone, loading, out]);

  if (!visible) return null;
  return (
    <Animated.View style={[styles.root, { opacity: out }]} pointerEvents="auto">
      <Pressable onPress={() => setMinDone(true)} accessibilityLabel="Skip intro" hitSlop={12} style={{ position: 'absolute', top: 54, right: 22, zIndex: 5 }}>
        <Text style={{ color: c.muted, fontSize: 14, fontWeight: '600' }}>Skip</Text>
      </Pressable>
      <Animated.View style={{ position: 'absolute', width: haloSize, height: haloSize, opacity: halo }} pointerEvents="none">
        <Svg width="100%" height="100%" viewBox="0 0 100 100">
          <Defs>
            <RadialGradient id="halo" cx="50" cy="50" r="50" gradientUnits="userSpaceOnUse">
              <Stop offset="0" stopColor={c.amethyst} stopOpacity="0.38" />
              <Stop offset="0.55" stopColor={c.amethystDeep} stopOpacity="0.16" />
              <Stop offset="1" stopColor={c.obsidian} stopOpacity="0" />
            </RadialGradient>
          </Defs>
          <Rect x="0" y="0" width="100" height="100" fill="url(#halo)" />
        </Svg>
      </Animated.View>
      <Animated.Image
        source={logo}
        resizeMode="contain"
        style={{ width: logoSize, height: logoSize, opacity: dOpacity, transform: [{ scale: dScale }] }}
      />
      <View pointerEvents="none" style={{ position: 'absolute', width: logoSize, height: logoSize, overflow: 'hidden' }}>
        <Animated.View style={{ position: 'absolute', top: -logoSize * 0.2, width: logoSize * 0.18, height: logoSize * 1.4, backgroundColor: 'rgba(255,255,255,0.20)',
          transform: [{ translateX: shine.interpolate({ inputRange: [0, 1], outputRange: [-logoSize * 0.4, logoSize * 1.1] }) }, { rotate: '20deg' }] }} />
      </View>
      <View style={[styles.under, { top: height / 2 + logoSize / 2 + 18 }]} pointerEvents="none">
        <Text onLayout={(e) => setWordW(e.nativeEvent.layout.width)} style={[styles.word, { position: 'absolute', opacity: 0 }]}>DEDRO</Text>
        <View style={{ height: 40, width: wordW }}>
          <Animated.View style={{ position: 'absolute', left: 0, top: 0, height: 40, overflow: 'hidden', width: reveal.interpolate({ inputRange: [0, 1], outputRange: [0, wordW] }) }}>
            <Text numberOfLines={1} style={[styles.word, { width: wordW }]}>DEDRO</Text>
          </Animated.View>
          <Animated.View style={[styles.edge, { left: reveal.interpolate({ inputRange: [0, 1], outputRange: [0, wordW] }),
            opacity: reveal.interpolate({ inputRange: [0, 0.05, 0.9, 1], outputRange: [0, 1, 1, 0] }) }]} />
        </View>
        <Animated.View style={{ opacity: bar, marginTop: 16 }}>
          <GeminiGlow height={3} glow style={{ width: 120 }} />
        </Animated.View>
      </View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  root: { ...StyleSheet.absoluteFillObject, backgroundColor: c.obsidian, alignItems: 'center', justifyContent: 'center', zIndex: 999, elevation: 999 },
  under: { position: 'absolute', left: 0, right: 0, alignItems: 'center' },
  word: { color: c.white, fontSize: 30, lineHeight: 40, fontWeight: '300', letterSpacing: 12, paddingLeft: 12 },
  edge: { position: 'absolute', top: 5, width: 2, height: 30, borderRadius: 1, backgroundColor: c.amethystBright, shadowColor: c.amethystBright, shadowOpacity: 1, shadowRadius: 10, shadowOffset: { width: 0, height: 0 }, elevation: 6 },
});
