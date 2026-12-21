import Svg, { Circle, Path, Rect } from 'react-native-svg';
import { c } from '../theme';

/** One icon set for the whole app: 24 px grid, rounded 1.8 stroke. Use <Glyph name="home" /> */
type El = { d: string } | { cx: number; cy: number; r: number } | { x: number; y: number; w: number; h: number; rx?: number };
const G: Record<string, El[]> = {
  home: [{ d: 'M4 11l8-7 8 7v9h-5v-5h-6v5H4z' }],
  pie: [{ cx: 12, cy: 12, r: 8 }, { d: 'M12 4v8h8' }],
  search: [{ cx: 11, cy: 11, r: 6.5 }, { d: 'M20 20l-4-4' }],
  user: [{ cx: 12, cy: 8, r: 3.8 }, { d: 'M4.5 20c1.4-3.8 4.2-5.6 7.5-5.6s6.1 1.8 7.5 5.6' }],
  users: [{ cx: 9, cy: 8.5, r: 3.2 }, { d: 'M3 19c1-3.2 3.2-4.8 6-4.8s5 1.6 6 4.8M16 5.8a3.2 3.2 0 010 5.4M17.5 14.6c1.9.6 3.1 2.2 3.5 4.4' }],
  bell: [{ d: 'M6 16v-5a6 6 0 1112 0v5l1.5 2h-15z' }, { d: 'M10 20.5a2 2 0 004 0' }],
  grid: [{ x: 4, y: 4, w: 6, h: 6, rx: 1.5 }, { x: 14, y: 4, w: 6, h: 6, rx: 1.5 }, { x: 4, y: 14, w: 6, h: 6, rx: 1.5 }, { x: 14, y: 14, w: 6, h: 6, rx: 1.5 }],
  plus: [{ d: 'M12 5v14M5 12h14' }],
  spark: [{ d: 'M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8z' }, { d: 'M18.5 15.5l.8 2.2 2.2.8-2.2.8-.8 2.2-.8-2.2-2.2-.8 2.2-.8z' }],
  compass: [{ cx: 12, cy: 12, r: 8.5 }, { d: 'M15.5 8.5l-2 5-5 2 2-5z' }],
  brief: [{ x: 3.5, y: 7.5, w: 17, h: 12, rx: 2 }, { d: 'M9 7.5v-2h6v2M3.5 13h17' }],
  building: [{ x: 5, y: 4, w: 14, h: 16, rx: 1.5 }, { d: 'M9 8h2M13 8h2M9 12h2M13 12h2M10 20v-4h4v4' }],
  chat: [{ d: 'M4 6.5A2.5 2.5 0 016.5 4h11A2.5 2.5 0 0120 6.5v7a2.5 2.5 0 01-2.5 2.5H10l-4 3.5V16h-.5A1.5 1.5 0 014 14.5z' }],
  cal: [{ x: 4, y: 5.5, w: 16, h: 14.5, rx: 2 }, { d: 'M8 3.5v4M16 3.5v4M4 10h16' }],
  doc: [{ d: 'M7 3.5h7l4 4V20a1 1 0 01-1 1H7a1 1 0 01-1-1V4.5a1 1 0 011-1z' }, { d: 'M14 3.5V8h4M9 13h6M9 17h6' }],
  folder: [{ d: 'M3.5 7.5a2 2 0 012-2H10l2 2.5h6.5a2 2 0 012 2v8a2 2 0 01-2 2h-13a2 2 0 01-2-2z' }],
  scale: [{ d: 'M12 4v16M7 20h10M5 8h14' }, { d: 'M5 8l-2.5 6a3 3 0 005 0zM19 8l-2.5 6a3 3 0 005 0z' }],
  coins: [{ cx: 12, cy: 12, r: 8.5 }, { d: 'M9 8h6M9 10.8h6M12.8 8c1.2 0 1.6 1.4 1.6 1.4 0 1.6-1.6 2.6-4.6 2.6l4.4 4' }],
  wallet: [{ x: 3.5, y: 6.5, w: 17, h: 13, rx: 2.5 }, { d: 'M3.5 10h17M16 14.5h1.5' }],
  rocket: [{ d: 'M12 3c3.5 2 5 5.5 4.5 10l-2 2.5h-5L7.5 13C7 8.5 8.5 5 12 3z' }, { cx: 12, cy: 9.5, r: 1.6 }, { d: 'M9.5 15.5L7 19l3-1M14.5 15.5L17 19l-3-1' }],
  target: [{ cx: 12, cy: 12, r: 8.5 }, { cx: 12, cy: 12, r: 4.5 }, { cx: 12, cy: 12, r: 0.8 }],
  shield: [{ d: 'M12 3.5l7 2.5v5.5c0 4.2-2.8 7.4-7 9-4.2-1.6-7-4.8-7-9V6z' }, { d: 'M9 12l2.2 2.2L15 10' }],
  gear: [{ cx: 12, cy: 12, r: 3 }, { d: 'M12 3.5v2.2M12 18.3v2.2M3.5 12h2.2M18.3 12h2.2M6 6l1.6 1.6M16.4 16.4L18 18M6 18l1.6-1.6M16.4 7.6L18 6' }],
  star: [{ d: 'M12 4l2.4 5 5.4.7-4 3.7 1 5.4-4.8-2.7L7.2 18.8l1-5.4-4-3.7 5.4-.7z' }],
  bookmark: [{ d: 'M7 4h10v16l-5-3.5L7 20z' }],
  book: [{ d: 'M5 5.5A1.5 1.5 0 016.5 4H19v14H6.5A1.5 1.5 0 005 19.5zM5 19.5A1.5 1.5 0 006.5 21H19v-3' }],
  trend: [{ d: 'M3.5 17l5.5-5.5 3.5 3.5 7-7.5M15 7.5h5.5V13' }],
  swap: [{ d: 'M4 8h13M13.5 4.5L17 8l-3.5 3.5M20 16H7M10.5 12.5L7 16l3.5 3.5' }],
  chevron: [{ d: 'M6 9l6 6 6-6' }],
  next: [{ d: 'M9 6l6 6-6 6' }],
  heart: [{ d: 'M12 19.5s-7-4.3-7-9.6A3.9 3.9 0 0112 8a3.9 3.9 0 017 1.9c0 5.3-7 9.6-7 9.6z' }],
  help: [{ cx: 12, cy: 12, r: 8.5 }, { d: 'M9.8 9.6A2.3 2.3 0 0112 8c1.3 0 2.3.9 2.3 2.1 0 1.7-2.3 1.9-2.3 3.4M12 16.6v.1' }],
  cart: [{ d: 'M3.5 4.5h2.2l2 10h10l1.8-7.5H7' }, { cx: 9.5, cy: 19, r: 1.2 }, { cx: 17, cy: 19, r: 1.2 }],
  cap: [{ d: 'M12 5l9 4.5-9 4.5-9-4.5z' }, { d: 'M7 12v4.2c1.4 1.2 3 1.8 5 1.8s3.6-.6 5-1.8V12' }],
  pencil: [{ d: 'M4 20l1-4L16.5 4.5a1.8 1.8 0 012.5 0l.5.5a1.8 1.8 0 010 2.5L8 19z' }],
  handshake: [{ d: 'M3 11l4-3 4 1 3-1.5 4 2.5 3 1.5M3 11l5 6c1 .8 2 .5 2.5-.5M8 17l2 2c.8.6 1.8.3 2.2-.7M12 13l2.5 2.5' }],
  mail: [{ x: 3.5, y: 5.5, w: 17, h: 13, rx: 2 }, { d: 'M4 7l8 6 8-6' }],
  list: [{ d: 'M8 6.5h12M8 12h12M8 17.5h12M4 6.5h.01M4 12h.01M4 17.5h.01' }],
  lock: [{ x: 5, y: 10.5, w: 14, h: 9.5, rx: 2 }, { d: 'M8 10.5V8a4 4 0 018 0v2.5' }],
  bulb: [{ d: 'M9 18h6M10 21h4M12 3a6 6 0 00-3.6 10.8c.7.6 1.1 1.4 1.1 2.2h5c0-.8.4-1.6 1.1-2.2A6 6 0 0012 3z' }],
  info: [{ cx: 12, cy: 12, r: 8.5 }, { d: 'M12 11v5.5M12 7.8v.1' }],
  inbox: [{ d: 'M4 13l2.5-7.5h11L20 13v5.5a1.5 1.5 0 01-1.5 1.5h-13A1.5 1.5 0 014 18.5zM4 13h4.5l1 2h5l1-2H20' }],
  send: [{ d: 'M21 3L10.5 13.5M21 3l-6.5 18-4-7.5L3 9.5z' }],
  repeat: [{ d: 'M4 11V9a3 3 0 013-3h12M16 3l3 3-3 3M20 13v2a3 3 0 01-3 3H5M8 21l-3-3 3-3' }],
  eye: [{ d: 'M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12z' }, { cx: 12, cy: 12, r: 2.8 }],
};

export type GlyphName = keyof typeof G;

export function Glyph({ name, size = 22, color = c.muted, sw = 1.8 }: { name: string; size?: number; color?: string; sw?: number }) {
  const els = G[name] ?? G.grid;
  const p = { fill: 'none', stroke: color, strokeWidth: sw, strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const };
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24">
      {els.map((e, i) => 'd' in e ? <Path key={i} d={e.d} {...p} /> : 'r' in e ? <Circle key={i} cx={e.cx} cy={e.cy} r={e.r} {...p} /> : <Rect key={i} x={e.x} y={e.y} width={e.w} height={e.h} rx={e.rx ?? 0} {...p} />)}
    </Svg>
  );
}

// Which icon an item gets: first by its label, then by its section, else a plain grid.
const BY_LABEL: [RegExp, string][] = [
  [/^vault$/i, 'wallet'], [/^circle$/i, 'users'], [/^core$/i, 'compass'], [/^credo$/i, 'user'],
  [/special|meetup/i, 'star'], [/idea|pitch/i, 'bulb'], [/support|contact|help/i, 'help'], [/^events?$/i, 'cal'], [/^wallet$|money/i, 'wallet'],
  [/update/i, 'mail'], [/profile/i, 'user'], [/marketplace|shop/i, 'cart'], [/^(home|dashboard)$/i, 'home'], [/\bai\b|assistant|studio/i, 'spark'],
  [/feed|post|stories/i, 'chat'], [/market|stock|trend/i, 'trend'], [/discover|opportunit|search|directory/i, 'compass'],
  [/watch/i, 'eye'], [/wallet/i, 'wallet'], [/transaction|history/i, 'list'], [/analytic|report/i, 'trend'], [/verif/i, 'shield'], [/message/i, 'mail'],
  [/deal/i, 'target'], [/portfolio|overview|holding|allocation/i, 'pie'], [/invest|capital|fund|wallet|transaction|ledger|finance|books/i, 'coins'],
  [/venture|launch|grow|startup/i, 'rocket'], [/compan|business/i, 'building'], [/customer|crm|people|network|founder/i, 'users'],
  [/message|chat|communit|support/i, 'chat'], [/event/i, 'cal'], [/legal/i, 'scale'], [/document|resume|file|research|report/i, 'doc'],
  [/project|task|work/i, 'list'], [/cap table|partner/i, 'handshake'], [/hir|career|job|employ/i, 'brief'], [/academy|course|learn/i, 'cap'],
  [/saved|bookmark/i, 'bookmark'], [/notif/i, 'bell'], [/verif|security/i, 'shield'], [/setting|account|appearance/i, 'gear'],
  [/privacy|terms/i, 'lock'], [/member|premium/i, 'star'],
];
const BY_GROUP: Record<string, string> = { Essentials: 'star', Home: 'home', 'Work and learn': 'brief', Discover: 'compass', 'Deal flow': 'target', Portfolio: 'pie', Research: 'book', Network: 'users', 'Investor profile': 'user',
  'My businesses': 'building', Operations: 'list', Hiring: 'brief', Funding: 'coins', Grow: 'rocket', 'Founder profile': 'user', Shared: 'grid', Settings: 'gear' };
/** The icon that matches a label, or null when nothing fits (so callers can show no icon instead of a random one). */
export function iconMatch(label: string): string | null {
  for (const [re, n] of BY_LABEL) if (re.test(label)) return n;
  return BY_GROUP[label] ?? null;
}
export function iconFor(label: string, group = ''): string {
  return iconMatch(label) ?? BY_GROUP[group] ?? 'grid';
}
