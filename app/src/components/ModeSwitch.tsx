import { useAuth } from '../lib/auth';
import { MODES, setMode, useMode, type Mode } from '../lib/mode';
import { supabase } from '../lib/supabase';
import { Pressable, Text, View } from 'react-native';
import { c, sp } from '../theme';
import { onAccent } from '../lib/modeColours';

/** Investor / Founder / User switch. It changes what DEDRO shows first, never what you are allowed to do. */
export function ModeSwitch() {
  const mode = useMode();
  const { uid, refreshProfile } = useAuth();
  const pick = (k: Mode) => { setMode(k); if (uid) supabase.from('profiles').update({ account_type: k }).eq('id', uid).then(() => refreshProfile()); };
  const order: Mode[] = ['investor', 'founder', 'user'];
  return (
    <View accessibilityRole="radiogroup" accessibilityLabel="View mode" style={{ flexDirection: 'row', backgroundColor: c.input, borderRadius: 999, padding: 3, gap: 2 }}>
      {order.map((k) => {
        const on = mode === k;
        return (
          <Pressable key={k} onPress={() => pick(k)} accessibilityRole="radio" aria-checked={on} accessibilityLabel={`${MODES.find((m) => m[0] === k)![1]} mode`}
            style={{ paddingHorizontal: sp.md, paddingVertical: 7, borderRadius: 999, backgroundColor: on ? c.amethyst : 'transparent' }}>
            <Text style={{ color: on ? onAccent : c.muted, fontWeight: '700', fontSize: 12.5 }}>{MODES.find((m) => m[0] === k)![1]}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}
