/**
 * The cinematic change between Member, Investor and Founder (website only).
 * It only listens: the mode has already changed when this starts, so nothing waits for it and nothing depends on it.
 * The layer lets every tap through, is removed when the movement ends, and a second change simply takes it over.
 * With "reduce motion" (or effects set to Still) it is a short soft fade.
 */
import { drawSwitch, PALETTES, SWITCH_MS, warmUp, type Palette } from './cinema';
import { onModeChange, type Mode } from './mode';
import { motion } from './prefs';
import { effectsStill, universeFor } from './universeBoot';

const web = typeof document !== 'undefined' && typeof window !== 'undefined';
let layer: HTMLCanvasElement | null = null;
let frame = 0, veil = 0;
let safety: ReturnType<typeof setTimeout> | undefined;

/** A theme chosen for the mode keeps its own colours during the change. */
function paletteFor(m: Mode): Palette {
  const x = universeFor(m);
  return x ? { ...PALETTES[m], bg: x.bg, a: x.accent, b: x.bright, c: x.second, star: x.ice } : PALETTES[m];
}

function finish() {
  if (frame) window.cancelAnimationFrame(frame);
  if (safety) clearTimeout(safety);
  frame = 0; veil = 0; layer?.remove(); layer = null;
}

function still() {
  return motion.reduced || effectsStill() || !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
}

function play(m: Mode) {
  if (document.hidden || !document.body || document.querySelector('[data-dedro-cinema="opening"]')) return finish();
  const from = frame ? Math.max(veil, 0.72) : 0.72;
  if (frame) window.cancelAnimationFrame(frame);
  if (safety) clearTimeout(safety);
  if (!layer) {
    layer = document.createElement('canvas');
    layer.setAttribute('aria-hidden', 'true'); layer.dataset.dedroCinema = 'switch';
    layer.style.cssText = 'position:fixed;inset:0;width:100%;height:100%;pointer-events:none;z-index:2147483000';
    document.body.appendChild(layer);
  }
  const canvas = layer, g = canvas.getContext('2d');
  if (!g) return finish();
  const W = window.innerWidth, H = window.innerHeight, scale = Math.min(window.devicePixelRatio || 1, 1.5), P = paletteFor(m);
  canvas.width = Math.round(W * scale); canvas.height = Math.round(H * scale);
  g.setTransform(scale, 0, 0, scale, 0, 0);
  safety = setTimeout(finish, SWITCH_MS + 600);   // never leave a veil behind, even if the browser stops drawing

  if (still()) {
    g.fillStyle = P.bg; g.fillRect(0, 0, W, H);
    canvas.style.transition = 'none'; canvas.style.opacity = '0.6';
    frame = window.requestAnimationFrame(() => { canvas.style.transition = 'opacity 150ms linear'; canvas.style.opacity = '0'; });
    safety = (clearTimeout(safety), setTimeout(finish, 220));
    return;
  }
  canvas.style.opacity = '1';
  let start = 0;
  const step = (now: number) => {
    if (!start) start = now;
    const t = now - start;
    if (t >= SWITCH_MS) return finish();
    g.setTransform(scale, 0, 0, scale, 0, 0);
    veil = drawSwitch(g, W, H, P, t, from);
    frame = window.requestAnimationFrame(step);
  };
  veil = drawSwitch(g, W, H, P, 0, from);   // at once, so the new screen never flashes before the veil
  frame = window.requestAnimationFrame(step);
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
  idle(() => warmUp());
}
