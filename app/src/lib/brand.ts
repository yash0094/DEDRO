/** Brand kit and SVG generators for Studio. Pure functions; everything runs on the device. */
const hash = (s: string) => [...s].reduce((h, ch) => (Math.imul(h, 31) + ch.charCodeAt(0)) | 0, 11);
function hsl(h: number, s: number, l: number) {
  s /= 100; l /= 100;
  const k = (n: number) => (n + h / 30) % 12, a = s * Math.min(l, 1 - l);
  const f = (n: number) => Math.round(255 * (l - a * Math.max(-1, Math.min(k(n) - 3, Math.min(9 - k(n), 1)))));
  return '#' + [f(0), f(8), f(4)].map((x) => x.toString(16).padStart(2, '0')).join('').toUpperCase();
}
export type Kit = { name: string; primary: string; secondary: string; accent: string; dark: string; light: string; heading: string; body: string };
const FONTS = [['Manrope', 'Inter'], ['Sora', 'Inter'], ['Space Grotesk', 'IBM Plex Sans'], ['Playfair Display', 'Source Sans 3'], ['Outfit', 'Nunito Sans']];
export function brandKit(name: string, hue?: number): Kit {
  const h = hue ?? Math.abs(hash(name || 'brand')) % 360;
  const f = FONTS[Math.abs(hash(name + 'f')) % FONTS.length];
  return { name, primary: hsl(h, 68, 50), secondary: hsl((h + 30) % 360, 60, 70), accent: hsl((h + 180) % 360, 70, 55), dark: hsl(h, 35, 9), light: hsl(h, 30, 96), heading: f[0], body: f[1] };
}
export const kitCss = (k: Kit) => `:root {\n  --brand-primary: ${k.primary};\n  --brand-secondary: ${k.secondary};\n  --brand-accent: ${k.accent};\n  --brand-dark: ${k.dark};\n  --brand-light: ${k.light};\n  --font-heading: '${k.heading}', sans-serif;\n  --font-body: '${k.body}', sans-serif;\n}`;
const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const initials = (s: string) => (s || '?').split(/\s+/).map((w) => w[0]).join('').slice(0, 2).toUpperCase();
export function logoSvg(k: Kit, variant: 0 | 1 | 2): string {
  const i = esc(initials(k.name)), n = esc(k.name.slice(0, 24));
  if (variant === 0) return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 200"><rect x="10" y="10" width="180" height="180" rx="44" fill="${k.dark}" stroke="${k.primary}" stroke-width="8"/><text x="100" y="128" font-family="${k.heading}, sans-serif" font-size="78" font-weight="800" fill="${k.light}" text-anchor="middle">${i}</text></svg>`;
  if (variant === 1) return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 200"><circle cx="100" cy="100" r="92" fill="${k.primary}"/><circle cx="100" cy="100" r="62" fill="none" stroke="${k.light}" stroke-width="6" opacity=".5"/><text x="100" y="124" font-family="${k.heading}, sans-serif" font-size="64" font-weight="800" fill="${k.light}" text-anchor="middle">${i}</text></svg>`;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 480 140"><rect width="480" height="140" rx="24" fill="${k.light}"/><rect x="24" y="30" width="80" height="80" rx="20" fill="${k.primary}"/><text x="64" y="84" font-family="${k.heading}, sans-serif" font-size="34" font-weight="800" fill="${k.light}" text-anchor="middle">${i}</text><text x="124" y="88" font-family="${k.heading}, sans-serif" font-size="40" font-weight="800" fill="${k.dark}">${n}</text></svg>`;
}
export function cardSvg(k: Kit, title: string, sub: string, kind: 'social' | 'hiring' | 'event'): string {
  const t = esc(title.slice(0, 48)), s = esc(sub.slice(0, 80)), tag = kind === 'hiring' ? "WE'RE HIRING" : kind === 'event' ? 'EVENT' : esc(k.name.toUpperCase().slice(0, 24));
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1080 1080"><rect width="1080" height="1080" fill="${k.dark}"/><circle cx="900" cy="160" r="300" fill="${k.primary}" opacity=".35"/><circle cx="160" cy="980" r="240" fill="${k.accent}" opacity=".18"/><text x="90" y="200" font-family="${k.body}, sans-serif" font-size="36" font-weight="700" letter-spacing="8" fill="${k.secondary}">${tag}</text><foreignObject x="90" y="300" width="900" height="460"><div xmlns="http://www.w3.org/1999/xhtml" style="font-family:${k.heading},sans-serif;font-size:96px;font-weight:800;line-height:1.05;color:${k.light}">${t}</div></foreignObject><text x="90" y="880" font-family="${k.body}, sans-serif" font-size="40" fill="${k.light}" opacity=".8">${s}</text><rect x="90" y="930" width="160" height="10" rx="5" fill="${k.primary}"/></svg>`;
}
