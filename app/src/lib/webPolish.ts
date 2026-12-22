import { router } from 'expo-router';
import { Platform } from 'react-native';

/*
 * Premium experience layer for the website (22 December 2026). No theme colour, font, wording or layout is changed:
 *  - presses, hovers and colour changes ease in over a short time instead of jumping, and a press sinks very slightly;
 *  - primary buttons get a soft cyan light when the pointer is over them;
 *  - cards have a little depth, sheets rise, loading bars carry a light, empty and error states arrive gently;
 *  - (the cyan focus ring for keyboard users and the cyan text selection already exist, in app/_layout.tsx);
 *  - "/" opens Search from anywhere (except while typing), the way many web apps do;
 *  - all of it switches off for people who ask the system, or DEDRO's Appearance page, for less movement.
 * Pure CSS and one key listener: no library, nothing to download.
 */
const CSS = `
@media (hover: hover) {
  [role=button], [role=tab], [role=link], [role=switch], [role=radio], [role=checkbox], a[href] {
    transition: opacity 140ms ease, transform 140ms cubic-bezier(.2,.8,.2,1), background-color 180ms ease, border-color 180ms ease, box-shadow 220ms ease, color 180ms ease;
  }
  [data-dedro-glow="1"]:hover { box-shadow: 0 0 0 1px rgba(32,209,255,.28), 0 8px 22px -6px rgba(32,209,255,.42); }
}
@media (prefers-reduced-motion: no-preference) {
  html:not(.dedro-reduce-motion) :is([role=button], [role=tab]):active { transform: scale(.985); }
}
/* Depth: a thin line of light along the top edge of cards and a soft shadow underneath. Colours and shapes are unchanged. */
[data-dedro-card] { box-shadow: inset 0 1px 0 rgba(190,231,255,.055), 0 10px 26px -18px rgba(0,0,0,.75); }
@media (hover: hover) {
  [data-dedro-lift]:hover { transform: translateY(-1px); box-shadow: inset 0 1px 0 rgba(190,231,255,.09), 0 14px 28px -16px rgba(32,209,255,.30); }
}
/* Menus and sheets: lifted off the page. On wider screens they rise into place and the page behind softens. */
[data-dedro-sheet] { box-shadow: 0 -10px 40px -8px rgba(0,0,0,.55), inset 0 1px 0 rgba(190,231,255,.07); }
@media (min-width: 600px) {
  [data-dedro-sheet] { box-shadow: 0 24px 70px -12px rgba(0,0,0,.65), inset 0 1px 0 rgba(190,231,255,.07); animation: dedro-rise 260ms cubic-bezier(.2,.8,.2,1) both; }
  [data-dedro-scrim] { -webkit-backdrop-filter: blur(3px); backdrop-filter: blur(3px); }
}
@keyframes dedro-rise { from { transform: translateY(8px) scale(.98); } to { transform: none; } }
/* Loading placeholders: a band of light passes over the grey bar. */
[data-dedro-shimmer] { position: relative; overflow: hidden; }
[data-dedro-shimmer]::after { content: ""; position: absolute; inset: 0; transform: translateX(-100%); background: linear-gradient(90deg, transparent, rgba(190,231,255,.12), transparent); animation: dedro-sweep 1.3s ease-in-out infinite; }
@keyframes dedro-sweep { to { transform: translateX(100%); } }
/* Empty screens and error messages */
[data-dedro-halo] { box-shadow: 0 0 0 1px rgba(32,209,255,.14), 0 0 28px -4px rgba(32,209,255,.30); }
[data-dedro-alert] { animation: dedro-in 220ms ease both; }
@keyframes dedro-in { from { opacity: 0; transform: translateY(-3px); } to { opacity: 1; transform: none; } }
/* Progress bars move to their new value; the chosen tab's icon settles into place. */
[data-dedro-bar] { transition: width 600ms cubic-bezier(.2,.8,.2,1); }
[data-dedro-navon="1"] { animation: dedro-pop 260ms cubic-bezier(.2,.8,.2,1); }
@keyframes dedro-pop { from { transform: scale(.86); } to { transform: scale(1); } }
@keyframes dedro-dot { 0%, 80%, 100% { opacity: .25; transform: translateY(0); } 40% { opacity: 1; transform: translateY(-2px); } }
[data-dedro-dot] { animation: dedro-dot 1.1s ease-in-out infinite; }
[data-dedro-dot="2"] { animation-delay: .15s; } [data-dedro-dot="3"] { animation-delay: .3s; }
@media (prefers-reduced-motion: reduce) { *, *::before, *::after { animation-duration: .001ms !important; animation-iteration-count: 1 !important; transition-duration: .001ms !important; scroll-behavior: auto !important; } }
html.dedro-reduce-motion *, html.dedro-reduce-motion *::before, html.dedro-reduce-motion *::after { animation-duration: .001ms !important; animation-iteration-count: 1 !important; transition-duration: .001ms !important; }
`;

if (Platform.OS === 'web' && typeof document !== 'undefined' && !document.getElementById('dedro-polish-css')) {
  const el = document.createElement('style');
  el.id = 'dedro-polish-css';
  el.textContent = CSS;
  document.head.appendChild(el);
  document.addEventListener('keydown', (e) => {
    if (e.key !== '/' || e.ctrlKey || e.metaKey || e.altKey) return;
    const t = e.target as HTMLElement | null;
    if (t && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName))) return;
    if (document.querySelector('[aria-modal="true"], [role="dialog"]')) return;   // a sheet or menu is open
    e.preventDefault();
    const here = document.querySelector<HTMLInputElement>('input[aria-label^="Search"]');
    if (here) here.focus(); else router.push('/search');
  });
}
export {};
