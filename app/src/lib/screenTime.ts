/** Screen time sharing ("parental control"). Pure helpers, so they can be tested without a phone. */

/** Adds up the seconds the app was open. A gap longer than MAX_GAP_MS between two ticks (phone asleep, timer frozen) counts only MAX_GAP_MS. */
export const MAX_GAP_MS = 90_000;
export class ScreenClock {
  private last: number | null = null;
  private pending = 0; // whole seconds not yet sent
  private frac = 0;
  /** The app came to the front. */
  start(now: number) { if (this.last == null) this.last = now; }
  /** Count the time since the last tick (call every minute and when the app goes to the background). */
  tick(now: number) {
    if (this.last == null) return;
    const gap = Math.max(0, Math.min(now - this.last, MAX_GAP_MS));
    this.last = now;
    const total = this.frac + gap / 1000;
    const whole = Math.floor(total);
    this.pending += whole; this.frac = total - whole;
  }
  /** The app went to the background. */
  stop(now: number) { this.tick(now); this.last = null; }
  get running() { return this.last != null; }
  get waiting() { return this.pending; }
  /** Takes up to `max` seconds to send. Give them back with `giveBack` if the send failed. */
  take(max = 300) { const n = Math.min(this.pending, max); this.pending -= n; return n; }
  giveBack(n: number) { this.pending = Math.min(this.pending + n, 3600); }
  reset() { this.last = null; this.pending = 0; this.frac = 0; }
}

/** 3725 -> "1h 02m". Under a minute shows "0m". */
export function fmtDuration(seconds: number) {
  const s = Math.max(0, Math.floor(seconds));
  const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60);
  return h > 0 ? `${h}h ${String(m).padStart(2, '0')}m` : `${m}m`;
}

type Listener = (on: boolean) => void;
const listeners = new Set<Listener>();
/** Lets the Security screen tell the tracker that sharing was switched on or off. */
export function onSharingChange(cb: Listener) { listeners.add(cb); return () => { listeners.delete(cb); }; }
export function announceSharing(on: boolean) { listeners.forEach((l) => l(on)); }
