/**
 * DEDRO Living Universe: what each universe is. Plain data and small rules, no drawing (see universeSky.ts) and no screen.
 * DEDRO's own look is "no universe" and stays the default for every mode until the person chooses otherwise.
 * A universe changes colours, background and movement only: never words, navigation, permissions or records.
 */
export type Effect = 'aurora' | 'stars' | 'clusters' | 'constellation' | 'orbits' | 'nebula' | 'particles' | 'fireflies' | 'field' | 'sweep' | 'grid' | 'crystals' | 'pulses' | 'bokeh' | 'sun';
export type Surface = 'matte' | 'metal' | 'crystal' | 'soft';
export type Tier = 'free' | 'premium';
export type Universe = {
  id: string; name: string; tag: string; about: string; tier: Tier;
  /** Colour system. bg is the sky, nav the bars, surface/surface2/elevated/active the cards, input the wells. */
  bg: string; nav: string; surface: string; surface2: string; elevated: string; active: string; input: string;
  accent: string; bright: string; deep: string; second: string; ice: string; onAccent: string; muted: string; faint: string;
  charts: [string, string, string, string, string, string];
  effects: Effect[]; speed: number; stars: number; surfaceStyle: Surface;
  /** Loading band and sheet rise, in milliseconds. */
  sweep: number; rise: number;
};

const u = (x: Omit<Universe, 'tier' | 'onAccent'> & { tier?: Tier; onAccent?: string }): Universe => ({ tier: 'free', onAccent: '#FFFFFF', ...x });

export const UNIVERSES: Universe[] = [
  u({ id: 'aurora', name: 'Aurora', tag: 'Arctic cyan', about: 'Northern lights move slowly over a deep blue night, with cyan stars.',
    bg: '#040A14', nav: '#0C131D', surface: '#111C27', surface2: '#172431', elevated: '#1E2E3D', active: '#24384A', input: '#060C14',
    accent: '#20D1FF', bright: '#7FE6FF', deep: '#2070FF', second: '#2EE0C8', ice: '#E8F9FF', onAccent: '#041018', muted: '#C4D6E2', faint: '#9FB2C1',
    charts: ['#20D1FF', '#2070FF', '#2EE0C8', '#C5D0DC', '#F2C46B', '#FF7A7A'], effects: ['aurora', 'stars', 'constellation'], speed: 1, stars: 120, surfaceStyle: 'soft', sweep: 1300, rise: 260 }),
  u({ id: 'stellar', name: 'Stellar', tag: 'Institutional blue', about: 'Blue star clusters and quiet orbits, lit like a trading floor at night.',
    bg: '#050B18', nav: '#0D1422', surface: '#121B2C', surface2: '#18233A', elevated: '#202D48', active: '#263656', input: '#070D18',
    accent: '#2F6CB3', bright: '#7DB4F5', deep: '#234F86', second: '#5B9BE0', ice: '#E1EAF5', muted: '#C3D0E3', faint: '#9DACC4',
    charts: ['#5B9BE0', '#2F6CB3', '#A9C8EE', '#E1EAF5', '#D9B46C', '#E57F7F'], effects: ['clusters', 'orbits', 'stars'], speed: 0.6, stars: 90, surfaceStyle: 'matte', sweep: 1500, rise: 240 }),
  u({ id: 'quantum', name: 'Quantum', tag: 'Royal violet', about: 'Violet energy fields with a little electric cyan, and particles in depth.',
    bg: '#0C0719', nav: '#140E24', surface: '#1B1430', surface2: '#231A3D', elevated: '#2D224C', active: '#37295C', input: '#0D0919',
    accent: '#7650D9', bright: '#B9A0FF', deep: '#5A3BB0', second: '#45BFEF', ice: '#D9CEFF', muted: '#D0C8E8', faint: '#ABA2C6',
    charts: ['#A58AFF', '#7650D9', '#45BFEF', '#D9CEFF', '#F2C46B', '#FF8294'], effects: ['field', 'particles', 'stars'], speed: 1.15, stars: 70, surfaceStyle: 'soft', sweep: 1100, rise: 300 }),
  u({ id: 'obsidian', name: 'Obsidian', tag: 'Silver black', about: 'Near black with sparse silver light and a slow metallic reflection.',
    bg: '#050506', nav: '#0E0E10', surface: '#141417', surface2: '#1B1B1F', elevated: '#232328', active: '#2C2C32', input: '#08080A',
    accent: '#C9CED6', bright: '#EDF0F4', deep: '#8D939D', second: '#9AA3B0', ice: '#F4F6F9', onAccent: '#0B0C0E', muted: '#CBCDD2', faint: '#A2A5AD',
    charts: ['#EDF0F4', '#9AA3B0', '#6D7580', '#C9CED6', '#D9C28E', '#D98C8C'], effects: ['stars', 'sweep', 'constellation'], speed: 0.45, stars: 45, surfaceStyle: 'metal', sweep: 1600, rise: 220 }),
  u({ id: 'emerald', name: 'Emerald', tag: 'Deep emerald', about: 'A deep green aurora with emerald particles rising through it.',
    bg: '#030F0C', nav: '#0A1815', surface: '#0F201B', surface2: '#152A24', elevated: '#1C352E', active: '#234139', input: '#05100D',
    accent: '#1FA97A', bright: '#66E3B4', deep: '#0F7152', second: '#3FD0A8', ice: '#DDF7EC', onAccent: '#02120C', muted: '#C2DAD0', faint: '#9BB6AB',
    charts: ['#66E3B4', '#1FA97A', '#B6F2D8', '#8FC7E8', '#E8C77A', '#EF8A80'], effects: ['aurora', 'particles', 'stars'], speed: 0.85, stars: 60, surfaceStyle: 'soft', sweep: 1400, rise: 260 }),
  u({ id: 'imperial', name: 'Imperial', tag: 'Champagne black', about: 'Golden constellations on black, with a champagne reflection passing over.',
    bg: '#0A0805', nav: '#13100B', surface: '#1A160F', surface2: '#231D14', elevated: '#2D261A', active: '#383020', input: '#0B0906',
    accent: '#D8B978', bright: '#F1DCAE', deep: '#9C7F45', second: '#C7A15A', ice: '#FBF3E0', onAccent: '#140F05', muted: '#DCD3C0', faint: '#B4A994',
    charts: ['#F1DCAE', '#C7A15A', '#8E7442', '#E9E4D8', '#9DB8A0', '#D98C7A'], effects: ['constellation', 'sweep', 'particles', 'stars'], speed: 0.5, stars: 55, surfaceStyle: 'metal', sweep: 1600, rise: 280 }),
  u({ id: 'arctic', name: 'Arctic', tag: 'Ice blue', about: 'Crystal light, icy stars and a cool mist.',
    bg: '#07111A', nav: '#0F1B26', surface: '#152331', surface2: '#1C2D3E', elevated: '#25394C', active: '#2D455B', input: '#09121B',
    accent: '#A9DBF2', bright: '#D8F1FF', deep: '#6AA9CC', second: '#7FC4E8', ice: '#F0FAFF', onAccent: '#06141F', muted: '#CFDFEA', faint: '#A8BCCB',
    charts: ['#D8F1FF', '#7FC4E8', '#5E93B8', '#B9C9D6', '#E9CF94', '#EC9A9A'], effects: ['crystals', 'nebula', 'stars'], speed: 0.55, stars: 80, surfaceStyle: 'crystal', sweep: 1500, rise: 240 }),
  u({ id: 'crimson', name: 'Crimson', tag: 'Executive red', about: 'A deep crimson nebula with slow, controlled pulses of light.',
    bg: '#12060A', nav: '#1B0C12', surface: '#24111A', surface2: '#2E1722', elevated: '#3A1E2B', active: '#472534', input: '#12080C',
    accent: '#B8324B', bright: '#FF8FA0', deep: '#83202F', second: '#D4586C', ice: '#FCE4E8', muted: '#E5CBD1', faint: '#BFA0A8',
    charts: ['#FF8FA0', '#B8324B', '#F2C9CF', '#C9A36A', '#8FB7D1', '#9DCFAE'], effects: ['nebula', 'pulses', 'stars'], speed: 0.7, stars: 50, surfaceStyle: 'matte', sweep: 1400, rise: 260 }),
  u({ id: 'midnight', name: 'Midnight', tag: 'Midnight indigo', about: 'Deep indigo, few stars and constellations that barely move.',
    bg: '#060818', nav: '#0D1022', surface: '#13172C', surface2: '#1A1F39', elevated: '#222847', active: '#2A3155', input: '#080A18',
    accent: '#4F5BD5', bright: '#A5AEFF', deep: '#353F9E', second: '#7C86E8', ice: '#E4E7FF', muted: '#C8CCE6', faint: '#A1A6C5',
    charts: ['#A5AEFF', '#4F5BD5', '#7FC4E8', '#D5D8F5', '#E5C07B', '#E98A9A'], effects: ['constellation', 'stars'], speed: 0.3, stars: 55, surfaceStyle: 'matte', sweep: 1800, rise: 240 }),
  u({ id: 'titanium', name: 'Titanium', tag: 'Graphite silver', about: 'Graphite surfaces, a fine precision grid and one moving line of light.',
    bg: '#0C0E10', nav: '#14171A', surface: '#1B1F23', surface2: '#23282D', elevated: '#2C3238', active: '#363D44', input: '#0E1012',
    accent: '#9FB0BF', bright: '#D5E0EA', deep: '#66788A', second: '#7E93A6', ice: '#EEF3F7', onAccent: '#0B1116', muted: '#CDD4DA', faint: '#A6AFB7',
    charts: ['#D5E0EA', '#7E93A6', '#56697C', '#AAB4BD', '#CFB072', '#D28B86'], effects: ['grid', 'sweep'], speed: 0.6, stars: 0, surfaceStyle: 'metal', sweep: 1200, rise: 200 }),
  u({ id: 'sapphire', name: 'Sapphire', tag: 'Royal sapphire', about: 'A sapphire nebula with blue orbital motion and bright clusters.',
    bg: '#030A1F', nav: '#09132C', surface: '#0E1A39', surface2: '#132348', elevated: '#1A2D59', active: '#21386B', input: '#050C1E',
    accent: '#2454D6', bright: '#82A9FF', deep: '#173A9C', second: '#45BFEF', ice: '#DEE8FF', muted: '#C4D1F0', faint: '#9EAED4',
    charts: ['#82A9FF', '#2454D6', '#45BFEF', '#C9D8FF', '#F0C674', '#F08A8A'], effects: ['nebula', 'orbits', 'clusters', 'stars'], speed: 0.9, stars: 80, surfaceStyle: 'crystal', sweep: 1300, rise: 260 }),
  u({ id: 'amethyst', name: 'Amethyst', tag: 'Amethyst purple', about: 'Lavender clouds and violet particles, calm and warm.',
    bg: '#100919', nav: '#181024', surface: '#201630', surface2: '#2A1D3E', elevated: '#35254D', active: '#402D5C', input: '#110A19',
    accent: '#9050BE', bright: '#D5A6F5', deep: '#6E3C94', second: '#C58BE3', ice: '#F1E2FB', muted: '#DBCBE8', faint: '#B5A3C4',
    charts: ['#D5A6F5', '#9050BE', '#EAD7F8', '#8FA8F0', '#E8C384', '#F092A8'], effects: ['nebula', 'particles', 'stars'], speed: 0.7, stars: 65, surfaceStyle: 'soft', sweep: 1500, rise: 300 }),
  u({ id: 'forest', name: 'Forest', tag: 'Forest green', about: 'A low green aurora and small lights that drift like fireflies.',
    bg: '#070D07', nav: '#0F170E', surface: '#151F13', surface2: '#1D291A', elevated: '#263422', active: '#2F402A', input: '#080E07',
    accent: '#4F7A32', bright: '#A9D67F', deep: '#3F612A', second: '#86B35C', ice: '#ECF6E0', muted: '#CDD9C2', faint: '#A7B59B',
    charts: ['#A9D67F', '#4F7A32', '#D9EFC4', '#7FBFA8', '#D9B46C', '#D9887C'], effects: ['aurora', 'fireflies', 'constellation'], speed: 0.5, stars: 30, surfaceStyle: 'matte', sweep: 1700, rise: 260 }),
  u({ id: 'pearl', name: 'Pearl', tag: 'Platinum pearl', about: 'Soft platinum light, delicate stars and gentle glows on slate.',
    bg: '#14161B', nav: '#1C1F26', surface: '#242832', surface2: '#2D323E', elevated: '#373D4B', active: '#424959', input: '#16181E',
    accent: '#E7E3DA', bright: '#FBF9F3', deep: '#B9B4A8', second: '#C9C4D6', ice: '#FFFFFF', onAccent: '#17181C', muted: '#DCDCE1', faint: '#B7BAC4',
    charts: ['#FBF9F3', '#C9C4D6', '#9EA8BC', '#D9C9A3', '#A9CBC4', '#DDA5A5'], effects: ['bokeh', 'stars'], speed: 0.4, stars: 70, surfaceStyle: 'soft', sweep: 1600, rise: 320 }),
  u({ id: 'solaris', name: 'Solaris', tag: 'Burnished amber', about: 'Warm solar light from one corner, with amber particles.',
    bg: '#130B03', nav: '#1D1208', surface: '#27190C', surface2: '#322111', elevated: '#3F2A17', active: '#4C341D', input: '#140C04',
    accent: '#E39A2E', bright: '#FFC870', deep: '#A86A12', second: '#F2B457', ice: '#FFF0D6', onAccent: '#1A0E00', muted: '#E6D3B8', faint: '#BEA98B',
    charts: ['#FFC870', '#E39A2E', '#FFE2B0', '#C96F3B', '#9CC3B0', '#E98573'], effects: ['sun', 'particles', 'stars'], speed: 0.75, stars: 40, surfaceStyle: 'metal', sweep: 1300, rise: 260 }),
];

export const universeById = (id: string | null | undefined) => UNIVERSES.find((x) => x.id === id) ?? null;

/** Who may use a universe. Every universe is free today; a premium one would follow the existing membership plan, never a price set here. */
export const canUse = (x: Universe, plan: string | null | undefined) => x.tier === 'free' || (!!plan && plan !== 'free');

export type Level = 'full' | 'reduced' | 'static';
export type ModeKey = 'user' | 'investor' | 'founder';
export type Chosen = Partial<Record<ModeKey, string>>;
export type Prefs = { at: number; level: Level; byMode: Chosen; previous: Chosen | null };
export const EMPTY_PREFS: Prefs = { at: 0, level: 'full', byMode: {}, previous: null };

const chosen = (v: unknown): Chosen => {
  const out: Chosen = {};
  if (v && typeof v === 'object') for (const m of ['user', 'investor', 'founder'] as const) { const id = (v as Record<string, unknown>)[m]; if (typeof id === 'string' && universeById(id)) out[m] = id; }
  return out;
};
/** Reads saved preferences, ignoring anything damaged or unknown. */
export function readPrefs(v: unknown): Prefs {
  let x: unknown = v;
  if (typeof v === 'string') try { x = JSON.parse(v); } catch { return EMPTY_PREFS; }
  if (!x || typeof x !== 'object') return EMPTY_PREFS;
  const o = x as Record<string, unknown>;
  return {
    at: typeof o.at === 'number' && Number.isFinite(o.at) ? o.at : 0,
    level: o.level === 'reduced' || o.level === 'static' ? o.level : 'full',
    byMode: chosen(o.byMode), previous: o.previous ? chosen(o.previous) : null,
  };
}
/** Applies a universe (or DEDRO's own look, id null) to some modes and remembers what was there before. */
export function choose(p: Prefs, modes: ModeKey[], id: string | null, now: number): Prefs {
  const byMode = { ...p.byMode };
  for (const m of modes) { if (id) byMode[m] = id; else delete byMode[m]; }
  return { ...p, at: now, byMode, previous: p.byMode };
}
export const restore = (p: Prefs, now: number): Prefs => (p.previous ? { ...p, at: now, byMode: p.previous, previous: p.byMode } : p);
/** Between this device and the account, the later choice wins. */
export const newer = (here: Prefs, account: Prefs) => (account.at > here.at ? account : here);

/** Screens people read at a glance get the whole sky; screens with lists and forms get a quiet version. */
const WIDE = ['/', '/intel', '/pulse', '/execute', '/deals', '/dealflow', '/explore', '/venture', '/portfolio', '/universes', '/welcome'];
export const intensityFor = (path: string) => (WIDE.includes(path) ? 1 : 0.45);

/** Contrast between two #RRGGBB colours, as in the web accessibility rules (1 to 21). */
export function contrast(a: string, b: string): number {
  const lum = (h: string) => {
    const [r, g, bl] = [1, 3, 5].map((i) => { const v = parseInt(h.slice(i, i + 2), 16) / 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; });
    return 0.2126 * r + 0.7152 * g + 0.0722 * bl;
  };
  const [x, y] = [lum(a), lum(b)].sort((m, n) => n - m);
  return (x + 0.05) / (y + 0.05);
}
export const rgb = (h: string) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16)).join(',');
