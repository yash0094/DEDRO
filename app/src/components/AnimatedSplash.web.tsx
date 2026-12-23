import { useEffect, useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useAuth } from '../lib/auth';
import { OPENING_EXIT_MS, OPENING_MS, PALETTES } from '../lib/cinema';
import { logoImage } from '../lib/cinemaMark';
import { buildStage, MARK } from '../lib/cinemaStage';
import { motion } from '../lib/prefs';
import { effectsStill } from '../lib/universeBoot';
import { isVoiceOn, playIntroSound } from '../lib/voice';

/*
 * Opening screen on the website (cinematic version, 23 December 2026). The phone app keeps AnimatedSplash.tsx.
 * Same mark, word and tagline in the same places; behind them stars, northern lights and constellations (see cinema.ts).
 * Three seconds in all. A tap anywhere enters at once, and plays the intro sound if it is on in Appearance.
 * Shown once per browser visit. If the app is still loading, the last picture stays until it is ready.
 * With "reduce motion" the finished picture is shown without movement.
 */
const WORD = 'DEDRO'.split('');
const SEEN = 'dedro.introSeen';
const NEON = '#20D1FF';
const MONO = 'ui-monospace, Menlo, Consolas, monospace';
let shownThisLaunch = false;

// The page sets one font for every element, so the monospace font is forced for the intro only.
if (typeof document !== 'undefined' && !document.getElementById('dedro-splash-css')) {
  const el = document.createElement('style');
  el.id = 'dedro-splash-css';
  el.textContent = `[data-dedro-mono], [data-dedro-mono] * { font-family: ${MONO} !important; }`;
  document.head.appendChild(el);
}

function seen() { try { return window.sessionStorage.getItem(SEEN) === '1'; } catch { return false; } }
function markSeen() { shownThisLaunch = true; try { window.sessionStorage.setItem(SEEN, '1'); } catch { /* ignore */ } }
/** Asked directly as well as through `motion`, because the saved choice may not have been read yet when the page opens. */
function wantsStill() {
  try { if (window.localStorage.getItem('dedro.reduceMotion') === 'on') return true; if (window.localStorage.getItem('dedro.reduceMotion') === 'off') return motion.reduced || effectsStill(); } catch { /* private window */ }
  return motion.reduced || effectsStill() || !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
}
export function AnimatedSplash() {
  const { loading } = useAuth();
  const [visible, setVisible] = useState(!shownThisLaunch && !seen());
  const loadingRef = useRef(loading);
  loadingRef.current = loading;
  const root = useRef<View>(null), box = useRef<View>(null), tag = useRef<Text>(null);
  const letters = useRef<(Text | null)[]>([]);
  const leave = useRef<(ms: number) => void>(() => {});
  const closing = useRef(false);

  useEffect(() => {
    if (!visible) return;
    const host = root.current as unknown as HTMLElement;
    const still = wantsStill(), started = performance.now();
    const W = window.innerWidth, H = window.innerHeight;
    const at = (box.current as unknown as HTMLElement | null)?.getBoundingClientRect();
    const stage = buildStage({ kind: 'opening', P: PALETTES.opening, W, H, cx: at ? at.left + at.width / 2 : W / 2, cy: at ? at.top + at.height / 2 : H / 2 - 35 }, logoImage().src, still);
    stage.style.zIndex = '-1';   // behind the name and tagline, in front of the plain background
    host.prepend(stage);

    // the name and tagline arrive in their usual places
    const arrive = (node: unknown, to: number, delay: number, rise: number) => {
      const el = node as HTMLElement | null; if (!el) return;
      if (still || typeof el.animate !== 'function') { el.style.opacity = String(to); return; }
      el.animate([{ opacity: 0, transform: `translateY(${rise}px)` }, { opacity: to, transform: 'translateY(0px)' }], { delay, duration: 400, easing: 'ease-out', fill: 'both' });
    };
    letters.current.forEach((n, i) => arrive(n, 1, 1550 + i * 70, 8));
    arrive(tag.current, 0.9, 1950, 0);

    let timer: ReturnType<typeof setTimeout> | undefined, gone: ReturnType<typeof setTimeout> | undefined;
    const done = () => { markSeen(); setVisible(false); };
    leave.current = (ms: number) => {
      if (timer) clearTimeout(timer);
      if (typeof host.animate === 'function') host.animate([{ opacity: 1 }, { opacity: 0 }], { duration: ms, fill: 'forwards' });
      else host.style.opacity = '0';
      gone = setTimeout(done, ms);
    };
    // Leave by itself once the story has played and the app is ready.
    const wait = () => {
      if (performance.now() - started >= (still ? 900 : OPENING_EXIT_MS) && !loadingRef.current) {
        if (!closing.current) { closing.current = true; leave.current(still ? 200 : OPENING_MS - OPENING_EXIT_MS); }
        return;
      }
      timer = setTimeout(wait, 50);
    };
    wait();

    return () => { if (timer) clearTimeout(timer); if (gone) clearTimeout(gone); stage.remove(); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function enter() {
    if (closing.current) return;
    closing.current = true;
    isVoiceOn().then((on) => { if (on) playIntroSound(); });
    markSeen();
    leave.current(240);
  }

  if (!visible) return null;
  return (
    <View ref={root} style={styles.root} accessibilityViewIsModal {...({ dataSet: { dedroMono: '1', dedroCinema: 'opening' } } as object)}>
      <Pressable style={StyleSheet.absoluteFill} onPress={enter} accessibilityRole="button" accessibilityLabel="Enter DEDRO" />
      <View ref={box} pointerEvents="none" style={styles.box} accessibilityLabel="DEDRO logo" />
      <View pointerEvents="none" style={styles.row} accessibilityLabel="DEDRO">
        {WORD.map((ch, i) => <Text key={i} ref={(n) => { letters.current[i] = n; }} style={[styles.word, styles.hidden]}>{ch}</Text>)}
      </View>
      <Text ref={tag} pointerEvents="none" style={[styles.tag, styles.hidden]} accessibilityLabel="The integrated world of business">THE INTEGRATED WORLD OF BUSINESS</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { ...StyleSheet.absoluteFillObject, backgroundColor: '#04060F', alignItems: 'center', justifyContent: 'center', zIndex: 999, elevation: 999, overflow: 'hidden' },
  box: { width: 230, height: 230 },
  row: { flexDirection: 'row', marginTop: 18 },
  hidden: { opacity: 0 },
  word: { color: '#FFFFFF', fontSize: 22, fontWeight: '700', letterSpacing: 11, marginRight: -3, textShadowColor: NEON, textShadowRadius: 12, textShadowOffset: { width: 0, height: 0 } },
  tag: { color: NEON, fontSize: 9.5, letterSpacing: 2.6, marginTop: 12, minHeight: 14, textAlign: 'center', paddingHorizontal: 16 },
});
