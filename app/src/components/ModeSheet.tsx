import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { useAuth } from '../lib/auth';
import { activeModes, MODES, pathFor, setMode, useMode, type Mode } from '../lib/mode';
import { errorText, supabase } from '../lib/supabase';
import { c, sp } from '../theme';
import { Glyph } from './icons';
import { Pills, Sheet } from './kit';
import { Badge, Button, ErrorText } from './ui';

const CATEGORIES: [string, string][] = [['individual', 'Individual'], ['angel', 'Angel'], ['vc', 'Venture capital'], ['pe', 'Private equity'], ['institutional', 'Institutional'], ['family_office', 'Family office'], ['corporate', 'Corporate'], ['other', 'Other']];

/**
 * The one mode selector (top bar and More). Switching keeps you signed in, remembers the tab you were on in each environment,
 * and never changes what you are allowed to do. INVESTOR and FOUNDER are switched on once, then they are one tap away.
 */
export function ModeSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { uid, profile, isGuest, refreshProfile } = useAuth();
  const mode = useMode();
  const have = activeModes(profile);
  const [ask, setAsk] = useState<Mode | null>(null);
  const [cat, setCat] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  const go = (m: Mode) => {
    setMode(m);
    if (uid) supabase.from('profiles').update({ account_type: m }).eq('id', uid).then(() => refreshProfile());
    setAsk(null); setErr(null); onClose();
    router.navigate(pathFor(m) as never);
  };
  const activate = async (m: Mode) => {
    if (isGuest) return setErr('Create an account to switch on Investor or Founder.');
    setBusy(true); setErr(null);
    try {
      const { data, error } = await supabase.rpc('activate_mode', { p_mode: m, p_category: m === 'investor' ? cat : '' });
      // Before the database update is run, the function does not exist yet; the choice is still saved on the profile below.
      if (error && !/find the function|does not exist/i.test(error.message)) throw error;
      if (!error && data !== 'ok') throw new Error(String(data));
      await refreshProfile();
      go(m);
    } catch (e) { setErr(errorText(e)); }
    setBusy(false);
  };

  return (
    <Sheet open={open} onClose={() => { setAsk(null); setErr(null); onClose(); }} title="Switch mode" subtitle="Same account and data. Each mode shows its own four tabs.">
      {MODES.map(([k, l, ds, ic]) => {
        const on = mode === k, ready = have.includes(k);
        return (
          <Pressable key={k} onPress={() => (ready ? go(k) : (setAsk(k), setErr(null)))} accessibilityRole="radio" accessibilityState={{ checked: on }}
            accessibilityLabel={`${l}. ${ds}${ready ? '' : ' Not switched on yet.'}`}
            style={{ flexDirection: 'row', alignItems: 'center', gap: sp.md, padding: sp.md, borderRadius: 12, backgroundColor: on || ask === k ? c.active : c.input }}>
            <Glyph name={ic} size={20} color={on ? c.amethystBright : c.faint} />
            <View style={{ flex: 1 }}>
              <Text style={{ color: c.ink, fontWeight: '800', letterSpacing: 0.6 }}>{l.toUpperCase()}</Text>
              <Text style={{ color: c.faint, fontSize: 12 }}>{ds}</Text>
            </View>
            {on ? <Badge label="Current" tone="gain" /> : ready ? null : <Badge label="Switch on" tone="blue" />}
          </Pressable>
        );
      })}
      {ask ? (
        <View style={{ gap: sp.sm, padding: sp.md, borderRadius: 12, backgroundColor: c.surface2 }}>
          <Text style={{ color: c.ink, fontWeight: '700' }}>{ask === 'investor' ? 'Switch on Investor' : 'Switch on Founder'}</Text>
          <Text style={{ color: c.muted, fontSize: 12.5, lineHeight: 18 }}>
            {ask === 'investor'
              ? 'Adds INTEL, DEALS and CAPITAL. Money in DEDRO is simulated. Pick the kind of investor you are.'
              : 'Adds PULSE, VENTURE and EXECUTE. You can run one company or many. Add your first business next.'}
          </Text>
          {ask === 'investor' ? <Pills options={CATEGORIES} value={cat || null} onChange={setCat} /> : null}
          <ErrorText text={err} />
          <Button title={`Switch on ${ask === 'investor' ? 'Investor' : 'Founder'}`} busy={busy} onPress={() => activate(ask)} />
        </View>
      ) : <ErrorText text={err} />}
    </Sheet>
  );
}
