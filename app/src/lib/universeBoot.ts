/**
 * Puts the chosen universe on the website: its colours (CSS variables, which the theme already reads) and the sky behind
 * the screens. With nothing chosen it adds nothing at all, so DEDRO looks exactly as before. Saved on this device.
 */
import { useSyncExternalStore } from 'react';
import { onModeChange, type Mode } from './mode';
import { motion } from './prefs';
import { choose, intensityFor, readPrefs, restore, rgb, universeById, type Level, type ModeKey, type Prefs, type Universe } from './universes';
import { drawSky, makeSky, type Sky } from './universeSky';

const web = typeof document !== 'undefined' && typeof window !== 'undefined';
const KEY = 'dedro.universe';
let prefs: Prefs = readPrefs(web ? safeRead() : null);
let mode: Mode = 'user';
const subs = new Set<() => void>();

function safeRead() { try { return window.localStorage.getItem(KEY); } catch { return null; } }
function save(next: Prefs) {
  prefs = next;
  try { window.localStorage.setItem(KEY, JSON.stringify(next)); } catch { /* private window: lasts until closed */ }
  apply(); subs.forEach((f) => f());
}
export const applyUniverse = (modes: ModeKey[], id: string | null) => save(choose(prefs, modes, id, Date.now()));
export const restoreUniverse = () => save(restore(prefs, Date.now()));
export const setEffectsLevel = (level: Level) => save({ ...prefs, level, at: Date.now() });
/** Preferences arriving from the account (another device). */
export const replacePrefs = (next: Prefs) => save(next);
export function useUniversePrefs(): Prefs {
  return useSyncExternalStore((f) => { subs.add(f); return () => { subs.delete(f); }; }, () => prefs, () => prefs);
}

/** The colours of one universe as the variables the app reads. */
export function variables(x: Universe): Record<string, string> {
  return {
    accent: x.accent, bright: x.bright, deep: x.deep, second: x.second, ice: x.ice, 'on-accent': x.onAccent,
    bg: x.bg, nav: x.nav, surface: x.surface, surface2: x.surface2, elevated: x.elevated, active: x.active, input: x.input,
    muted: x.muted, faint: x.faint, screen: 'transparent', glow: rgb(x.bright), edge: rgb(x.bright),
    sheen: `rgba(${rgb(x.bright)},0.14)`, sweep: `${x.sweep}ms`, rise: `${x.rise}ms`,
    ...Object.fromEntries(x.charts.map((v, i) => [`c${i + 1}`, v])),
  };
}

const CSS = `
html[data-dd-theme][data-dd-theme] { background: var(--dd-bg) !important; }
html[data-dd-theme][data-dd-theme] :is(body, #root) { background: transparent !important; }
html[data-dd-theme] #root { position: relative; z-index: 1; }
#dedro-sky { position: fixed; top: 0; left: 0; width: 100vw; height: 100vh; z-index: 0; pointer-events: none; }
html[data-dd-theme][data-dd-theme] ::selection { background: rgba(var(--dd-glow),0.35); }
html[data-dd-surface="metal"] [data-dedro-card] { background-image: linear-gradient(135deg, rgba(255,255,255,0.055), transparent 32%, transparent 68%, rgba(255,255,255,0.025)); }
html[data-dd-surface="crystal"] [data-dedro-card] { background-image: linear-gradient(165deg, rgba(var(--dd-glow),0.09), transparent 38%); }
html[data-dd-surface="soft"] [data-dedro-card] { background-image: radial-gradient(120% 90% at 0% 0%, rgba(var(--dd-glow),0.08), transparent 55%); }
`;

let canvas: HTMLCanvasElement | null = null;
let sky: Sky | null = null;
let frame = 0, slow = 0, step = 0, last = 0, path = '';
let painted: string[] = [];

const systemStill = () => !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
/** How much movement right now: the person's choice, lowered for reduced motion or a device that cannot keep up. */
const level = (): Level => (prefs.level === 'static' || motion.reduced || systemStill() || step >= 2 ? 'static' : step === 1 ? 'reduced' : prefs.level);

/** For the cinematic layer (modeTransition.ts, the opening): the theme chosen for a mode, and whether movement is off. */
export const universeFor = (m: Mode) => universeById(prefs.byMode[m]);
export const effectsStill = () => web && prefs.level === 'static';

function draw(now: number) {
  if (!canvas || !sky) return;
  const scale = Math.min(window.devicePixelRatio || 1, 1.5), w = window.innerWidth, h = window.innerHeight;
  if (canvas.width !== Math.round(w * scale) || canvas.height !== Math.round(h * scale)) { canvas.width = Math.round(w * scale); canvas.height = Math.round(h * scale); }
  const g = canvas.getContext('2d');
  if (!g) return;
  g.setTransform(scale, 0, 0, scale, 0, 0);
  const l = level();
  path = window.location.pathname;
  drawSky(g, sky, w, h, l === 'static' ? 40 : 40 + now / 1000, intensityFor(path) * (l === 'reduced' ? 0.75 : 1), l !== 'full');
}

function tick(now: number) {
  frame = window.requestAnimationFrame(tick);
  const l = level();
  // A still sky is only redrawn when the screen or its size changes.
  if (l === 'static') { if (path !== window.location.pathname || canvas!.width !== Math.round(window.innerWidth * Math.min(window.devicePixelRatio || 1, 1.5))) draw(now); return; }
  if (now - last < (l === 'full' ? 32 : 66)) return;
  last = now;
  const t0 = performance.now();
  draw(now);
  slow = slow * 0.95 + (performance.now() - t0) * 0.05;
  if (slow > 14 && step < 2) { step++; slow = 0; }
}

function stop() {
  if (frame) window.cancelAnimationFrame(frame);
  frame = 0; canvas?.remove(); canvas = null; sky = null; path = '';
}

function apply() {
  if (!web) return;
  const root = document.documentElement;
  const x = universeById(prefs.byMode[mode]);
  for (const name of painted) root.style.removeProperty(name);
  painted = [];
  if (!x) { delete root.dataset.ddTheme; delete root.dataset.ddSurface; stop(); return; }
  if (!document.getElementById('dedro-universe-css')) { const s = document.createElement('style'); s.id = 'dedro-universe-css'; s.textContent = CSS; document.head.appendChild(s); }
  for (const [k, v] of Object.entries(variables(x))) { root.style.setProperty(`--dd-${k}`, v); painted.push(`--dd-${k}`); }
  root.dataset.ddTheme = x.id; root.dataset.ddSurface = x.surfaceStyle;
  if (!document.body) return;
  stop(); step = 0; slow = 0;
  canvas = document.createElement('canvas'); canvas.id = 'dedro-sky'; canvas.setAttribute('aria-hidden', 'true');
  document.body.prepend(canvas);
  sky = makeSky(x, level() === 'full' ? 1 : 0.55);
  draw(performance.now());
  frame = window.requestAnimationFrame(tick);
}

if (web) {
  onModeChange((m) => { mode = m; apply(); });
  window.addEventListener('resize', () => draw(performance.now()));
  // another tab changed the choice
  window.addEventListener('storage', (e) => { if (e.key === KEY) { prefs = readPrefs(e.newValue); apply(); subs.forEach((f) => f()); } });
}
