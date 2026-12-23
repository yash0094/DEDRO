/**
 * The cinematic stage (website only): layers that are painted once and then only moved and faded.
 * Moving and fading is done by the browser's graphics side, so it stays smooth on an ordinary phone even while
 * the app is busy building the next screen. Nothing here redraws frame by frame.
 */
import { aurora, constellations, glow, hexagon, motif, rgba, stars, vignette, type Palette } from './cinema';

export type Kind = 'opening' | 'switch';
export type Spot = { kind: Kind; P: Palette; W: number; H: number; cx: number; cy: number };
type Painted = { lightA: HTMLCanvasElement; lightB: HTMLCanvasElement; sky: HTMLCanvasElement; shapes: HTMLCanvasElement; ring: HTMLCanvasElement };

export const MARK = 76;
const cache = new Map<string, Painted>();

function paper(w: number, h: number, scale: number) {
  const c = document.createElement('canvas');
  c.width = Math.round(w * scale); c.height = Math.round(h * scale);
  c.style.cssText = 'position:absolute;left:0;top:0;width:100%;height:100%';
  const g = c.getContext('2d');
  g?.setTransform(scale, 0, 0, scale, 0, 0);
  return { c, g };
}

/** Paints the pictures for one look, or hands back the ones painted before. */
export function prepare({ kind, P, W, H, cx, cy }: Spot): Painted {
  const key = [kind, P.motif, P.a, P.b, P.c, W, H, Math.round(cx), Math.round(cy)].join('|');
  const have = cache.get(key);
  if (have) return have;
  const sharp = Math.min(window.devicePixelRatio || 1, 1.5);
  const strength = P.motif === 'investor' ? 0.6 : 0.9;
  const lightA = paper(W, H, 0.75), lightB = paper(W, H, 0.75), sky = paper(W, H, sharp), shapes = paper(W, H, sharp), ring = paper(200, 200, sharp);
  if (lightA.g) aurora(lightA.g, W, H, P, 3, strength);
  if (lightB.g) aurora(lightB.g, W, H, P, 11, strength * 0.7);
  if (sky.g) { vignette(sky.g, W, H, 1); stars(sky.g, W, H, P, 2, 1); }
  const g = shapes.g;
  if (g) {
    if (kind === 'opening') constellations(g, W, H, P, 2, 1, 1);
    else {
      // motif() is centred on 46% of the height, which is where the mark stands during a mode change.
      motif(g, W, H, P, 0.85, 2, 1);
      glow(g, P.b, cx, cy, MARK * 1.3, 0.22);
    }
  }
  if (ring.g) hexagon(ring.g, P.b, 100, 100, 96, 0.9, 0);
  const made = { lightA: lightA.c, lightB: lightB.c, sky: sky.c, shapes: shapes.c, ring: ring.c };
  if (cache.size > 6) cache.clear();   // another screen size or theme: start again
  cache.set(key, made);
  return made;
}

const box = (css: string, ...children: Node[]) => {
  const d = document.createElement('div');
  d.style.cssText = `position:absolute;pointer-events:none;${css}`;
  d.append(...children);
  return d;
};

/** Builds the stage and starts its movement. With `still`, everything is shown where it would end, without moving. */
export function buildStage(spot: Spot, markSrc: string, still: boolean): HTMLDivElement {
  const { kind, P, W, cx, cy } = spot, open = kind === 'opening';
  const art = prepare(spot);

  const move = (el: HTMLElement, frames: Keyframe[], delay: number, duration: number, easing = 'cubic-bezier(.4,0,.2,1)') => {
    el.getAnimations?.().forEach((x) => x.cancel());   // painted pictures are used again, so earlier movement is cleared
    if (still || typeof el.animate !== 'function') { const last = frames[frames.length - 1]; if (last.opacity !== undefined) el.style.opacity = String(last.opacity); if (last.transform !== undefined) el.style.transform = String(last.transform); return; }
    el.animate(frames, { delay, duration, easing, fill: 'both' });
  };
  const at = (w: number, h: number, extra = '', y = cy) => `left:${cx - w / 2}px;top:${y - h / 2}px;width:${w}px;height:${h}px;${extra}`;
  const round = (colour: string, a: number) => `background:radial-gradient(closest-side, ${rgba(colour, a)}, ${rgba(colour, 0)});`;

  const root = box(`inset:0;overflow:hidden;background:${P.bg}`);

  const deep = box(at(Math.max(W * 1.6, 600), Math.max(W * 1.6, 600), round(P.a, 0.18)));
  move(deep, [{ opacity: 0 }, { opacity: 1 }], open ? 100 : 0, open ? 1500 : 500);

  const lightA = box('left:-10%;top:0;width:120%;height:100%;will-change:transform,opacity;transform-origin:50% 0', art.lightA);
  const lightB = box('left:-10%;top:0;width:120%;height:100%;will-change:transform,opacity;transform-origin:50% 0', art.lightB);
  move(lightA, [{ opacity: 0 }, { opacity: 1 }], open ? 650 : 0, open ? 1200 : 700);
  move(art.lightA, [{ transform: 'translateX(-5%) scaleY(1)' }, { transform: 'translateX(3%) scaleY(1.07)' }], 0, 3400, 'linear');
  move(lightB, [{ opacity: 0 }, { opacity: 0.85, offset: 0.55 }, { opacity: 0.4 }], open ? 650 : 0, open ? 2350 : 3000, 'linear');
  move(art.lightB, [{ transform: 'translateX(5%) scaleY(1.08)' }, { transform: 'translateX(-5%) scaleY(1)' }], 0, 3400, 'linear');

  const sky = box('inset:0', art.sky);
  move(sky, [{ opacity: 0, transform: 'scale(1.08)' }, { opacity: 1, transform: 'scale(1)' }], 0, open ? 1800 : 1400);

  const shapes = box(`inset:0;transform-origin:${cx}px ${cy}px;will-change:transform,opacity`, art.shapes);
  const from = P.motif === 'founder' ? 'rotate(-12deg) scale(.8)' : P.motif === 'investor' ? 'rotate(-7deg) scale(.86)' : 'scale(.94)';
  const to = P.motif === 'founder' ? 'rotate(7deg) scale(1)' : 'rotate(0deg) scale(1)';
  move(shapes, [{ opacity: 0 }, { opacity: 1 }], open ? 1000 : 150, open ? 1100 : 900);
  root.append(deep, lightA, lightB, sky);
  if (open) root.append(shapes);
  else {   // a mode change also turns its shapes, each mode in its own way
    // the broad light behind them does not turn, so it never shows an edge
    const [colour, strength, radius, drop] = P.motif === 'founder' ? [P.a, 0.3, 270, 40] as const : P.motif === 'investor' ? [P.b, 0.13, 210, 0] as const : [P.a, 0.16, 230, 0] as const;
    const wash = box(at(radius * 2, radius * 2, round(colour, strength), cy + drop));
    move(wash, [{ opacity: 0 }, { opacity: 1 }], 150, 900);
    root.append(wash);
    const turn = box(`inset:0;transform-origin:${cx}px ${cy}px;will-change:transform`, shapes);
    move(turn, [{ transform: from }, { transform: to }], 0, 3000, 'ease-out');
    root.append(turn);
  }

  if (P.motif === 'investor') {   // one pass of platinum light
    const pass = box(`left:0;top:0;width:140px;height:100%;background:linear-gradient(90deg, ${rgba(P.c, 0)}, ${rgba(P.c, 0.12)}, ${rgba(P.c, 0)});will-change:transform`);
    move(pass, [{ transform: 'translateX(-160px)' }, { transform: `translateX(${W + 20}px)` }], 200, 2400, 'ease-in-out');
    root.append(pass);
  }

  if (!open) {   // calm dark behind the mark and the name
    const calm = box(at(240, 280, round(P.bg, 0.85), cy + 18));
    move(calm, [{ opacity: 0 }, { opacity: 1 }], 0, 300);
    root.append(calm);
  }
  const halo = box(at(MARK * 2.8, MARK * 2.8, round(P.b, 0.3)));
  move(halo, [{ opacity: 0 }, { opacity: 1 }], open ? 850 : 100, 900);
  root.append(halo);

  for (let i = 0; i < 3; i++) {
    const ring = box(at(200, 200, 'opacity:0;will-change:transform,opacity'));
    const copy = document.createElement('canvas'); copy.width = art.ring.width; copy.height = art.ring.height; copy.style.cssText = 'width:100%;height:100%';
    copy.getContext('2d')?.drawImage(art.ring, 0, 0);
    ring.append(copy);
    move(ring, [{ opacity: 0.5, transform: 'scale(.44) rotate(0deg)' }, { opacity: 0, transform: 'scale(1.7) rotate(24deg)' }], (open ? 1200 : 350) + i * (open ? 260 : 420), 1500, 'ease-out');
    root.append(ring);
  }

  const streak = box(`left:0;top:${cy - 0.6}px;width:100%;height:1.2px;opacity:0;background:linear-gradient(90deg, ${rgba(P.b, 0)}, rgba(190,236,255,.65), ${rgba(P.a, 0)})`);
  const flare = box(at(MARK * 4.8, MARK * 0.44, 'opacity:0;background:radial-gradient(closest-side, rgba(190,236,255,.45), rgba(190,236,255,0))'));
  for (const el of [streak, flare]) { move(el, [{ opacity: 0, transform: 'scaleX(.2)' }, { opacity: 1, transform: 'scaleX(1)', offset: 0.4 }, { opacity: 0, transform: 'scaleX(1.1)' }], open ? 1150 : 300, open ? 1350 : 1500); root.append(el); }
  const flash = box(at(MARK * 0.8, MARK * 0.8, 'opacity:0;background:radial-gradient(closest-side, rgba(230,246,255,.95), rgba(230,246,255,0))'));
  move(flash, [{ opacity: 0 }, { opacity: 0.9, offset: 0.3 }, { opacity: 0 }], open ? 650 : 0, open ? 750 : 900);
  root.append(flash);

  // the DEDRO mark, with a band of refracted light passing over it
  const picture = () => { const img = document.createElement('img'); img.src = markSrc; img.alt = ''; img.style.cssText = 'display:block;width:100%;height:100%'; return img; };
  const band = box('top:0;bottom:0;left:0;width:100%;transform:translateX(-110%);background:linear-gradient(105deg, rgba(255,255,255,0) 22%, rgba(255,255,255,.85) 45%, rgba(32,209,255,.75) 57%, rgba(165,138,255,.35) 69%, rgba(32,209,255,0) 84%)');
  const mask = `url("${markSrc}") center / contain no-repeat`;
  const lit = box('inset:0;overflow:hidden', band);
  lit.style.setProperty('-webkit-mask', mask); lit.style.setProperty('mask', mask);
  const mark = box(at(MARK, MARK, 'will-change:transform,opacity'), picture(), lit);
  move(mark, [{ opacity: 0, transform: 'scale(.86)' }, { opacity: 1, transform: 'scale(1)' }], open ? 850 : 200, open ? 650 : 700);
  move(band, [{ transform: 'translateX(-110%)' }, { transform: 'translateX(110%)' }], open ? 1300 : 700, 900);
  root.append(mark);

  if (open) {
    const mirror = box(at(MARK, MARK, 'transform:scaleY(-1)', cy + MARK + 3), picture());
    const fade = 'linear-gradient(to top, #000 0%, rgba(0,0,0,0) 62%)';
    mirror.style.setProperty('-webkit-mask-image', fade); mirror.style.setProperty('mask-image', fade);
    move(mirror, [{ opacity: 0 }, { opacity: 0.16 }], 850, 650);
    root.append(mirror);
  } else {
    // the name, one letter after another
    const name = box(`left:0;width:100%;top:${cy + 52}px;text-align:center;padding-left:11px;box-sizing:border-box;color:#FFFFFF;font:700 22px/28px ui-monospace, Menlo, Consolas, monospace;letter-spacing:11px;white-space:nowrap`);
    name.dataset.dedroMono = '1';
    'DEDRO'.split('').forEach((ch, i) => {
      const letter = document.createElement('span');
      letter.textContent = ch;
      letter.style.cssText = `display:inline-block;opacity:0;text-shadow:0 0 14px ${P.b}`;
      move(letter, [{ opacity: 0, transform: 'translateY(9px)' }, { opacity: 1, transform: 'translateY(0px)' }], 850 + i * 100, 400);
      name.append(letter);
    });
    root.append(name);
  }
  return root;
}
