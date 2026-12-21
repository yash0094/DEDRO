// DEDRO Quantum Nexus: deep obsidian and blue-black surfaces, electric cyan and blue accents, silver text.
// Every text uses Times New Roman (see FONT below).
export const c = {
  obsidian: '#050812',        // primary background
  midnight: '#101319',        // navigation and top bar
  surface: '#151A22',         // primary surface
  surface2: '#1B212B',        // secondary surface
  elevated: '#202733',        // elevated surface
  active: '#26303F',          // selected
  input: '#080A0F',           // input wells (secondary background)
  line: 'transparent',        // borders and divider lines are switched off app-wide
  lineSubtle: 'transparent',
  lineStrong: 'transparent',
  amethyst: '#20D1FF',        // Electric Cyan (primary accent)
  amethystBright: '#6FE0FF',  // light cyan
  amethystDeep: '#2070FF',    // Electric Blue
  ice: '#E8F9FF',
  white: '#FFFFFF',
  ink: '#F5F6F8',
  muted: '#C5D0DC',           // secondary text
  faint: '#A7ADB7',           // muted text
  gain: '#2EE0C8',
  loss: '#FF7A7A',
  caution: '#FBD38D',
  blue: '#2070FF',
  teal: '#20D1FF',
  pink: '#C5D0DC',
  gold: '#FBD38D',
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
export const accents = [c.amethyst, c.blue, c.teal, c.white, c.gain, c.pink];
