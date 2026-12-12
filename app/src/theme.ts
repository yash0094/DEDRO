// DEDRO brand: bright amethyst purple on black-violet, with crisp white. Text follows Apple's type scale.
export const c = {
  obsidian: '#120E1F',
  surface: '#1D1730',
  surface2: '#272040',
  line: '#3A3158',
  amethyst: '#7F52F5',
  amethystBright: '#B794FF',
  amethystDeep: '#4C2A9A',
  white: '#FFFFFF',
  ink: '#FFFFFF',
  muted: '#B8B0CC',
  gain: '#4ADE9B',
  loss: '#FF7A8C',
};

export const r = { sm: 10, md: 16, lg: 22, pill: 999 };
export const s = (n: number) => n * 4;

/**
 * Apple Human Interface Guidelines type scale (sizes, line heights, weights).
 * iPhones and Macs draw it in Apple's own San Francisco font automatically (system font).
 * Android uses its system font with the same sizes and weights (Apple's font cannot be bundled).
 */
export const t = {
  largeTitle: { fontSize: 34, lineHeight: 41, fontWeight: '700' as const, letterSpacing: 0.37 },
  title1: { fontSize: 28, lineHeight: 34, fontWeight: '700' as const, letterSpacing: 0.36 },
  title2: { fontSize: 22, lineHeight: 28, fontWeight: '700' as const, letterSpacing: 0.35 },
  title3: { fontSize: 20, lineHeight: 25, fontWeight: '600' as const, letterSpacing: 0.38 },
  headline: { fontSize: 17, lineHeight: 22, fontWeight: '600' as const, letterSpacing: -0.41 },
  body: { fontSize: 17, lineHeight: 22, fontWeight: '400' as const, letterSpacing: -0.41 },
  callout: { fontSize: 16, lineHeight: 21, fontWeight: '400' as const, letterSpacing: -0.32 },
  subhead: { fontSize: 15, lineHeight: 20, fontWeight: '400' as const, letterSpacing: -0.24 },
  footnote: { fontSize: 13, lineHeight: 18, fontWeight: '400' as const, letterSpacing: -0.08 },
  caption1: { fontSize: 12, lineHeight: 16, fontWeight: '400' as const, letterSpacing: 0 },
  caption2: { fontSize: 11, lineHeight: 13, fontWeight: '400' as const, letterSpacing: 0.07 },
};

export const type = {
  brand: { fontSize: 20, fontWeight: '700' as const, letterSpacing: 3, color: c.ink },
  title: { ...t.title2, color: c.ink },
  body: { ...t.subhead, color: c.ink },
  small: { ...t.footnote, color: c.muted },
};

// Space every scroll view leaves for the floating bottom bar.
export const NAV_CLEARANCE = 84;
