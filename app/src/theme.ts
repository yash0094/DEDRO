// DEDRO brand (from the DEDRO demo prototype): void black, midnight navy, deep slate, electric blue. Text follows Apple's type scale.
export const c = {
  obsidian: '#080C14',        // void black (page background)
  midnight: '#0D1422',        // midnight navy (bars, header)
  surface: '#131C2B',         // deep slate (cards)
  surface2: '#182335',        // slate surface (raised cards)
  elevated: '#1D2A3D',        // hover / elevated
  active: '#243248',          // selected
  input: '#0E1624',           // input wells
  line: '#29384D',            // border
  lineSubtle: '#1E2A3B',
  lineStrong: '#3A4B63',
  amethyst: '#3978D8',        // primary blue
  amethystBright: '#78AEF5',  // secondary blue
  amethystDeep: '#24508F',    // deep blue
  ice: '#B9D9FF',
  white: '#F4F7FC',
  ink: '#F4F7FC',
  muted: '#B5C0D0',           // secondary text
  faint: '#75849A',           // muted text
  gain: '#55C99A',
  loss: '#E47C85',
  caution: '#D6B86A',
};

/** Corner radii. Financial-terminal feel: small, consistent corners. Pills only for tags and chips. */
export const r = { xs: 6, sm: 8, md: 12, lg: 16, pill: 999 };
/** Spacing scale in px (4-point grid). */
export const sp = { xs: 4, sm: 8, md: 12, lg: 16, xl: 24, xxl: 32 };
/** Numbers line up in columns (prices, balances, tables). */
export const num = { fontVariant: ['tabular-nums' as const] };
/** Screen widths: phone below 600, tablet 600 to 1024, desktop above. Content never grows wider than MAX_W. */
export const bp = { tablet: 600, desktop: 1024 };
export const MAX_W = 1120;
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
  brand: { fontSize: 15, fontWeight: '800' as const, letterSpacing: 4.5, color: c.ink },
  title: { ...t.title2, color: c.ink },
  body: { ...t.subhead, color: c.ink },
  small: { ...t.footnote, color: c.muted },
};

// Space every scroll view leaves for the floating bottom bar.
export const NAV_CLEARANCE = 84;
