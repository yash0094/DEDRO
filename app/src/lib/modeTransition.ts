/**
 * The cinematic change between Member, Investor and Founder (website only).
 * It only listens: the mode has already changed when this starts, so nothing depends on it.
 * It lasts 3 seconds, a tap skips it, it is removed when the movement ends, and a second change simply takes it over.
 * The DEDRO mark and name arrive in the middle of it, every time.
 * With "reduce motion" (or effects set to Still) they are shown without movement, then fade.
 */
import { PALETTES, SWITCH_EXIT_MS, SWITCH_MS, warmUp, type Palette } from './cinema';
import { logoImage } from './cinemaMark';
import { buildStage, prepare, type Spot } from './cinemaStage';
import { onModeChange, type Mode } from './mode';
import { motion } from './prefs';
import { effectsStill, universeFor } from './universeBoot';

const web = typeof document !== 'undefined' && typeof window !== 'undefined';
let layer: HTMLDivElement | null = null;
let skipping = false;
let logo: HTMLImageElement | null = null;
/** The mark is fetched once and kept, so it is there on every change. */
const mark = () => (logo ??= logoImage());
let safety: ReturnType<typeof setTimeout> | undefined;

/** A theme chosen for the mode keeps its own colours during the change. */
function paletteFor(m: Mode): Palette {
  const x = universeFor(m);
  return x ? { ...PALETTES[m], bg: x.bg, a: x.accent, b: x.bright, c: x.second, star: x.ice } : PALETTES[m];
}

function spotFor(m: Mode): Spot {
  const W = window.innerWidth, H = window.innerHeight;
  return { kind: 'switch', P: paletteFor(m), W, H, cx: W / 2, cy: H * 0.46 };
}

function finish() {
  skipping = false;
  if (safety) clearTimeout(safety);
  layer?.remove(); layer = null;
}

/** A tap ends the movement at once. The tap stops here, so nothing hidden under the light is pressed by mistake. */
function skip() {
  if (skipping || !layer) return;
  skipping = true;
  if (safety) clearTimeout(safety);
  layer.animate([{ opacity: getComputedStyle(layer).opacity }, { opacity: 0 }], { duration: 180, fill: 'forwards' });
  safety = setTimeout(finish, 200);
}

function still() {
  return motion.reduced || effectsStill() || !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
}

function play(m: Mode) {
  if (document.hidden || !document.body || document.querySelector('[data-dedro-cinema="opening"]')) return finish();
  const again = !!layer;
  finish();
  const quiet = still();
  const stage = buildStage(spotFor(m), mark().src, quiet);
  stage.setAttribute('aria-hidden', 'true'); stage.dataset.dedroCinema = 'switch';
  stage.style.position = 'fixed'; stage.style.zIndex = '2147483000';
  stage.style.pointerEvents = 'auto'; stage.style.cursor = 'pointer'; stage.style.touchAction = 'none';
  stage.addEventListener('click', skip);
  document.body.appendChild(stage);
  layer = stage;

  if (quiet || typeof stage.animate !== 'function') {
    safety = setTimeout(() => { stage.style.transition = 'opacity 150ms linear'; stage.style.opacity = '0'; safety = setTimeout(finish, 170); }, 280);
    return;
  }
  stage.animate(
    [{ opacity: again ? 1 : 0.9 }, { opacity: 1, offset: 0.05 }, { opacity: 1, offset: SWITCH_EXIT_MS / SWITCH_MS }, { opacity: 0 }],
    { duration: SWITCH_MS, fill: 'forwards' });
  safety = setTimeout(finish, SWITCH_MS);
}

if (web) {
  // The saved mode is read back while the app starts; only changes after the person has touched or typed are shown.
  let acted = false, last: Mode | null = null;
  const touched = () => { acted = true; };
  window.addEventListener('pointerdown', touched, { capture: true, once: true });
  window.addEventListener('keydown', touched, { capture: true, once: true });
  onModeChange((m) => {
    const changed = last !== null && m !== last;
    last = m;
    if (changed && acted) play(m);
  });
  // Build the light ahead of time, when the browser is idle.
  const idle = (window as unknown as { requestIdleCallback?: (f: () => void) => void }).requestIdleCallback ?? ((f: () => void) => setTimeout(f, 1500));
  // Paint the three looks one at a time while nothing else is happening, so a change starts at once.
  const waiting: (() => void)[] = [warmUp, () => void mark(), ...(['user', 'investor', 'founder'] as const).map((m) => () => void prepare(spotFor(m)))];
  const next = () => { waiting.shift()?.(); if (waiting.length) idle(next); };
  idle(next);
}
