import { AccessibilityInfo, Easing, Platform } from 'react-native';

// One timing for every movement in DEDRO, so the app moves the same way everywhere (premium experience layer, 22 December 2026).
export const T = { quick: 120, base: 180, calm: 260, reveal: 380 } as const;
export const EASE = { out: Easing.out(Easing.cubic), inOut: Easing.inOut(Easing.cubic) } as const;

/** Whether the phone or computer asks for less movement (an accessibility setting of the system). */
export async function systemReducesMotion(): Promise<boolean> {
  try {
    if (Platform.OS === 'web') return typeof window !== 'undefined' && !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    return await AccessibilityInfo.isReduceMotionEnabled();
  } catch { return false; }
}
