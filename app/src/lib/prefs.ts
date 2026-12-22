import AsyncStorage from '@react-native-async-storage/async-storage';
import { systemReducesMotion } from './motion';

// Appearance preferences kept on this device. Read once at start-up; screens check `motion.reduced`.
const KEY = 'dedro.reduceMotion';
export const motion = { reduced: false };

export async function loadPrefs() {
  // Until the person chooses in Appearance, DEDRO follows the system's "reduce motion" setting.
  try { const v = await AsyncStorage.getItem(KEY); motion.reduced = v === 'on' || (v === null && (await systemReducesMotion())); } catch { /* keep default */ }
  markMotion();
}
/** On the website the same choice also quiets the small CSS movements (see webPolish.ts). */
function markMotion() { try { if (typeof document !== 'undefined') document.documentElement.classList.toggle('dedro-reduce-motion', motion.reduced); } catch { /* not a browser */ } }
export async function setReduceMotion(on: boolean) {
  motion.reduced = on; markMotion();
  try { await AsyncStorage.setItem(KEY, on ? 'on' : 'off'); } catch { /* ignore */ }
}
