import { Animated, type NativeScrollEvent, type NativeSyntheticEvent } from 'react-native';

/** 0 = bar visible, 1 = bar hidden. One shared value, so every screen controls the same bottom bar. */
export const navHidden = new Animated.Value(0);
let hidden = false;

function setHidden(next: boolean) {
  if (next === hidden) return;
  hidden = next;
  Animated.timing(navHidden, { toValue: next ? 1 : 0, duration: 180, useNativeDriver: true }).start();
}

export const showNav = () => setHidden(false);

/**
 * Scroll props that hide the bottom bar on scroll down and bring it back on scroll up
 * (like the Google/Instagram feed). Spread onto a ScrollView or FlatList.
 */
export function makeNavScroll() {
  let last = 0;
  return {
    scrollEventThrottle: 16,
    onScroll: (e: NativeSyntheticEvent<NativeScrollEvent>) => {
      const y = e.nativeEvent.contentOffset.y;
      const dy = y - last;
      last = y;
      if (y <= 24) return setHidden(false);   // at the top: always visible
      if (dy > 6) setHidden(true);             // scrolling down: hide
      else if (dy < -6) setHidden(false);      // scrolling up: show
    },
  };
}
