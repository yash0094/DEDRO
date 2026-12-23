import { useEffect, useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useAuth } from '../lib/auth';
import { drawOpening, OPENING_EXIT_MS, OPENING_MS, seg } from '../lib/cinema';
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
const MARK = 76;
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
function logoImage() {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const asset = require('../../assets/logo-d.png') as string | { uri?: string; default?: string };
  const img = new window.Image();
  img.src = typeof asset === 'string' ? asset : asset.uri ?? asset.default ?? '';
  return img;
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
    const canvas = document.createElement('canvas');
    canvas.setAttribute('aria-hidden', 'true');
    canvas.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;pointer-events:none';
    host.prepend(canvas);
    const g = canvas.getContext('2d'), logo = logoImage(), still = wantsStill();
    let frame = 0, start = 0, exitAt = 0, exitMs = OPENING_MS - OPENING_EXIT_MS, stillTimer: ReturnType<typeof setTimeout> | undefined;
    const done = () => { markSeen(); setVisible(false); };

    const paint = (now: number) => {
      if (!start) start = now;
      const elapsed = now - start;
      if (!exitAt && elapsed >= OPENING_EXIT_MS && !loadingRef.current && !still) exitAt = now;
      const out = exitAt ? 1 - seg(now - exitAt, 0, exitMs) : 1;
      const story = still ? OPENING_EXIT_MS : Math.min(elapsed, OPENING_EXIT_MS);
      const W = window.innerWidth, H = window.innerHeight, scale = Math.min(window.devicePixelRatio || 1, 1.5);
      if (canvas.width !== Math.round(W * scale) || canvas.height !== Math.round(H * scale)) { canvas.width = Math.round(W * scale); canvas.height = Math.round(H * scale); }
      const at = (box.current as unknown as HTMLElement | null)?.getBoundingClientRect();
      if (g) {
        g.setTransform(scale, 0, 0, scale, 0, 0);
        drawOpening(g, { t: story, time: still ? 2.5 : elapsed / 1000, out, W, H, cx: at ? at.left + at.width / 2 : W / 2, cy: at ? at.top + at.height / 2 : H / 2 - 35, mark: MARK, logo });
      }
      letters.current.forEach((n, i) => {
        const el = n as unknown as HTMLElement | null; if (!el) return;
        const v = seg(story, 1550 + i * 70, 1900 + i * 70);
        el.style.opacity = String(v * out); el.style.transform = `translateY(${((1 - v) * 8).toFixed(1)}px)`;
      });
      const t = tag.current as unknown as HTMLElement | null;
      if (t) t.style.opacity = String(0.9 * seg(story, 1950, 2350) * out);
      host.style.backgroundColor = out < 1 ? 'transparent' : '';   // lets the screen underneath come through while leaving
      if (exitAt && out <= 0) return done();
      frame = window.requestAnimationFrame(paint);
    };

    leave.current = (ms: number) => {
      if (still) { host.style.transition = `opacity ${ms}ms linear`; host.style.opacity = '0'; stillTimer = setTimeout(done, ms); return; }
      exitMs = ms; exitAt = performance.now();
    };

    if (still) {
      // No movement: the finished picture, redrawn only until the mark has loaded, then a short fade once the app is ready.
      let waited = 0;
      const hold = () => {
        paint(performance.now()); window.cancelAnimationFrame(frame); waited += 150;
        if (waited >= 900 && !loadingRef.current) { if (!closing.current) { closing.current = true; leave.current(200); } return; }
        stillTimer = setTimeout(hold, 150);
      };
      hold();
    } else frame = window.requestAnimationFrame(paint);

    return () => { window.cancelAnimationFrame(frame); if (stillTimer) clearTimeout(stillTimer); canvas.remove(); };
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
