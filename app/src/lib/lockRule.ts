/** App lock timing rules. Pure, so they can be tested without a phone. */
/** 'now' = ask every time you come back to the app. '30s' = only if you were away for 30 seconds or more (handy when you pick a photo). */
export type LockDelay = 'now' | '30s';
export const delayMs = (d: LockDelay) => (d === '30s' ? 30_000 : 0);
/** Should the lock close again now? `awayAt` is when the app went to the background, `unlockedAt` when it was last unlocked. */
export function shouldRelock(opts: { awayAt: number | null; now: number; delay: LockDelay; unlockedAt: number | null }) {
  if (opts.awayAt == null) return false;
  if (opts.unlockedAt != null && opts.now - opts.unlockedAt < 1500) return false; // the unlock sheet itself flickers the app state
  return opts.now - opts.awayAt >= delayMs(opts.delay) && opts.now >= opts.awayAt;
}
