/**
 * The celestial engine: draws one universe on a canvas. No library. The same universe always lays out the same way
 * (seeded), so it feels like a place. Only the website uses it.
 */
import { rgb, type Effect, type Universe } from './universes';

type Dot = { x: number; y: number; r: number; p: number; s: number };
export type Sky = { x: Universe; stars: Dot[]; motes: Dot[]; flies: Dot[]; hubs: Dot[]; lines: [number, number][][]; blobs: Dot[] };

function seeded(text: string) {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619);
  return () => { h += 0x6d2b79f5; let t = h; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

/** Positions are kept as fractions of the screen, so one layout fits any size. density 0 to 1 thins the sky. */
export function makeSky(x: Universe, density = 1): Sky {
  const rnd = seeded(x.id);
  const dots = (n: number, small: number, big: number): Dot[] => Array.from({ length: Math.round(n * density) }, () => ({ x: rnd(), y: rnd(), r: small + rnd() ** 3 * (big - small), p: rnd() * Math.PI * 2, s: 0.4 + rnd() }));
  const stars = dots(x.stars, 0.4, 1.7);
  const hubs = x.effects.includes('clusters') ? Array.from({ length: 3 }, () => ({ x: 0.12 + rnd() * 0.76, y: 0.08 + rnd() * 0.6, r: 0.05 + rnd() * 0.05, p: rnd() * 6, s: rnd() })) : [];
  for (const h of hubs) for (let i = 0; i < Math.round(22 * density); i++) { const a = rnd() * Math.PI * 2, d = rnd() ** 2 * h.r; stars.push({ x: h.x + Math.cos(a) * d, y: h.y + Math.sin(a) * d, r: 0.5 + rnd() * 1.2, p: rnd() * 6, s: 0.5 + rnd() }); }
  // Constellations: a few points in a small patch, joined in the order they were placed.
  const lines: [number, number][][] = x.effects.includes('constellation') ? Array.from({ length: 3 }, (_, k) => {
    const cx = [0.18, 0.78, 0.55][k] + (rnd() - 0.5) * 0.12, cy = [0.16, 0.34, 0.74][k] + (rnd() - 0.5) * 0.1, n = 4 + Math.floor(rnd() * 4);
    return Array.from({ length: n }, (_, i) => [cx + (i / n - 0.5) * 0.26 + (rnd() - 0.5) * 0.06, cy + (rnd() - 0.5) * 0.14] as [number, number]);
  }) : [];
  return { x, stars, motes: dots(46, 0.6, 2.4), flies: dots(18, 1.2, 2.6), hubs, lines, blobs: dots(4, 1, 1) };
}

type G = CanvasRenderingContext2D;
type Paint = (g: G, s: Sky, w: number, h: number, t: number, a: number) => void;
const col = (hex: string, alpha: number) => `rgba(${rgb(hex)},${Math.max(0, Math.min(1, alpha)).toFixed(3)})`;
const wrap = (v: number) => ((v % 1) + 1) % 1;
function glow(g: G, x: number, y: number, r: number, hex: string, alpha: number) {
  const f = g.createRadialGradient(x, y, 0, x, y, r);
  f.addColorStop(0, col(hex, alpha)); f.addColorStop(1, col(hex, 0));
  g.fillStyle = f; g.fillRect(x - r, y - r, r * 2, r * 2);
}
function dot(g: G, x: number, y: number, r: number, hex: string, alpha: number) { g.fillStyle = col(hex, alpha); g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fill(); }
/** A four-pointed sparkle. */
function cross(g: G, x: number, y: number, r: number, hex: string, alpha: number, arms = 4) {
  g.strokeStyle = col(hex, alpha); g.lineWidth = 0.8; g.beginPath();
  for (let i = 0; i < arms; i++) { const a = (i / arms) * Math.PI * 2; g.moveTo(x, y); g.lineTo(x + Math.cos(a) * r, y + Math.sin(a) * r); }
  g.stroke();
}

const PAINT: Record<Effect, Paint> = {
  nebula(g, s, w, h, t, a) {
    const tones = [s.x.accent, s.x.deep, s.x.second, s.x.accent];
    s.blobs.forEach((b, i) => glow(g, (b.x + Math.sin(t * 0.03 + b.p) * 0.08) * w, (b.y * 0.7 + Math.cos(t * 0.025 + b.p) * 0.06) * h, Math.max(w, h) * (0.28 + b.s * 0.14), tones[i % 4], 0.13 * a));
  },
  aurora(g, s, w, h, t, a) {
    const tones = [s.x.accent, s.x.second, s.x.deep];
    const low = s.x.id === 'forest' ? 0.55 : 0.1;
    tones.forEach((tone, i) => {
      const top = h * (low + i * 0.07), depth = h * (0.2 + i * 0.04);
      const f = g.createLinearGradient(0, top - h * 0.06, 0, top + depth);
      f.addColorStop(0, col(tone, 0)); f.addColorStop(0.35, col(tone, 0.13 * a)); f.addColorStop(1, col(tone, 0));
      g.fillStyle = f; g.beginPath(); g.moveTo(0, top + depth);
      for (let k = 0; k <= 24; k++) g.lineTo((k / 24) * w, top + Math.sin(k * 0.45 + t * (0.18 + i * 0.05) + i * 2) * h * 0.035 + Math.sin(k * 0.17 - t * 0.09) * h * 0.025 - h * 0.04);
      g.lineTo(w, top + depth); g.closePath(); g.fill();
    });
  },
  stars(g, s, w, h, t, a) {
    for (const d of s.stars) {
      const tw = 0.55 + 0.45 * Math.sin(t * d.s * 1.3 + d.p);
      const y = wrap(d.y + t * 0.0009 * d.r) * h;
      dot(g, d.x * w, y, d.r, d.r > 1.2 ? s.x.bright : '#FFFFFF', (0.18 + 0.5 * tw) * a);
      if (d.r > 1.45) cross(g, d.x * w, y, d.r * 4, s.x.bright, 0.22 * tw * a);
    }
  },
  clusters(g, s, w, h, t, a) { for (const c of s.hubs) glow(g, c.x * w, c.y * h, c.r * Math.max(w, h) * 1.8, s.x.accent, (0.14 + 0.03 * Math.sin(t * 0.2 + c.p)) * a); },
  constellation(g, s, w, h, t, a) {
    s.lines.forEach((pts, k) => {
      const dx = Math.sin(t * 0.04 + k * 2) * w * 0.012, dy = Math.cos(t * 0.035 + k) * h * 0.008;
      g.strokeStyle = col(s.x.bright, 0.16 * a); g.lineWidth = 0.7; g.beginPath();
      pts.forEach(([px, py], i) => (i ? g.lineTo(px * w + dx, py * h + dy) : g.moveTo(px * w + dx, py * h + dy))); g.stroke();
      pts.forEach(([px, py], i) => dot(g, px * w + dx, py * h + dy, 1.5, s.x.bright, (0.4 + 0.25 * Math.sin(t * 0.7 + i + k)) * a));
      // one quiet pulse travelling along the lines
      const at = ((t * 0.12 + k * 0.7) % (pts.length + 2)), i = Math.floor(at);
      if (i < pts.length - 1) { const f = at - i; glow(g, (pts[i][0] + (pts[i + 1][0] - pts[i][0]) * f) * w + dx, (pts[i][1] + (pts[i + 1][1] - pts[i][1]) * f) * h + dy, 9, s.x.bright, 0.5 * a); }
    });
  },
  orbits(g, s, w, h, t, a) {
    const cx = w * 0.86, cy = h * 0.14, base = Math.min(w, h);
    [0.28, 0.48, 0.72].forEach((k, i) => {
      const rx = base * k, ry = rx * 0.42, tilt = -0.45;
      g.strokeStyle = col(s.x.second, 0.13 * a); g.lineWidth = 0.8; g.beginPath(); g.ellipse(cx, cy, rx, ry, tilt, 0, Math.PI * 2); g.stroke();
      for (let j = 0; j < 14; j++) {   // the body and its short trail
        const q = t * (0.22 - i * 0.05) + i * 2.1 - j * 0.035;
        const px = cx + Math.cos(q) * rx * Math.cos(tilt) - Math.sin(q) * ry * Math.sin(tilt), py = cy + Math.cos(q) * rx * Math.sin(tilt) + Math.sin(q) * ry * Math.cos(tilt);
        dot(g, px, py, j ? 1.4 - j * 0.08 : 2.4, s.x.bright, (j ? 0.3 - j * 0.02 : 0.85) * a);
      }
    });
  },
  particles(g, s, w, h, t, a) {
    for (const d of s.motes) {
      const y = wrap(d.y - t * 0.006 * d.s) * h, x = (d.x + Math.sin(t * 0.15 * d.s + d.p) * 0.02) * w;
      dot(g, x, y, d.r * 0.8, s.x.bright, (0.12 + 0.2 * d.s * 0.7) * a);
      if (d.r > 1.9) glow(g, x, y, d.r * 6, s.x.accent, 0.18 * a);
    }
  },
  fireflies(g, s, w, h, t, a) {
    for (const d of s.flies) {
      const x = (d.x + Math.sin(t * 0.11 * d.s + d.p) * 0.06 + Math.sin(t * 0.29 + d.p * 3) * 0.015) * w;
      const y = (0.35 + d.y * 0.62 + Math.cos(t * 0.13 * d.s + d.p) * 0.04) * h;
      const lit = Math.max(0, Math.sin(t * 0.8 * d.s + d.p * 5));
      glow(g, x, y, d.r * 7, s.x.bright, 0.28 * lit * a); dot(g, x, y, d.r * 0.6, s.x.ice, (0.15 + 0.6 * lit) * a);
    }
  },
  field(g, s, w, h, t, a) {
    for (let i = 0; i < 9; i++) {
      g.strokeStyle = col(i % 3 === 2 ? s.x.second : s.x.accent, (0.07 + 0.04 * Math.sin(t * 0.5 + i)) * a); g.lineWidth = 0.9; g.beginPath();
      for (let k = 0; k <= 30; k++) {
        const x = (k / 30) * w, y = h * (0.12 + i * 0.095) + Math.sin(k * 0.33 + t * 0.35 + i * 0.7) * h * 0.03 * Math.sin((k / 30) * Math.PI);
        if (k) g.lineTo(x, y); else g.moveTo(x, y);
      }
      g.stroke();
    }
    glow(g, w * 0.5, h * 0.3, Math.max(w, h) * 0.4, s.x.deep, (0.12 + 0.03 * Math.sin(t * 0.4)) * a);
  },
  sweep(g, s, w, h, t, a) {
    const at = ((t * 0.035) % 1.8) - 0.4, x = at * w;
    const f = g.createLinearGradient(x, 0, x + w * 0.35, h * 0.35);
    f.addColorStop(0, col(s.x.bright, 0)); f.addColorStop(0.5, col(s.x.bright, 0.055 * a)); f.addColorStop(1, col(s.x.bright, 0));
    g.fillStyle = f; g.fillRect(0, 0, w, h);
  },
  grid(g, s, w, h, t, a) {
    g.strokeStyle = col(s.x.bright, 0.045 * a); g.lineWidth = 1; g.beginPath();
    for (let x = 24; x < w; x += 56) { g.moveTo(x, 0); g.lineTo(x, h); }
    for (let y = 24; y < h; y += 56) { g.moveTo(0, y); g.lineTo(w, y); }
    g.stroke();
    const y = wrap(t * 0.02) * h, f = g.createLinearGradient(0, 0, w, 0);
    f.addColorStop(0, col(s.x.bright, 0)); f.addColorStop(0.5, col(s.x.bright, 0.35 * a)); f.addColorStop(1, col(s.x.bright, 0));
    g.fillStyle = f; g.fillRect(0, Math.round(y), w, 1);
  },
  crystals(g, s, w, h, t, a) {
    for (const d of s.motes.slice(0, 18)) {
      const shine = 0.5 + 0.5 * Math.sin(t * 0.5 * d.s + d.p), x = d.x * w, y = d.y * h, size = 3 + d.r * 3.5;
      cross(g, x, y, size, s.x.ice, (0.12 + 0.35 * shine) * a, 6);
      if (d.r > 1.6) glow(g, x, y, size * 2.5, s.x.accent, 0.2 * shine * a);
    }
  },
  pulses(g, s, w, h, t, a) {
    for (let i = 0; i < 3; i++) {
      const f = wrap(t * 0.05 + i / 3);
      g.strokeStyle = col(s.x.bright, 0.2 * (1 - f) * a); g.lineWidth = 1.2; g.beginPath(); g.arc(w * 0.18, h * 0.22, f * Math.max(w, h) * 0.6, 0, Math.PI * 2); g.stroke();
    }
    glow(g, w * 0.18, h * 0.22, 120, s.x.accent, (0.2 + 0.08 * Math.sin(t * 0.9)) * a);
  },
  bokeh(g, s, w, h, t, a) {
    for (const d of s.motes.slice(0, 16)) glow(g, (d.x + Math.sin(t * 0.04 * d.s + d.p) * 0.03) * w, (d.y + Math.cos(t * 0.035 + d.p) * 0.025) * h, 30 + d.r * 34, d.p > 3 ? s.x.second : s.x.bright, 0.085 * a);
  },
  sun(g, s, w, h, t, a) {
    const cx = w * 1.02, cy = -h * 0.02, R = Math.max(w, h);
    glow(g, cx, cy, R * 0.62, s.x.accent, 0.3 * a); glow(g, cx, cy, R * 0.22, s.x.bright, 0.3 * a);
    for (let i = 0; i < 9; i++) {
      const q = Math.PI * 0.5 + (i / 9) * Math.PI * 0.55 + Math.sin(t * 0.05) * 0.08, wide = 0.02 + 0.012 * Math.sin(t * 0.3 + i * 2);
      g.fillStyle = col(s.x.bright, 0.035 * a); g.beginPath(); g.moveTo(cx, cy); g.lineTo(cx + Math.cos(q) * R, cy + Math.sin(q) * R); g.lineTo(cx + Math.cos(q + wide) * R, cy + Math.sin(q + wide) * R); g.closePath(); g.fill();
    }
  },
};

/** One frame at time t (seconds). strength 0 to 1 quiets the whole sky; `calm` drops the large moving lights. */
export function drawSky(g: CanvasRenderingContext2D, sky: Sky, w: number, h: number, t: number, strength = 1, calm = false) {
  g.fillStyle = sky.x.bg; g.fillRect(0, 0, w, h);
  glow(g, w * 0.12, -h * 0.08, Math.max(w, h) * 0.55, sky.x.accent, 0.11 * strength);
  glow(g, w, h * 0.04, Math.max(w, h) * 0.45, sky.x.deep, 0.1 * strength);
  const time = t * sky.x.speed;
  for (const e of sky.x.effects) if (!calm || (e !== 'sweep' && e !== 'pulses' && e !== 'orbits')) PAINT[e](g, sky, w, h, time, strength);
}
