import { useEffect, useRef, useState } from 'react';
import { AppState, StyleSheet, Text, View } from 'react-native';
import { useAuth } from '../lib/auth';
import { getLockDelay, lockEnabled, shouldRelock, supported, unlock } from '../lib/applock';
import { supabase } from '../lib/supabase';
import { c, sp } from '../theme';
import { LogoMark } from './Logo';
import { Button } from './ui';

/**
 * Covers the whole app until the phone's fingerprint, face, PIN, pattern or password is confirmed.
 * Locks when the app opens and every time you come back to it (or after 30 seconds away, if you chose that). Phones only; signed-in people only.
 */
export function AppLock() {
  const { session } = useAuth();
  const [locked, setLocked] = useState(supported);
  const [checked, setChecked] = useState(false);
  const away = useRef<number | null>(null);
  const busy = useRef(false);
  const unlockedAt = useRef<number | null>(null);

  const tryUnlock = async () => {
    if (busy.current) return;
    busy.current = true;
    const ok = await unlock();
    busy.current = false;
    if (ok) { unlockedAt.current = Date.now(); away.current = null; setLocked(false); }
  };

  // First open (once signed in): lock only if the setting is on and the phone has a screen lock.
  const started = useRef(false);
  useEffect(() => {
    if (!supported || !session || started.current) return;
    started.current = true;
    lockEnabled().then((on) => { setChecked(true); if (!on) setLocked(false); else tryUnlock(); });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [session]);

  // Back from the background: lock again (every time, or after 30 seconds away, as chosen in Security).
  const isLocked = useRef(locked);
  isLocked.current = locked;
  useEffect(() => {
    if (!supported) return;
    const sub = AppState.addEventListener('change', async (s) => {
      if (s === 'background') { if (!busy.current && !isLocked.current) away.current = Date.now(); return; }
      if (s !== 'active' || isLocked.current || busy.current) return;
      const delay = await getLockDelay();
      if (shouldRelock({ awayAt: away.current, now: Date.now(), delay, unlockedAt: unlockedAt.current })) {
        away.current = null;
        if (await lockEnabled()) { setLocked(true); tryUnlock(); }
      }
    });
    return () => sub.remove();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  if (!supported || !session || !locked) return null;
  return (
    <View style={st.root} accessibilityViewIsModal>
      <LogoMark size={64} />
      <Text style={st.brand}>DEDRO</Text>
      <Text style={st.text}>{checked ? 'Locked. Use your fingerprint, face or phone PIN to open.' : ' '}</Text>
      {checked ? <Button title="Unlock" onPress={tryUnlock} style={{ minWidth: 200 }} /> : null}
      {checked ? <Button title="Sign out instead" kind="secondary" onPress={async () => { await supabase.auth.signOut(); setLocked(false); }} style={{ minWidth: 200 }} /> : null}
    </View>
  );
}

const st = StyleSheet.create({
  root: { ...StyleSheet.absoluteFillObject, backgroundColor: c.obsidian, alignItems: 'center', justifyContent: 'center', gap: sp.md, zIndex: 1000, elevation: 1000, padding: sp.xl },
  brand: { color: c.ink, fontSize: 22, fontWeight: '800', letterSpacing: 8, marginTop: 4 },
  text: { color: c.muted, fontSize: 14, textAlign: 'center', marginBottom: sp.sm },
});
