import AsyncStorage from '@react-native-async-storage/async-storage';
import { useSyncExternalStore } from 'react';
import { navFor } from './nav';

/** User, Investor or Founder view. A display choice saved on this device; it grants no extra access. */
export type Mode = 'user' | 'investor' | 'founder';
export const MODES: [Mode, string, string, string][] = [
  ['user', 'User', 'Jobs, events, learning, ideas and people.', 'user'],
  ['investor', 'Investor', 'Discover startups, track deals and your portfolio.', 'pie'],
  ['founder', 'Founder', 'Run your company, hire, raise and grow.', 'rocket'],
];
export const modeLabel = (m: Mode) => MODES.find((x) => x[0] === m)![1];
const isMode = (v: unknown): v is Mode => v === 'user' || v === 'investor' || v === 'founder';
const KEY = 'dedro.mode';
let current: Mode = 'investor';
let saved = false;
const subs = new Set<() => void>();
const emit = () => subs.forEach((f) => f());

AsyncStorage.getItem(KEY).then((v) => { if (isMode(v)) { saved = true; current = v; emit(); } }).catch(() => {});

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
  return useSyncExternalStore((f) => { subs.add(f); return () => { subs.delete(f); }; }, () => current, () => 'investor' as Mode);
}

/** The menu groups for the current mode. */
export const useNav = () => navFor(useMode());
