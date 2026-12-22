import { Platform } from 'react-native';
import { motion } from './prefs';

/**
 * A very short buzz for the website on phones whose browser can do it (Android browsers; iPhone browsers do not allow it,
 * and computers have no motor). Off with Reduce motion. Used only for a few deliberate presses, never for scrolling.
 */
export function tick() {
  if (Platform.OS !== 'web' || motion.reduced) return;
  try {
    const n = navigator as Navigator & { userActivation?: { hasBeenActive: boolean } };
    if (n.userActivation?.hasBeenActive) n.vibrate?.(8);
  } catch { /* not supported */ }
}
