import AsyncStorage from '@react-native-async-storage/async-storage';
import { useSyncExternalStore } from 'react';
import { navFor } from './nav';
import { HOME, tabPath, validTab } from './tabs';

/**
 * One account, three environments: MEMBER (internal id 'user'), INVESTOR and FOUNDER. Everyone starts as a member;
 * INVESTOR and FOUNDER are switched on by the person. The choice only decides what DEDRO shows first. What you may do is decided by the database.
 */
export type Mode = 'user' | 'investor' | 'founder';
export const MODES: [Mode, string, string, string][] = [
  ['user', 'Member', 'Social, jobs, events, learning, ideas and people.', 'user'],
  ['investor', 'Investor', 'Intelligence, deals, capital and your portfolio.', 'pie'],
  ['founder', 'Founder', 'Run one or many companies: finance, sales, people and projects.', 'rocket'],
];
/** Which environments this account has switched on. Older accounts and databases without the column fall back to their saved choice. */
export function activeModes(p: { modes?: string[] | null; account_type?: string | null } | null | undefined): Mode[] {
  const base: Mode[] = ['user'];
  const raw = p?.modes ?? (p?.account_type ? [p.account_type] : []);
  for (const m of ['investor', 'founder'] as const) if (raw.includes(m)) base.push(m);
  return base;
}
export const modeLabel = (m: Mode) => MODES.find((x) => x[0] === m)![1];
const isMode = (v: unknown): v is Mode => v === 'user' || v === 'investor' || v === 'founder';
const KEY = 'dedro.mode';
let current: Mode = 'user';
let saved = false;
const subs = new Set<() => void>();
const emit = () => subs.forEach((f) => f());

AsyncStorage.getItem(KEY).then((v) => { if (isMode(v)) { saved = true; current = v; emit(); } }).catch(() => {});

// Each environment remembers the tab you were on, so switching back puts you where you left off.
const TKEY = 'dedro.lastTab';
const lastTab: Partial<Record<Mode, string>> = {};
AsyncStorage.getItem(TKEY).then((v) => { try { Object.assign(lastTab, JSON.parse(v ?? '{}')); } catch { /* ignore a damaged value */ } }).catch(() => {});
export function rememberTab(m: Mode, route: string) {
  if (!validTab(m, route) || lastTab[m] === route) return;
  lastTab[m] = route;
  AsyncStorage.setItem(TKEY, JSON.stringify(lastTab)).catch(() => {});
}
/** The page to open when switching to an environment: the tab you were last on there, or its home. */
export const pathFor = (m: Mode) => { const t = validTab(m, lastTab[m]); return t ? tabPath(t) : HOME[m]; };

/** Call f now and whenever the environment changes. */
export function onModeChange(f: (m: Mode) => void) {
  const g = () => f(current);
  subs.add(g); g();
  return () => { subs.delete(g); };
}

export function setMode(m: Mode) {
  saved = true;
  if (m === current) return;
  current = m; emit();
  AsyncStorage.setItem(KEY, m).catch(() => {});
}
/** On a new device, start in the view the person picked when they joined. */
export function modeFromProfile(t: unknown) {
  if (!saved && isMode(t)) setMode(t);
}
export function useMode(): Mode {
  return useSyncExternalStore((f) => { subs.add(f); return () => { subs.delete(f); }; }, () => current, () => 'user' as Mode);
}

/** The menu groups for the current mode. */
export const useNav = () => navFor(useMode());
