import { Platform } from 'react-native';

// The website loads each screen's program when the screen is first opened (app.json, asyncRoutes). So that switching tabs and modes
// does not wait for a download, the main tabs are fetched quietly once the first screen is up. Nothing is shown or run by this:
// it only fills the browser's cache with the same files the screens would load anyway.
let done = false;
export function warmTabs() {
  if (done || Platform.OS !== 'web') return; done = true;
  const later = (f: () => void) => { const w = globalThis as unknown as { requestIdleCallback?: (cb: () => void, o?: { timeout: number }) => void }; if (w.requestIdleCallback) w.requestIdleCallback(f, { timeout: 800 }); else setTimeout(f, 500); };
  later(() => {
    const all = [
      () => import('../../app/(tabs)/index'), () => import('../../app/(tabs)/circle'), () => import('../../app/(tabs)/explore'), () => import('../../app/(tabs)/profile'),
      () => import('../../app/(tabs)/intel'), () => import('../../app/(tabs)/dealflow'), () => import('../../app/(tabs)/portfolio'),
      () => import('../../app/(tabs)/pulse'), () => import('../../app/(tabs)/venture'), () => import('../../app/(tabs)/execute'),
      () => import('../../app/(tabs)/events'), () => import('../../app/(tabs)/ideas'),
    ];
    let i = 0; const next = () => { if (i >= all.length) return; all[i++]().catch(() => {}).finally(() => setTimeout(next, 50)); }; next();
  });
}
