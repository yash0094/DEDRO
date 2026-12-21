import { Platform } from 'react-native';
import { supabase } from './supabase';

// Private error log: tells the admin that something broke and on which screen. It never sends names or typed text,
// and the database blanks out e-mails, ids, long numbers and keys again before it saves the line (see migration 0011).
const IGNORE = /failed to fetch|network request failed|networkerror|load failed|aborted|timed out|jwt expired|not allowed|permission denied|row-level security|rate_limited|sign_in_required/i;
let last = ''; let lastAt = 0;

const here = () => (Platform.OS === 'web' && typeof location !== 'undefined' ? location.pathname : 'phone');

/** Best effort: never throws, never blocks, sends the same problem at most once a minute. */
export function reportError(kind: 'crash' | 'api' | 'auth', e: unknown, screen = here()) {
  const message = (e && typeof e === 'object' && 'message' in e ? String((e as { message: unknown }).message) : String(e ?? '')).slice(0, 300);
  if (!message || IGNORE.test(message)) return;
  const key = kind + screen + message, now = Date.now();
  if (key === last && now - lastAt < 60000) return;
  last = key; lastAt = now;
  supabase.rpc('log_client_error', { p_kind: kind, p_screen: screen, p_message: message, p_device: Platform.OS }).then(() => {}, () => {});
}

/** Website: also notice errors that no screen caught. */
export function watchErrors() {
  if (Platform.OS !== 'web' || typeof window === 'undefined') return;
  window.addEventListener('error', (ev) => reportError('crash', ev.error ?? ev.message));
  window.addEventListener('unhandledrejection', (ev) => reportError('crash', ev.reason));
}
