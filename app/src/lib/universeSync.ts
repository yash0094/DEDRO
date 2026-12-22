import { useEffect } from 'react';
import { useAuth } from './auth';
import { supabase } from './supabase';
import { replacePrefs, useUniversePrefs } from './universeBoot';
import { EMPTY_PREFS, readPrefs } from './universes';

const OWNER = 'dedro.universe.owner';
/** Carries the universe choice between a person's devices, through their own account. Looks only: no records, no permissions. */
export function useUniverseSync() {
  const { session } = useAuth();
  const prefs = useUniversePrefs();
  const uid = session && !session.user.is_anonymous ? session.user.id : null;
  useEffect(() => {
    if (!uid || typeof window === 'undefined' || !window.localStorage) return;
    const account = readPrefs(session!.user.user_metadata?.dedro_universe);
    const before = window.localStorage.getItem(OWNER);
    window.localStorage.setItem(OWNER, uid);
    if (before && before !== uid) { replacePrefs(account.at ? account : EMPTY_PREFS); return; }   // someone else used this device
    if (account.at > prefs.at) { replacePrefs(account); return; }
    if (prefs.at > account.at) { const t = setTimeout(() => { supabase.auth.updateUser({ data: { dedro_universe: prefs } }).catch(() => {}); }, 1500); return () => clearTimeout(t); }
  }, [uid, prefs.at]); // eslint-disable-line react-hooks/exhaustive-deps
}
