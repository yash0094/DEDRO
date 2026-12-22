import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { LogoMark } from '../src/components/Logo';
import { Button, Card, ErrorText, Notice, Screen } from '../src/components/ui';
import { useAuth } from '../src/lib/auth';
import { TERMS_VERSION } from '../src/lib/legal';
import { rpcOk, supabase } from '../src/lib/supabase';
import { c, r, sp } from '../src/theme';
import { onAccent } from '../src/lib/modeColours';

/** Everyone with an account agrees to the Terms and Privacy Policy once (and again when the version changes). */
export default function AcceptTerms() {
  const { refreshProfile } = useAuth();
  const [yes, setYes] = useState(false);
  const [adult, setAdult] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  async function go() {
    setBusy(true); setErr(null);
    const e = (await rpcOk('accept_terms', { v: TERMS_VERSION })) ?? (await rpcOk('confirm_adult'));
    if (e) { setBusy(false); return setErr(e); }
    await refreshProfile(); setBusy(false);
    router.replace('/');
  }
  return (
    <Screen withNav={false}>
      <View style={{ width: '100%', maxWidth: 460, alignSelf: 'center', gap: sp.lg, paddingTop: sp.xl }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
          <LogoMark size={34} />
          <Text style={{ color: c.ink, fontSize: 16, fontWeight: '800', letterSpacing: 5 }}>DEDRO</Text>
        </View>
        <Text style={{ color: c.ink, fontSize: 24, fontWeight: '800' }}>One quick thing</Text>
        <Text style={{ color: c.muted, lineHeight: 21 }}>Please read how DEDRO works and how we look after your data. It takes two minutes.</Text>
        <Card style={{ gap: 0 }}>
          <Pressable onPress={() => router.push('/terms')} accessibilityRole="link" style={{ paddingVertical: 12 }}><Text style={{ color: c.amethystBright, fontWeight: '700' }}>Read the Terms of use</Text></Pressable>
          <Pressable onPress={() => router.push('/privacy')} accessibilityRole="link" style={{ paddingVertical: 12 }}><Text style={{ color: c.amethystBright, fontWeight: '700' }}>Read the Privacy Policy</Text></Pressable>
        </Card>
        <Notice text="All money in DEDRO is demo money for now. Nothing here is real rupees, and DEDRO does not give investment advice." />
        <Pressable onPress={() => setYes(!yes)} accessibilityRole="checkbox" aria-checked={yes} style={{ flexDirection: 'row', gap: 12, alignItems: 'center' }}>
          <View style={{ width: 26, height: 26, borderRadius: r.sm, borderWidth: 2, borderColor: c.amethystBright, backgroundColor: yes ? c.amethyst : c.input, alignItems: 'center', justifyContent: 'center' }}>
            {yes ? <Text style={{ color: onAccent, fontWeight: '900', fontSize: 16 }}>✓</Text> : null}
          </View>
          <Text style={{ color: c.ink, flex: 1, lineHeight: 20 }}>I have read and agree to the Terms of use and the Privacy Policy.</Text>
        </Pressable>
        <Pressable onPress={() => setAdult(!adult)} accessibilityRole="checkbox" aria-checked={adult} style={{ flexDirection: 'row', gap: 12, alignItems: 'center' }}>
          <View style={{ width: 26, height: 26, borderRadius: r.sm, borderWidth: 2, borderColor: c.amethystBright, backgroundColor: adult ? c.amethyst : c.input, alignItems: 'center', justifyContent: 'center' }}>
            {adult ? <Text style={{ color: onAccent, fontWeight: '900', fontSize: 16 }}>✓</Text> : null}
          </View>
          <Text style={{ color: c.ink, flex: 1, lineHeight: 20 }}>I am 18 years old or older. DEDRO is only for adults.</Text>
        </Pressable>
        <ErrorText text={err} />
        <Button title="Agree and continue" busy={busy} disabled={!yes || !adult} onPress={go} />
        <Button title="No thanks, sign out" kind="secondary" onPress={async () => { await supabase.auth.signOut(); router.replace('/sign-in'); }} />
      </View>
    </Screen>
  );
}
