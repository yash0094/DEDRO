import { router } from 'expo-router';
import { Platform } from 'react-native';

/*
 * Premium experience layer for the website (22 December 2026). Only how things react, never how they look at rest:
 *  - presses, hovers and colour changes ease in over a short time instead of jumping;
 *  - primary buttons get a soft cyan light when the pointer is over them;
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
