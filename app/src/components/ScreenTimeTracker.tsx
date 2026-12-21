import { useEffect, useRef, useState } from 'react';
import { AppState } from 'react-native';
import { useAuth } from '../lib/auth';
import { onSharingChange, ScreenClock } from '../lib/screenTime';
import { supabase } from '../lib/supabase';

/**
 * Invisible. Only when the person switched on "Share my screen time" (Security), it counts the seconds DEDRO is open
 * and sends them to the database once a minute and when the app goes to the background. Does nothing for everyone else.
 */
export function ScreenTimeTracker() {
  const { uid, isGuest } = useAuth();
  const [on, setOn] = useState(false);
  const clock = useRef(new ScreenClock());

  // Is sharing on for this person?
  useEffect(() => {
    clock.current.reset(); setOn(false);
    if (!uid || isGuest) return;
    let live = true;
    supabase.from('screen_time_consent').select('enabled').eq('user_id', uid).maybeSingle().then(({ data }) => { if (live) setOn(!!data?.enabled); });
    const off = onSharingChange((v) => { clock.current.reset(); setOn(v); });
    return () => { live = false; off(); };
  }, [uid, isGuest]);

  // Count and send.
  useEffect(() => {
    if (!on) return;
    const k = clock.current;
    let sending = false;
    const flush = async () => {
      if (sending) return;
      let n = k.take(300);
      sending = true;
      while (n > 0) {
        const { error } = await supabase.rpc('log_screen_time', { p_seconds: n });
        if (error) { k.giveBack(n); break; } // try again next minute
        n = k.take(300);
      }
      sending = false;
    };
    if (AppState.currentState === 'active') k.start(Date.now());
    const timer = setInterval(() => { k.tick(Date.now()); flush(); }, 60_000);
    const sub = AppState.addEventListener('change', (s) => {
      if (s === 'active') k.start(Date.now());
      else { k.stop(Date.now()); flush(); }
    });
    return () => { clearInterval(timer); sub.remove(); k.stop(Date.now()); flush(); };
  }, [on]);

  return null;
}
