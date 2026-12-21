import AsyncStorage from '@react-native-async-storage/async-storage';
import * as LA from 'expo-local-authentication';
import { Platform } from 'react-native';

/** App lock (phones only): fingerprint, face, or the phone's PIN, pattern or password. Saved on this device. */
const KEY = 'dedro.appLock';
import type { LockDelay } from './lockRule';
export { shouldRelock } from './lockRule';
export type { LockDelay } from './lockRule';
const DELAY_KEY = 'dedro.appLockDelay';
export async function getLockDelay(): Promise<LockDelay> {
  const v = await AsyncStorage.getItem(DELAY_KEY).catch(() => null);
  return v === '30s' ? '30s' : 'now';
}
export async function setLockDelay(d: LockDelay) { await AsyncStorage.setItem(DELAY_KEY, d).catch(() => {}); }

export const supported = Platform.OS !== 'web';

/** True when the phone has any screen lock (biometric or PIN/pattern/password), so the lock can be unlocked. */
export async function deviceSecured() {
  if (!supported) return false;
  try { return (await LA.getEnrolledLevelAsync()) !== LA.SecurityLevel.NONE; } catch { return false; }
}

/** On by default when the phone has a screen lock, like UPI apps. 'off' only when the person turned it off. */
export async function lockEnabled() {
  if (!supported) return false;
  const v = await AsyncStorage.getItem(KEY).catch(() => null);
  if (v === 'off') return false;
  return deviceSecured();
}
export async function setLockEnabled(on: boolean) { await AsyncStorage.setItem(KEY, on ? 'on' : 'off').catch(() => {}); }

/** Shows the phone's own unlock sheet. Falls back to PIN, pattern or password if there is no fingerprint. */
export async function unlock(prompt = 'Unlock DEDRO') {
  try {
    const r = await LA.authenticateAsync({ promptMessage: prompt, disableDeviceFallback: false, cancelLabel: 'Cancel' });
    return r.success;
  } catch { return false; }
}
