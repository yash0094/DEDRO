import { Platform } from 'react-native';
// The router's own list of screen files: loading a file through it fills exactly the same cache the router uses when the screen opens.
import { ctx } from 'expo-router/_ctx';

// The website loads each screen's program when the screen is first opened (app.json, asyncRoutes), so the first visit is quick.
// So that opening a screen later never waits on a download (an empty moment), every screen is fetched quietly once the first one is up:
// first what the home feed opens (ideas, posts, companies, events, people, rounds), the tabs and the screens people open most,
// then the rest, one by one, while the browser is idle.
// This is the same program the website used to download all at once before anything showed; now it comes after.
const FIRST = ['(tabs)/index', 'idea/[id]', 'post/[id]', 'company/[id]', 'event/[id]', 'person/[id]', 'campaign/[id]', '(tabs)/circle', '(tabs)/explore', '(tabs)/profile', '(tabs)/intel', '(tabs)/dealflow', '(tabs)/portfolio', '(tabs)/pulse', '(tabs)/venture',
  '(tabs)/execute', '(tabs)/events', '(tabs)/ideas', 'menu', 'search', 'notifications', 'messages/index', 'wallet', 'settings', 'security', 'communities', 'companies', 'contact', 'complaints'];
let done = false;
export function warmTabs() {
  if (done || Platform.OS !== 'web') return; done = true;
  const w = globalThis as unknown as { requestIdleCallback?: (cb: () => void, o?: { timeout: number }) => void };
  const idle = (f: () => void) => (w.requestIdleCallback ? w.requestIdleCallback(f, { timeout: 800 }) : setTimeout(f, 300));
  let keys: string[] = [];
  try { keys = ctx.keys().filter((k: string) => !/(^|\/)_layout\.[tj]sx?$|\+/.test(k)); } catch { return; }
  const name = (k: string) => k.replace(/^\.\//, '').replace(/\.[tj]sx?$/, '');
  const order = [...keys.filter((k) => FIRST.includes(name(k))).sort((a, b) => FIRST.indexOf(name(a)) - FIRST.indexOf(name(b))), ...keys.filter((k) => !FIRST.includes(name(k)))];
  let i = 0;
  const next = () => { if (i >= order.length) return; const k = order[i++]; Promise.resolve().then(() => ctx(k)).catch(() => {}).finally(() => idle(next)); };
  idle(next);
}
