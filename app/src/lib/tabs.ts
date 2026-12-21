import type { Mode } from './mode';

/**
 * The bottom bar of each environment: exactly four tabs. One list drives the bar, the desktop sidebar and the tests.
 * Each entry is [route file name, label, icon]. CREDO (profile) is the same page in all three.
 */
export type TabDef = [route: string, label: string, icon: string];
export const TABS: Record<Mode, TabDef[]> = {
  user: [['index', 'CORE', 'compass'], ['circle', 'CIRCLE', 'users'], ['explore', 'EXPLORE', 'search'], ['profile', 'CREDO', 'user']],
  investor: [['intel', 'INTEL', 'trend'], ['dealflow', 'DEALS', 'handshake'], ['portfolio', 'CAPITAL', 'pie'], ['profile', 'CREDO', 'user']],
  founder: [['pulse', 'PULSE', 'spark'], ['venture', 'VENTURE', 'building'], ['execute', 'EXECUTE', 'target'], ['profile', 'CREDO', 'user']],
};

/** Every page file that lives under the bar. Pages that are not in the current bar are still reachable; the bar just stays visible. */
export const TAB_ROUTES = ['index', 'circle', 'events', 'ideas', 'explore', 'intel', 'dealflow', 'portfolio', 'pulse', 'venture', 'execute', 'profile'] as const;

/** Where each environment starts. */
export const HOME: Record<Mode, string> = { user: '/', investor: '/intel', founder: '/pulse' };
export const tabPath = (route: string) => (route === 'index' ? '/' : `/${route}`);

/** A page that is not in the bar lights up the tab it belongs to (Events sit under CIRCLE, Ideas under CORE). */
const BELONGS: Record<Mode, Record<string, string>> = {
  user: { events: 'circle', ideas: 'index' },
  investor: {},
  founder: {},
};
export const activeTab = (mode: Mode, route: string): string | null => {
  const r = BELONGS[mode][route] ?? route;
  return TABS[mode].some((t) => t[0] === r) ? r : null;
};
/** The tab to reopen when someone comes back to an environment. Only a tab of that environment counts. */
export const validTab = (mode: Mode, route: unknown): string | null => (typeof route === 'string' && TABS[mode].some((t) => t[0] === route) ? route : null);
