/**
 * DEDRO's cinematic light: one visual language for the opening screen and the change of mode (website only).
 * Northern lights drawn by the graphics chip (WebGL), with a simpler drawn version where that is not available;
 * stars, constellations and hexagon light drawn on a 2D canvas. No video, no images except the DEDRO mark.
 * This file holds drawing and timing only. It touches no records, no navigation and no settings.
 */
export type Motif = 'opening' | 'user' | 'investor' | 'founder';
export type Palette = { bg: string; a: string; b: string; c: string; star: string; wave: number; motif: Motif };

export const PALETTES: Record<Motif, Palette> = {
  opening: { bg: '#04060F', a: '#2070FF', b: '#20D1FF', c: '#2EE0C8', star: '#D6E8FF', wave: 1, motif: 'opening' },
  user: { bg: '#050812', a: '#20D1FF', b: '#2EE0C8', c: '#6FE0FF', star: '#D8F4FF', wave: 1, motif: 'user' },          // Arctic Cyan, Aurora Teal
  investor: { bg: '#080F1C', a: '#2F6CB3', b: '#5B9BE0', c: '#E1EAF5', star: '#E8EEF6', wave: 0.35, motif: 'investor' }, // Stellar Blue, platinum
  founder: { bg: '#100B20', a: '#7650D9', b: '#A58AFF', c: '#45BFEF', star: '#E2DAFF', wave: 1.25, motif: 'founder' },   // Quantum Violet, cyan
};

/* ---------- timing ---------- */
export const OPENING_MS = 3000;
/** The opening starts to leave here, so that it has fully gone at 3 seconds. */
export const OPENING_EXIT_MS = 2650;
export const SWITCH_MS = 3000;
/** A change of mode starts to leave here, so that it has fully gone at 3 seconds. */
export const SWITCH_EXIT_MS = 2600;
export const clamp = (v: number) => (v < 0 ? 0 : v > 1 ? 1 : v);
export const ease = (v: number) => { const x = clamp(v); return x * x * (3 - 2 * x); };
export const seg = (t: number, from: number, to: number) => ease((t - from) / (to - from));

/**
 * The dark veil of a mode change. The new screen is already underneath from the first frame (the choice is never delayed),
 * so the veil starts high, deepens quickly, then lifts. `from` is where an interrupted change left it.
 */
export function veilAt(t: number, from = 0.72): number {
  return (from + (1 - from) * seg(t, 0, 150)) * (1 - seg(t, SWITCH_EXIT_MS, SWITCH_MS));
}
/** Strength of the coloured light during a mode change. */
export const switchLight = (t: number) => (0.45 + 0.55 * seg(t, 0, 600)) * (1 - seg(t, SWITCH_EXIT_MS, SWITCH_MS));

const channels = (hex: string): [number, number, number] => { const n = parseInt(hex.slice(1), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; };
export const rgba = (hex: string, a: number) => `rgba(${channels(hex).join(',')},${clamp(a).toFixed(3)})`;

/* ---------- northern lights ---------- */
const VERTEX = 'attribute vec2 p; void main(){ gl_Position = vec4(p, 0.0, 1.0); }';
const FRAGMENT = `
#ifdef GL_FRAGMENT_PRECISION_HIGH
precision highp float;
#else
precision mediump float;
#endif
uniform vec2 res; uniform float time, wave, strength; uniform vec3 a, b, c;
float hash(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float noise(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f);
  return mix(mix(hash(i), hash(i+vec2(1.0,0.0)), f.x), mix(hash(i+vec2(0.0,1.0)), hash(i+vec2(1.0,1.0)), f.x), f.y); }
float fbm(vec2 p){ float v = 0.0, k = 0.5; for (int i = 0; i < 4; i++) { v += k*noise(p); p = p*2.03 + 17.1; k *= 0.5; } return v; }
vec3 ribbon(vec2 uv, vec3 col, float base, float slope, float height, float seed){
  float warp = fbm(vec2(uv.x*2.2 + seed, time*0.11)) - 0.5;
  float edge = base + slope*(uv.x-0.5) + wave*(0.045*sin(uv.x*6.0 + time*0.55 + seed) + 0.11*warp + 0.018*sin(uv.x*15.0 - time*0.7 + seed*2.0));
  float d = edge - uv.y;                                   /* above the bright lower edge when positive */
  float body = d > 0.0 ? exp(-d/height*2.3) : exp(d*48.0);
  float rays = fbm(vec2(uv.x*26.0 + warp*7.0 + seed*7.0, time*0.24 + uv.y*0.9));
  rays = 0.18 + 1.9*rays*rays;
  float folds = 0.45 + 0.75*noise(vec2(uv.x*3.6 - time*0.18 + seed, seed));
  float rim = exp(-abs(d)*70.0)*0.34 + exp(-abs(d)*240.0)*0.26;
  return col*(body*rays*0.66 + rim)*folds;
}
void main(){
  vec2 uv = vec2(gl_FragCoord.x/res.x, 1.0 - gl_FragCoord.y/res.y);
  vec3 col = ribbon(uv, a, 0.29, -0.13, 0.19, 1.0) + ribbon(uv, b, 0.37, -0.17, 0.24, 4.3) + ribbon(uv, c, 0.19, 0.08, 0.12, 8.7);
  col *= (smoothstep(-0.02, 0.22, uv.y)*0.6 + 0.4) * strength;
  col = col/(1.0 + col*0.42);                              /* keeps highlights soft instead of burnt white */
  col += (hash(gl_FragCoord.xy + fract(time)) - 0.5)/255.0;  /* removes colour bands */
  gl_FragColor = vec4(max(col, 0.0), 1.0);
}`;

type Gpu = { canvas: HTMLCanvasElement; gl: WebGLRenderingContext; u: Record<'res' | 'time' | 'wave' | 'strength' | 'a' | 'b' | 'c', WebGLUniformLocation | null>; lost: boolean };
let gpu: Gpu | null | undefined;

function makeGpu(): Gpu | null {
  try {
    const canvas = document.createElement('canvas');
    const gl = canvas.getContext('webgl', { antialias: false, depth: false, stencil: false, powerPreference: 'low-power' });
    if (!gl) return null;
    const shader = (type: number, source: string) => { const s = gl.createShader(type)!; gl.shaderSource(s, source); gl.compileShader(s); return gl.getShaderParameter(s, gl.COMPILE_STATUS) ? s : null; };
    const vs = shader(gl.VERTEX_SHADER, VERTEX), fs = shader(gl.FRAGMENT_SHADER, FRAGMENT);
    const program = gl.createProgram();
    if (!vs || !fs || !program) return null;
    gl.attachShader(program, vs); gl.attachShader(program, fs); gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) return null;
    gl.useProgram(program);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    const p = gl.getAttribLocation(program, 'p');
    gl.enableVertexAttribArray(p); gl.vertexAttribPointer(p, 2, gl.FLOAT, false, 0, 0);
    const at = (n: string) => gl.getUniformLocation(program, n);
    const made: Gpu = { canvas, gl, lost: false, u: { res: at('res'), time: at('time'), wave: at('wave'), strength: at('strength'), a: at('a'), b: at('b'), c: at('c') } };
    canvas.addEventListener('webglcontextlost', () => { made.lost = true; });
    return made;
  } catch { return null; }
}

/** Builds the graphics program ahead of time, so the first mode change does not wait for it. */
export function warmUp() { if (gpu === undefined) gpu = makeGpu(); }

function aurora(g: CanvasRenderingContext2D, W: number, H: number, P: Palette, time: number, strength: number) {
  if (strength <= 0.004) return;
  warmUp();
  g.save(); g.globalCompositeOperation = 'lighter';
  if (gpu && !gpu.lost) {
    const w = Math.round(Math.min(W * 0.75, 640)), h = Math.max(1, Math.round((H * w) / W));
    const { gl, canvas, u } = gpu;
    if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; gl.viewport(0, 0, w, h); }
    const col = (x: WebGLUniformLocation | null, hex: string) => { const [r, gg, b] = channels(hex); gl.uniform3f(x, r / 255, gg / 255, b / 255); };
    gl.uniform2f(u.res, w, h); gl.uniform1f(u.time, time % 120); gl.uniform1f(u.wave, P.wave); gl.uniform1f(u.strength, strength);
    col(u.a, P.a); col(u.b, P.b); col(u.c, P.c);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    g.drawImage(canvas, 0, 0, W, H);
  } else {
    // Without WebGL: three soft bands of light.
    [[P.a, 0.3, -0.13, 1], [P.b, 0.37, -0.17, 4.3], [P.c, 0.19, 0.08, 8.7]].forEach(([colour, base, slope, seed]) => {
      const step = Math.ceil(Math.max(6, W / 60));   // whole pixels and no overlap, or seams show as stripes
      for (let x = 0; x < W; x += step) {
        const y = H * ((base as number) + (slope as number) * (x / W - 0.5) + P.wave * 0.045 * Math.sin((x / W) * 6 + time * 0.55 + (seed as number)));
        const top = y - H * 0.16, gr = g.createLinearGradient(0, top, 0, y + 8);
        gr.addColorStop(0, rgba(colour as string, 0)); gr.addColorStop(0.85, rgba(colour as string, 0.2 * strength)); gr.addColorStop(1, rgba(colour as string, 0));
        g.fillStyle = gr; g.fillRect(x, top, step, y + 8 - top);
      }
    });
  }
  g.restore();
}

/* ---------- stars, constellations, hexagon light ---------- */
type Star = { x: number; y: number; r: number; phase: number; near: number };
const STARS: Star[] = (() => {
  let s = 7; const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647;
  return Array.from({ length: 140 }, (_, i) => ({ x: rnd(), y: rnd(), r: i < 112 ? 0.4 + rnd() * 0.5 : 0.95 + rnd() * 0.7, phase: rnd() * 6.28, near: i < 112 ? 0.4 : 1 }));
})();
const SHAPES: [number, number][][] = [
  [[0.12, 0.19], [0.24, 0.15], [0.34, 0.18], [0.38, 0.25], [0.28, 0.27]],
  [[0.67, 0.12], [0.78, 0.16], [0.9, 0.14], [0.87, 0.22]],
  [[0.6, 0.76], [0.72, 0.71], [0.82, 0.75], [0.91, 0.82], [0.75, 0.85]],
];

function glow(g: CanvasRenderingContext2D, colour: string, x: number, y: number, r: number, a: number) {
  if (a <= 0.004 || r <= 0) return;
  const gr = g.createRadialGradient(x, y, 0, x, y, r);
  gr.addColorStop(0, rgba(colour, a)); gr.addColorStop(1, rgba(colour, 0));
  g.fillStyle = gr; g.fillRect(x - r, y - r, r * 2, r * 2);
}

function stars(g: CanvasRenderingContext2D, W: number, H: number, P: Palette, time: number, s: number) {
  if (s <= 0.004) return;
  const count = Math.min(STARS.length, Math.round((W * H) / 3200));
  for (let i = 0; i < count; i++) {
    const q = STARS[(i * 37) % STARS.length];
    const x = q.x * W + Math.sin(time * 0.12 + q.phase) * 4 * q.near, y = q.y * H + Math.cos(time * 0.1 + q.phase) * 3 * q.near;
    const a = (0.2 + 0.32 * q.near + 0.14 * Math.sin(time * 1.4 + q.phase)) * s;
    g.fillStyle = rgba(P.star, a); g.beginPath(); g.arc(x, y, q.r, 0, 6.2832); g.fill();
    if (q.r > 1.45) { g.strokeStyle = rgba(P.star, a * 0.35); g.lineWidth = 0.6; g.beginPath(); g.moveTo(x - q.r * 4, y); g.lineTo(x + q.r * 4, y); g.moveTo(x, y - q.r * 4); g.lineTo(x, y + q.r * 4); g.stroke(); }
  }
}

function constellations(g: CanvasRenderingContext2D, W: number, H: number, P: Palette, time: number, drawn: number, s: number) {
  if (s <= 0.004 || drawn <= 0) return;
  g.lineWidth = 0.7;
  SHAPES.forEach((shape, n) => {
    const d = clamp(drawn * 1.4 - n * 0.2), dx = Math.sin(time * 0.4 + n) * 3, dy = Math.cos(time * 0.3 + n) * 3, total = shape.length - 1;
    const pt = (i: number) => [shape[i][0] * W + dx, shape[i][1] * H + dy];
    g.strokeStyle = rgba(P.b, 0.34 * s); g.beginPath(); g.moveTo(pt(0)[0], pt(0)[1]);
    for (let i = 1; i <= total; i++) {
      const f = clamp(d * total - (i - 1));
      if (f <= 0) break;
      const [x0, y0] = pt(i - 1), [x1, y1] = pt(i);
      g.lineTo(x0 + (x1 - x0) * f, y0 + (y1 - y0) * f);
    }
    g.stroke();
    for (let i = 0; i <= total; i++) if (i / total <= d) {
      const [x, y] = pt(i);
      glow(g, P.b, x, y, 7, 0.45 * s);
      g.fillStyle = rgba(P.star, 0.85 * s); g.beginPath(); g.arc(x, y, 1.4, 0, 6.2832); g.fill();
    }
  });
}

function hexagon(g: CanvasRenderingContext2D, colour: string, x: number, y: number, r: number, a: number, turn: number) {
  if (a <= 0.004) return;
  g.strokeStyle = rgba(colour, a); g.lineWidth = 0.8; g.beginPath();
  for (let i = 0; i <= 6; i++) { const q = turn + (i * Math.PI) / 3, px = x + Math.cos(q) * r, py = y + Math.sin(q) * r; if (i) g.lineTo(px, py); else g.moveTo(px, py); }
  g.stroke();
}

function vignette(g: CanvasRenderingContext2D, W: number, H: number, a: number) {
  const gr = g.createRadialGradient(W / 2, H * 0.45, Math.min(W, H) * 0.3, W / 2, H * 0.5, Math.max(W, H) * 0.75);
  gr.addColorStop(0, 'rgba(0,0,0,0)'); gr.addColorStop(1, `rgba(0,0,0,${(0.5 * a).toFixed(3)})`);
  g.fillStyle = gr; g.fillRect(0, 0, W, H);
}

/* ---------- what makes each mode its own ---------- */
function motif(g: CanvasRenderingContext2D, W: number, H: number, P: Palette, p: number, time: number, s: number) {
  if (s <= 0.004) return;
  const k = Math.min(W / 390, H / 700, 1.8), cx = W / 2, cy = H * 0.46;
  if (P.motif === 'user') { constellations(g, W, H, P, time, clamp(p * 1.5), Math.min(1, s * 1.6)); glow(g, P.a, cx, cy, 230 * k, 0.16 * s); }
  if (P.motif === 'investor') {   // measured: hairlines, instrument arcs with tick marks, one pass of platinum light
    g.lineWidth = 0.6;
    for (let i = 0; i < 7; i++) { const y = H * (0.11 + i * 0.128), len = W * ease(p * 1.8 - i * 0.08); g.strokeStyle = rgba(P.c, 0.2 * s); g.beginPath(); g.moveTo((W - len) / 2, y); g.lineTo((W + len) / 2, y); g.stroke(); }
    [100, 138, 176].forEach((r, i) => { g.strokeStyle = rgba(i ? P.b : P.c, (0.44 - i * 0.1) * s); g.beginPath(); g.arc(cx, cy, r * k, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * ease(p * 1.5 - i * 0.12)); g.stroke(); });
    for (let i = 0; i < 60; i++) { const q = -Math.PI / 2 + (i / 60) * Math.PI * 2; if (i / 60 > ease(p * 1.5 - 0.1)) break; const r0 = 184 * k, r1 = r0 + (i % 5 ? 4 : 9) * k;
      g.strokeStyle = rgba(P.c, (i % 5 ? 0.18 : 0.4) * s); g.beginPath(); g.moveTo(cx + Math.cos(q) * r0, cy + Math.sin(q) * r0); g.lineTo(cx + Math.cos(q) * r1, cy + Math.sin(q) * r1); g.stroke(); }
    const x = -60 + (W + 120) * ease(p), gr = g.createLinearGradient(x - 70, 0, x + 70, 0);
    gr.addColorStop(0, rgba(P.c, 0)); gr.addColorStop(0.5, rgba(P.c, 0.11 * s)); gr.addColorStop(1, rgba(P.c, 0));
    g.fillStyle = gr; g.fillRect(x - 70, 0, 140, H);
    glow(g, P.b, cx, cy, 210 * k, 0.13 * s);
  }
  if (P.motif === 'founder') {    // rising light and orbits
    glow(g, P.a, cx, cy + 40, 270 * k, 0.3 * s);
    ([[122, 45, -0.45], [170, 63, 0.35], [218, 82, -0.15]] as const).forEach(([rx, ry, turn], i) => {
      const grow = (0.55 + 0.45 * ease(p * 1.3 - i * 0.1)) * k, rot = turn + p * 0.25;
      g.strokeStyle = rgba(i === 1 ? P.c : P.b, (0.36 - i * 0.07) * s); g.lineWidth = 0.8; g.beginPath(); g.ellipse(cx, cy, rx * grow, ry * grow, rot, 0, 6.2832); g.stroke();
      for (let tail = 0; tail < 6; tail++) {
        const q = p * 3 + i * 2.1 - tail * 0.07, ex = Math.cos(q) * rx * grow, ey = Math.sin(q) * ry * grow;
        glow(g, P.c, cx + ex * Math.cos(rot) - ey * Math.sin(rot), cy + ex * Math.sin(rot) + ey * Math.cos(rot), 9 - tail, (0.9 - tail * 0.14) * s);
      }
    });
    for (let i = 0; i < 16; i++) glow(g, i % 3 ? P.b : P.c, (i * 0.247 * W) % W, H * 0.95 - ((p * 1.1 + i / 16) % 1) * H * 0.6, 5, 0.55 * s);
  }
}

/* ---------- the DEDRO mark ---------- */
let markLayer: HTMLCanvasElement | null = null, mirrorLayer: HTMLCanvasElement | null = null;

/** The mark with a band of refracted light passing over it (`sweep` 0 to 1) and, if asked, its reflection. */
function drawMark(g: CanvasRenderingContext2D, logo: HTMLImageElement | null, cx: number, cy: number, size: number, alpha: number, sweep: number, reflect: boolean) {
  if (alpha <= 0.004 || !logo || !logo.complete || !logo.naturalWidth) return;
  markLayer ??= document.createElement('canvas'); mirrorLayer ??= document.createElement('canvas');
  if (markLayer.width !== 256) markLayer.width = markLayer.height = mirrorLayer.width = mirrorLayer.height = 256;   // reused, not rebuilt each frame
  const m = markLayer.getContext('2d')!, r = mirrorLayer.getContext('2d')!;
  for (const c of [m, r]) { c.globalCompositeOperation = 'source-over'; c.clearRect(0, 0, 256, 256); }
  m.drawImage(logo, 0, 0, 256, 256);
  if (sweep > 0 && sweep < 1) {
    m.globalCompositeOperation = 'source-atop';
    const x = -120 + sweep * 500, gr = m.createLinearGradient(x - 70, 0, x + 70, 60);
    gr.addColorStop(0, 'rgba(255,255,255,0)'); gr.addColorStop(0.42, 'rgba(255,255,255,0.85)'); gr.addColorStop(0.58, 'rgba(32,209,255,0.75)'); gr.addColorStop(0.74, 'rgba(165,138,255,0.35)'); gr.addColorStop(1, 'rgba(32,209,255,0)');
    m.fillStyle = gr; m.fillRect(0, 0, 256, 256);
  }
  g.save(); g.globalAlpha = alpha;
  g.drawImage(markLayer, cx - size / 2, cy - size / 2, size, size);
  if (reflect) {   // fades away with distance
    r.translate(0, 256); r.scale(1, -1); r.drawImage(markLayer, 0, 0); r.setTransform(1, 0, 0, 1, 0, 0);
    r.globalCompositeOperation = 'destination-in';
    const fade = r.createLinearGradient(0, 0, 0, 150); fade.addColorStop(0, 'rgba(0,0,0,0.16)'); fade.addColorStop(1, 'rgba(0,0,0,0)');
    r.fillStyle = fade; r.fillRect(0, 0, 256, 256);
    g.drawImage(mirrorLayer, cx - size / 2, cy + size / 2 + 3, size, size);
  }
  g.restore();
}

/** A thin streak of light across the screen, through the mark. */
function streak(g: CanvasRenderingContext2D, W: number, P: Palette, cx: number, cy: number, mark: number, flare: number) {
  if (flare <= 0) return;
  const gr = g.createLinearGradient(0, 0, W, 0);
  gr.addColorStop(0, rgba(P.b, 0)); gr.addColorStop(0.5, `rgba(190,236,255,${(0.6 * flare).toFixed(3)})`); gr.addColorStop(1, rgba(P.a, 0));
  g.fillStyle = gr; g.fillRect(0, cy - 0.6, W, 1.2);
  g.save(); g.translate(cx, cy); g.scale(1, 0.09); glow(g, '#BEECFF', 0, 0, mark * 2.4, 0.45 * flare); g.restore();
}

const WORD = 'DEDRO';
/** The name in spaced letters that arrive one after another. `at(i)` says how far letter i has come (0 to 1). */
function drawWord(g: CanvasRenderingContext2D, colour: string, cx: number, y: number, at: (i: number) => number, alpha: number) {
  g.save();
  g.font = '700 22px ui-monospace, Menlo, Consolas, monospace'; g.textBaseline = 'middle'; g.textAlign = 'left';
  const gap = 11, wide = g.measureText('D').width, total = WORD.length * wide + (WORD.length - 1) * gap;
  for (let i = 0; i < WORD.length; i++) {
    const v = at(i); if (v <= 0) continue;
    g.fillStyle = rgba('#FFFFFF', v * alpha); g.shadowColor = rgba(colour, v * alpha); g.shadowBlur = 16;
    g.fillText(WORD[i], cx - total / 2 + i * (wide + gap), y + (1 - v) * 9);
  }
  g.restore();
}

/** Where the mark and name stand during a mode change. */
export const switchCentre = (H: number) => H * 0.46;
const SWITCH_MARK = 76;
function hero(g: CanvasRenderingContext2D, W: number, H: number, P: Palette, t: number, logo: HTMLImageElement | null) {
  const cx = W / 2, cy = switchCentre(H), show = 1 - seg(t, SWITCH_EXIT_MS, SWITCH_MS - 50);
  if (show <= 0) return;
  g.save();
  g.translate(cx, cy + 16); g.scale(1, 1.15); glow(g, P.bg, 0, 0, 120, 0.85 * show); g.restore();   // calm dark behind the name
  glow(g, P.b, cx, cy, SWITCH_MARK * 1.3, (0.2 * seg(t, 100, 700) + 0.1 * seg(t, 1200, 2200)) * show);
  for (let i = 0; i < 3; i++) {
    const ring = clamp((t - 350 - i * 420) / 1500);
    if (ring > 0 && ring < 1) hexagon(g, P.b, cx, cy, SWITCH_MARK * 0.55 + ring * SWITCH_MARK * 1.6, 0.4 * (1 - ring) * show, ring * 0.4);
  }
  streak(g, W, P, cx, cy, SWITCH_MARK, seg(t, 300, 800) * (1 - seg(t, 1100, 1800)));
  glow(g, '#E6F6FF', cx, cy, SWITCH_MARK * 0.4, seg(t, 0, 250) * (1 - seg(t, 300, 900)) * 0.9);
  const a = seg(t, 200, 900);
  drawMark(g, logo, cx, cy, SWITCH_MARK * (0.86 + 0.14 * a + 0.05 * seg(t, SWITCH_EXIT_MS, SWITCH_MS)), a * show, (t - 700) / 900, false);
  drawWord(g, P.b, cx, cy + 66, (i) => seg(t, 850 + i * 100, 1250 + i * 100), show);
}

/** The finished mark and name, for "reduce motion": no movement. */
export function drawStillSwitch(g: CanvasRenderingContext2D, W: number, H: number, P: Palette, logo: HTMLImageElement | null) {
  g.clearRect(0, 0, W, H);
  g.fillStyle = rgba(P.bg, 0.94); g.fillRect(0, 0, W, H);
  const cx = W / 2, cy = switchCentre(H);
  glow(g, P.b, cx, cy, SWITCH_MARK * 1.3, 0.2);
  drawMark(g, logo, cx, cy, SWITCH_MARK, 1, 0, false);
  drawWord(g, P.b, cx, cy + 66, () => 1, 1);
}

/* ---------- the opening ---------- */
export type Opening = { t: number; time: number; out: number; W: number; H: number; cx: number; cy: number; mark: number; logo: HTMLImageElement | null };

/** One frame of the opening. `t` runs along the story (and may be held); `time` keeps the light moving while it is. */
export function drawOpening(g: CanvasRenderingContext2D, o: Opening) {
  const { t, time, out, W, H, cx, cy, mark, logo } = o, P = PALETTES.opening;
  g.save(); g.clearRect(0, 0, W, H); g.globalAlpha = out;
  g.fillStyle = P.bg; g.fillRect(0, 0, W, H);
  stars(g, W, H, P, time, seg(t, 0, 900) * out);
  glow(g, P.a, cx, cy, Math.max(W * 0.8, 300), 0.1 * seg(t, 100, 1000) + 0.08 * seg(t, 900, 1800));
  aurora(g, W, H, P, time + 3, seg(t, 650, 1900) * out);
  g.globalAlpha = out; vignette(g, W, H, seg(t, 0, 900));
  constellations(g, W, H, P, time, seg(t, 1000, 2300), 1);
  for (let i = 0; i < 3; i++) { const p = clamp((t - 1200 - i * 260) / 1500); if (p > 0 && p < 1) hexagon(g, P.b, cx, cy, mark * 0.58 + p * mark * 1.7, 0.3 * (1 - p), p * 0.35); }
  // refraction: a thin streak of light through the mark, and a point of light where it appears
  streak(g, W, P, cx, cy, mark, seg(t, 1150, 1600) * (1 - seg(t, 1900, 2500)));
  glow(g, '#E6F6FF', cx, cy, mark * 0.36, seg(t, 650, 900) * (1 - seg(t, 900, 1400)) * 0.9);
  const a = seg(t, 850, 1500), size = mark * (0.9 + 0.1 * a + 0.04 * (1 - out));
  glow(g, P.b, cx, cy, mark * 1.2, 0.22 * a);
  drawMark(g, logo, cx, cy, size, a * out, (t - 1300) / 800, true);
  g.restore();
}

/* ---------- a change of mode ---------- */
/** One frame of a mode change. Returns the veil, so an interrupted change can carry on from it. */
export function drawSwitch(g: CanvasRenderingContext2D, W: number, H: number, P: Palette, t: number, from: number, logo: HTMLImageElement | null): number {
  const veil = veilAt(t, from), s = switchLight(t), p = t / SWITCH_MS, time = 2 + t / 1000 + (P.motif === 'founder' ? 2 : P.motif === 'investor' ? 4 : 0);
  g.clearRect(0, 0, W, H);
  g.fillStyle = rgba(P.bg, 0.92 * veil); g.fillRect(0, 0, W, H);
  aurora(g, W, H, P, time, s * (P.motif === 'investor' ? 0.6 : 0.85));
  stars(g, W, H, P, time, s);
  motif(g, W, H, P, p, time, s);
  hero(g, W, H, P, t, logo);
  return veil;
}
