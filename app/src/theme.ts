// DEDRO brand: deep violet-black surfaces with a violet accent and bright highlight colours (green, blue, gold, pink).
// Every text uses Times New Roman (see FONT below).
export const c = {
  obsidian: '#090714',        // deep violet black (page background)
  midnight: '#0F0B1F',        // night violet (bars, header)
  surface: '#16112B',         // card violet
  surface2: '#1C1636',        // raised card
  elevated: '#241C45',        // hover / elevated
  active: '#2E2358',          // selected
  input: '#110C22',           // input wells
  line: '#33295C',            // border
  lineSubtle: '#261E47',
  lineStrong: '#4A3C80',
  amethyst: '#8B5CF6',        // primary violet
  amethystBright: '#B79CFF',  // light violet
  amethystDeep: '#5B34C4',    // deep violet
  ice: '#E4DAFF',
  white: '#F7F5FF',
  ink: '#F7F5FF',
  muted: '#C0B9DB',           // secondary text
  faint: '#8C84AD',           // muted text
  gain: '#2DD4A0',
  loss: '#F0707E',
  caution: '#F5B83D',
  blue: '#4F8CFF',
  teal: '#22D3EE',
  pink: '#F472B6',
  gold: '#F5B83D',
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

/** The app font: Times New Roman on the website; the serif font of the phone on Android (it has no Times New Roman). */
export const FONT = "'Times New Roman', Times, serif";
/** Colours for tiles and charts, so each number has its own tint. */
export const accents = [c.amethystBright, c.gain, c.blue, c.gold, c.pink, c.teal];
