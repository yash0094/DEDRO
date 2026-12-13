// DEDRO brand: bright amethyst purple on black-violet, with crisp white. Text follows Apple's type scale.
export const c = {
  obsidian: '#150B2E',
  surface: '#241747',
  surface2: '#33225F',
  line: '#4B3787',
  amethyst: '#8B5CFF',
  amethystBright: '#C4A6FF',
  amethystDeep: '#4C2A9A',
  white: '#FFFFFF',
  ink: '#FFFFFF',
  muted: '#C3BAE0',
  gain: '#4ADE9B',
  loss: '#FF7A8C',
};

export const r = { sm: 10, md: 16, lg: 22, pill: 999 };
export const s = (n: number) => n * 3.7;

/**
 * Apple Human Interface Guidelines type scale (sizes, line heights, weights).
 * iPhones and Macs draw it in Apple's own San Francisco font automatically (system font).
 * Android uses its system font with the same sizes and weights (Apple's font cannot be bundled).
 */
export const t = {
  largeTitle: { fontSize: 31.5, lineHeight: 37.5, fontWeight: '700' as const, letterSpacing: 0.37 },
  title1: { fontSize: 26, lineHeight: 31.5, fontWeight: '700' as const, letterSpacing: 0.36 },
  title2: { fontSize: 20, lineHeight: 26, fontWeight: '700' as const, letterSpacing: 0.35 },
  title3: { fontSize: 18.5, lineHeight: 23, fontWeight: '600' as const, letterSpacing: 0.38 },
  headline: { fontSize: 15.5, lineHeight: 20, fontWeight: '600' as const, letterSpacing: -0.41 },
  body: { fontSize: 15.5, lineHeight: 20, fontWeight: '400' as const, letterSpacing: -0.41 },
  callout: { fontSize: 14.5, lineHeight: 19.5, fontWeight: '400' as const, letterSpacing: -0.32 },
  subhead: { fontSize: 14, lineHeight: 18.5, fontWeight: '400' as const, letterSpacing: -0.24 },
  footnote: { fontSize: 12, lineHeight: 16.5, fontWeight: '400' as const, letterSpacing: -0.08 },
  caption1: { fontSize: 11, lineHeight: 14.5, fontWeight: '400' as const, letterSpacing: 0 },
  caption2: { fontSize: 10, lineHeight: 12, fontWeight: '400' as const, letterSpacing: 0.07 },
};

export const type = {
  brand: { fontSize: 18.5, fontWeight: '700' as const, letterSpacing: 3, color: c.ink },
  title: { ...t.title2, color: c.ink },
  body: { ...t.subhead, color: c.ink },
  small: { ...t.footnote, color: c.muted },
};

// Space every scroll view leaves for the floating bottom bar.
export const NAV_CLEARANCE = 84;
