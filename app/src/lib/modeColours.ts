/**
 * The colour of each environment, on the website and in the phone app. Member keeps DEDRO's own colours exactly; Investor is Stellar Blue and
 * Founder is Quantum Violet. The theme file is not changed: its accent entries are pointed at CSS variables whose fallback
 * is the original value, and the variables are only set while Investor or Founder mode is open.
 * In the phone app there are no CSS variables, so the same entries are switched to the mode's colours whenever the mode
 * changes (screens read them while drawing), and back to DEDRO's own values for Member.
 */
import { accents, c } from '../theme';
import { onModeChange } from './mode';

const web = typeof document !== 'undefined';
const VARS = {
  amethyst: 'accent', teal: 'accent', amethystBright: 'bright', amethystDeep: 'deep', blue: 'second', ice: 'ice', obsidian: 'bg',
  // surfaces and soft text keep DEDRO's own values in every mode; only a chosen universe sets these
  midnight: 'nav', surface: 'surface', surface2: 'surface2', elevated: 'elevated', active: 'active', input: 'input', muted: 'muted', faint: 'faint',
} as const;
export const PALETTES = {
  investor: { accent: '#2F6CB3', bright: '#5B9BE0', deep: '#234F86', second: '#2F6CB3', ice: '#E1EAF5', bg: '#080F1C', 'on-accent': '#FFFFFF', glow: '91,155,224' },
  founder: { accent: '#7650D9', bright: '#A58AFF', deep: '#5A3BB0', second: '#45BFEF', ice: '#D9CEFF', bg: '#100B20', 'on-accent': '#FFFFFF', glow: '165,138,255' },
};
/** Text on a filled accent button. */
export let onAccent: string = web ? `var(--dd-on-accent, ${c.obsidian})` : c.obsidian;

if (web) {
  const was = { ...c };
  for (const [key, v] of Object.entries(VARS) as [keyof typeof VARS, string][]) c[key] = `var(--dd-${v}, ${was[key]})`;
  accents.forEach((a, i) => { const key = (Object.keys(VARS) as (keyof typeof VARS)[]).find((k) => was[k] === a); if (key) accents[i] = c[key]; });
  const style = document.createElement('style');
  style.textContent = Object.entries(PALETTES).map(([mode, p]) =>
    `html[data-dd-mode="${mode}"] { ${Object.entries(p).map(([k, v]) => `--dd-${k}: ${v};`).join(' ')} }
html[data-dd-mode="${mode}"] :is(body, #root) { background-image: radial-gradient(90% 50% at 15% -10%, rgba(${p.glow},0.10), rgba(5,8,18,0) 60%) !important; }
html[data-dd-mode="${mode}"] ::selection { background: rgba(${p.glow},0.35); }`).join('\n');
  document.head.appendChild(style);
  onModeChange((m) => { if (m === 'user') delete document.documentElement.dataset.ddMode; else document.documentElement.dataset.ddMode = m; });
}

/** The background of a screen: see-through only while a universe is chosen, so its sky shows behind. */
export let screenBg: string = web ? `var(--dd-screen, ${c.obsidian})` : c.obsidian;
/** Slice colours of charts. */
const SLICES = ['#20D1FF', '#2070FF', '#2EE0C8', '#C5D0DC', '#F2C46B', '#FF7A7A'];
export const chartColors: string[] = web ? SLICES.map((v, i) => `var(--dd-c${i + 1}, ${v})`) : SLICES;

if (!web) {
  const was = { ...c };
  const wasAccents = [...accents];
  const keys = Object.keys(VARS) as (keyof typeof VARS)[];
  onModeChange((m) => {
    const p: Record<string, string> | null = m === 'user' ? null : PALETTES[m];
    for (const key of keys) c[key] = p?.[VARS[key]] ?? was[key];
    wasAccents.forEach((a, i) => { const key = keys.find((k) => was[k] === a); accents[i] = key ? c[key] : a; });
    onAccent = p?.['on-accent'] ?? was.obsidian;
    screenBg = c.obsidian;
  });
}
