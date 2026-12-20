import AsyncStorage from '@react-native-async-storage/async-storage';
import { useSyncExternalStore } from 'react';
import { navFor } from './nav';

/** Investor or Founder view. A display choice saved on this device only; it grants no extra access. */
export type Mode = 'investor' | 'founder';
const KEY = 'dedro.mode';
let current: Mode = 'investor';
const subs = new Set<() => void>();
const emit = () => subs.forEach((f) => f());

AsyncStorage.getItem(KEY).then((v) => { if (v === 'founder' || v === 'investor') { current = v; emit(); } }).catch(() => {});

export function setMode(m: Mode) {
  if (m === current) return;
  current = m; emit();
  AsyncStorage.setItem(KEY, m).catch(() => {});
}
export function useMode(): Mode {
  return useSyncExternalStore((f) => { subs.add(f); return () => { subs.delete(f); }; }, () => current, () => 'investor' as Mode);
}

/** The menu groups for the current mode. */
export const useNav = () => navFor(useMode());
