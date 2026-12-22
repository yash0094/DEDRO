import { createElement, useEffect, useRef } from 'react';
import { Platform, View } from 'react-native';
import { motion } from '../lib/prefs';
import { drawSky, makeSky } from '../lib/universeSky';
import type { Universe } from '../lib/universes';
import { r } from '../theme';

/** A window into one universe (website only). `live` moves it; otherwise one still frame is drawn. */
export function UniversePreview({ universe, height = 96, live = false }: { universe: Universe; height?: number; live?: boolean }) {
  const ref = useRef<HTMLCanvasElement | null>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const g = el.getContext('2d');
    if (!g) return;
    const sky = makeSky(universe, 0.7);
    const paint = (t: number) => {
      const w = el.clientWidth || 300, h = height, scale = Math.min(window.devicePixelRatio || 1, 1.5);
      if (el.width !== Math.round(w * scale)) { el.width = Math.round(w * scale); el.height = Math.round(h * scale); }
      g.setTransform(scale, 0, 0, scale, 0, 0);
      drawSky(g, sky, w, h, t);
    };
    let frame = 0, last = 0;
    const moving = live && !motion.reduced && !window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    if (!moving) { const id = window.setTimeout(() => paint(40), 0); return () => window.clearTimeout(id); }
    const tick = (now: number) => { frame = window.requestAnimationFrame(tick); if (now - last > 40) { last = now; paint(40 + now / 1000); } };
    frame = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(frame);
  }, [universe, height, live]);
  if (Platform.OS !== 'web') return null;
  return (
    <View style={{ height, borderRadius: r.md, overflow: 'hidden' }} accessibilityElementsHidden>
      {createElement('canvas', { ref, style: { width: '100%', height: '100%', display: 'block' }, 'aria-hidden': true })}
    </View>
  );
}
