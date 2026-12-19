import AsyncStorage from '@react-native-async-storage/async-storage';

// Appearance preferences kept on this device. Read once at start-up; screens check `motion.reduced`.
const KEY = 'dedro.reduceMotion';
export const motion = { reduced: false };

export async function loadPrefs() {
  try { motion.reduced = (await AsyncStorage.getItem(KEY)) === 'on'; } catch { /* keep default */ }
}
export async function setReduceMotion(on: boolean) {
  motion.reduced = on;
  try { await AsyncStorage.setItem(KEY, on ? 'on' : 'off'); } catch { /* ignore */ }
}
