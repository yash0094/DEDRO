import { useEffect, useRef, useState } from 'react';
import { Animated, Easing, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { useAuth } from '../lib/auth';
import { motion } from '../lib/prefs';
import { isVoiceOn, playIntroSound, setVoiceOn } from '../lib/voice';
import { c, r } from '../theme';
import { LogoMark } from './Logo';

/*
 * Opening screen. The DEDRO mark scales in, the word is spelled out letter by letter, a thin line
 * runs underneath, then "Tap to enter" appears. Sound plays only after the tap (browsers require it)
 * and can be switched off here. Skip closes it at once.
 * Shown once per app launch on phones, and once per browser visit on the website.
 */
const WORD = 'DEDRO'.split('');
const SEEN = 'dedro.introSeen';
let shownThisLaunch = false;

function seenOnWeb() {
  try { return Platform.OS === 'web' && typeof sessionStorage !== 'undefined' && sessionStorage.getItem(SEEN) === '1'; } catch { return false; }
}
function markSeen() {
  shownThisLaunch = true;
  try { if (Platform.OS === 'web' && typeof sessionStorage !== 'undefined') sessionStorage.setItem(SEEN, '1'); } catch { /* ignore */ }
}

export function AnimatedSplash() {
  const { loading } = useAuth();
  const [visible, setVisible] = useState(!shownThisLaunch && !seenOnWeb());
  const [ready, setReady] = useState(false);
  const [sound, setSound] = useState(true);
  const nd = Platform.OS !== 'web';
  const mark = useRef(new Animated.Value(0)).current;
  const letters = useRef(WORD.map(() => new Animated.Value(0))).current;
  const line = useRef(new Animated.Value(0)).current;
  const cta = useRef(new Animated.Value(0)).current;
  const out = useRef(new Animated.Value(1)).current;

  useEffect(() => { isVoiceOn().then(setSound); }, []);

  useEffect(() => {
    if (!visible) return;
    if (motion.reduced) { [mark, line, ...letters].forEach((v) => v.setValue(1)); setReady(true); return; }
    Animated.sequence([
      Animated.timing(mark, { toValue: 1, duration: 700, easing: Easing.out(Easing.cubic), useNativeDriver: nd }),
      Animated.stagger(90, letters.map((v) => Animated.timing(v, { toValue: 1, duration: 320, easing: Easing.out(Easing.quad), useNativeDriver: nd }))),
      Animated.timing(line, { toValue: 1, duration: 520, easing: Easing.inOut(Easing.cubic), useNativeDriver: false }),
    ]).start(() => setReady(true));
    const safety = setTimeout(() => setReady(true), 4000);
    return () => clearTimeout(safety);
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
  return (
    <Animated.View style={[styles.root, { opacity: out }]} accessibilityViewIsModal>
      <View style={styles.top}>
        <Pressable onPress={toggleSound} hitSlop={10} accessibilityRole="switch" accessibilityState={{ checked: sound }} accessibilityLabel="Intro sound">
          <Text style={styles.topText}>{sound ? '♪  Sound on' : '♪  Sound off'}</Text>
        </Pressable>
        <Pressable onPress={() => close(false)} hitSlop={10} accessibilityRole="button" accessibilityLabel="Skip intro">
          <Text style={styles.topText}>Skip</Text>
        </Pressable>
      </View>

      <Animated.View style={{ opacity: mark, transform: [{ scale: mark.interpolate({ inputRange: [0, 1], outputRange: [0.86, 1] }) }] }}>
        <View style={styles.markWrap}><LogoMark size={84} /></View>
      </Animated.View>

      <View style={{ flexDirection: 'row', marginTop: 28 }} accessibilityLabel="DEDRO">
        {WORD.map((ch, i) => (
          <Animated.Text key={i} style={[styles.word, { opacity: letters[i], transform: [{ translateY: letters[i].interpolate({ inputRange: [0, 1], outputRange: [8, 0] }) }] }]}>{ch}</Animated.Text>
        ))}
      </View>
      <View style={{ height: 2, width: 140, marginTop: 14, backgroundColor: c.lineSubtle, borderRadius: 1, overflow: 'hidden' }}>
        <Animated.View style={{ height: 2, backgroundColor: c.amethyst, width: line.interpolate({ inputRange: [0, 1], outputRange: [0, 140] }) }} />
      </View>
      <Animated.Text style={[styles.tag, { opacity: line }]}>Discover companies. Work, invest and grow.</Animated.Text>

      <Animated.View style={{ opacity: cta, marginTop: 44, minHeight: 48 }}>
        <Pressable onPress={() => canEnter && close(true)} disabled={!canEnter} accessibilityRole="button" accessibilityLabel="Tap to enter"
          style={({ pressed }) => [styles.enter, pressed && { backgroundColor: c.elevated }]}>
          <Text style={{ color: c.ink, fontWeight: '700', fontSize: 15 }}>Tap to enter</Text>
        </Pressable>
      </Animated.View>

      <Text style={styles.foot}>Demo product · fictional companies and simulated money</Text>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  root: { ...StyleSheet.absoluteFillObject, backgroundColor: c.obsidian, alignItems: 'center', justifyContent: 'center', zIndex: 999, elevation: 999 },
  top: { position: 'absolute', top: 48, left: 22, right: 22, flexDirection: 'row', justifyContent: 'space-between' },
  topText: { color: c.faint, fontSize: 13.5, fontWeight: '600' },
  markWrap: { padding: 18, borderRadius: r.lg + 8, borderWidth: 1, borderColor: c.lineSubtle, backgroundColor: c.midnight },
  word: { color: c.ink, fontSize: 28, fontWeight: '800', letterSpacing: 12, marginRight: -2 },
  tag: { color: c.faint, fontSize: 13.5, marginTop: 14 },
  enter: { minWidth: 200, minHeight: 48, borderRadius: r.md, borderWidth: 1, borderColor: c.line, backgroundColor: c.surface2, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 28 },
  foot: { position: 'absolute', bottom: 36, color: c.faint, fontSize: 11.5 },
});
