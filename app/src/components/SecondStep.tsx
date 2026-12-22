import { useCallback, useEffect, useState } from 'react';
import { Text, View } from 'react-native';
import { SvgXml } from 'react-native-svg';
import { useAuth } from '../lib/auth';
import { SUPPORT_EMAIL } from '../lib/legal';
import { errorText, supabase } from '../lib/supabase';
import { c, sp } from '../theme';
import { TextAction } from './TextAction';
import { Badge, Button, Card, ErrorText, Field, Notice } from './ui';

type Factor = { id: string; friendly_name?: string; status: string; created_at: string };
const WRONG = /invalid|verification_failed|incorrect|expired/i;

/** The second sign-in step (update 0016): an authenticator app such as Google Authenticator, Microsoft Authenticator or a password manager.
 *  Anyone may turn it on (update 0018); the database then refuses everything until the code is typed. Required for admins.
 *  `gate` shows it as the only thing on the admin screen, `signIn` as the screen after the password. */
export function SecondStep({ gate = false, signIn = false }: { gate?: boolean; signIn?: boolean }) {
  const { aal, profile } = useAuth();
  const [factors, setFactors] = useState<Factor[] | null>(null);
  const [setup, setSetup] = useState<{ id: string; qr: string; secret: string } | null>(null);
  const [codeText, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);
  const load = useCallback(async () => {
    const { data, error } = await supabase.auth.mfa.listFactors();
    if (error) { setErr(errorText(error)); setFactors([]); return; }
    setFactors(((data?.all ?? []) as Factor[]).filter((f) => f.status === 'verified'));
  }, []);
  useEffect(() => { load(); }, [load, aal]);
  const log = async (e: 'verified' | 'failed' | 'enrolled' | 'removed') => { const { data } = await supabase.rpc('log_second_step', { p_event: e }); return String(data ?? ''); };

  async function check(factorId: string, isNew: boolean) {
    const six = codeText.replace(/\D/g, '');
    if (six.length !== 6) return setErr('Type the 6 digits your authenticator app shows.');
    setBusy(true); setErr(null);
    const { data: wait } = await supabase.rpc('second_step_wait');
    if (Number(wait) > 0) { setBusy(false); return setErr(`Too many wrong codes. Try again in ${wait} minute${Number(wait) === 1 ? '' : 's'}.`); }
    const ch = await supabase.auth.mfa.challenge({ factorId });
    const v = ch.error ? ch : await supabase.auth.mfa.verify({ factorId, challengeId: ch.data!.id, code: six });
    setBusy(false);
    if (v.error) {
      const r = await log('failed');
      return setErr(r === 'too_many_codes' ? 'Too many wrong codes. Try again in 15 minutes.' : WRONG.test(v.error.message) ? 'That code is not right, or it changed. Type the code the app shows now.' : errorText(v.error));
    }
    setCode(''); setSetup(null);
    if (isNew) await log('enrolled');
    await log('verified');
    setDone(isNew ? 'The second sign-in step is on. Next time you sign in, DEDRO asks for a code from the app.' : 'Done. You are signed in with the second step.');
    load();
  }
  async function start() {
    setBusy(true); setErr(null); setDone(null);
    const { data, error } = await supabase.auth.mfa.enroll({ factorType: 'totp', friendlyName: `DEDRO ${new Date().toISOString().slice(0, 19).replace('T', ' ')}`, issuer: 'DEDRO' });
    setBusy(false);
    if (error || !data) return setErr(error ? errorText(error) : 'Could not start. Try again.');
    setSetup({ id: data.id, qr: data.totp.qr_code.replace(/^data:image\/svg\+xml;utf-8,/, ''), secret: data.totp.secret });
  }
  async function remove(f: Factor) {
    const { error } = await supabase.auth.mfa.unenroll({ factorId: f.id });
    if (error) return setErr(errorText(error));
    await log('removed'); load();
  }

  if (!factors) return null;
  const admin = profile?.role === 'admin';
  const needCode = factors.length > 0 && aal !== 'aal2';
  return (
    <Card style={{ gap: sp.md }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: sp.sm, flexWrap: 'wrap' }}>
        <Text style={{ color: c.ink, fontWeight: '800', fontSize: 16, flex: 1 }}>Second sign-in step</Text>
        {factors.length ? <Badge label={aal === 'aal2' ? 'On · signed in with it' : 'On'} tone="gain" /> : <Badge label={admin ? 'Required for admins' : 'Off'} tone={admin ? 'caution' : 'neutral'} />}
      </View>
      {gate ? <Notice tone="caution" text={needCode ? 'Admin tools open after the second step. Type the code from your authenticator app.' : 'Admin tools open only with a second sign-in step, so a stolen password alone is not enough. Set it up once (about 2 minutes).'} /> : null}
      {signIn ? <Notice text="Type the 6 digits your authenticator app shows to finish signing in." /> : null}
      {done ? <Notice text={done} /> : null}
      {needCode && !setup ? (
        <>
          <Field label="6-digit code" value={codeText} onChangeText={setCode} keyboardType="number-pad" maxLength={7} autoComplete="one-time-code" textContentType="oneTimeCode" placeholder="123456" />
          <Button title="Confirm code" busy={busy} disabled={codeText.replace(/\D/g, '').length !== 6} onPress={() => check(factors[0].id, false)} />
          <Text style={{ color: c.faint, fontSize: 12.5 }}>Lost your phone? Use your backup app if you added one. Otherwise write to {SUPPORT_EMAIL} from your account's e-mail. After checking it is you, DEDRO removes the old app and you set it up again.</Text>
        </>
      ) : null}
      {!factors.length && !setup ? (
        <>
          <Text style={{ color: c.muted, lineHeight: 20 }}>Install an authenticator app (Google Authenticator, Microsoft Authenticator, or your password manager). DEDRO then asks for its 6-digit code each time you sign in.</Text>
          <Button title="Set up an authenticator app" busy={busy} onPress={start} />
        </>
      ) : null}
      {setup ? (
        <View style={{ gap: sp.md }}>
          <Text style={{ color: c.muted, lineHeight: 20 }}>1. In the authenticator app, add an account and scan this code.</Text>
          <View style={{ alignSelf: 'flex-start', backgroundColor: '#fff', padding: 8, borderRadius: 8 }} accessibilityLabel="QR code to scan with the authenticator app"><SvgXml xml={setup.qr} width={180} height={180} /></View>
          <Text style={{ color: c.muted }} selectable>Cannot scan? Type this key instead: <Text style={{ color: c.ink, fontWeight: '700', letterSpacing: 1 }}>{setup.secret}</Text></Text>
          <Text style={{ color: c.muted, lineHeight: 20 }}>2. Type the 6-digit code the app now shows.</Text>
          <Field label="6-digit code" value={codeText} onChangeText={setCode} keyboardType="number-pad" maxLength={7} autoComplete="one-time-code" textContentType="oneTimeCode" placeholder="123456" />
          <View style={{ flexDirection: 'row', gap: sp.sm }}>
            <Button title="Turn it on" busy={busy} disabled={codeText.replace(/\D/g, '').length !== 6} onPress={() => check(setup.id, true)} style={{ flex: 1 }} />
            <Button title="Cancel" kind="secondary" onPress={() => { setSetup(null); setCode(''); }} style={{ flex: 1 }} />
          </View>
        </View>
      ) : null}
      {factors.length && aal === 'aal2' && !setup ? (
        <View style={{ gap: sp.sm }}>
          {factors.map((f) => (
            <View key={f.id} style={{ flexDirection: 'row', alignItems: 'center', gap: sp.md }}>
              <Text style={{ color: c.ink, flex: 1 }}>{f.friendly_name || 'Authenticator app'} · added {new Date(f.created_at).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })}</Text>
              {factors.length > 1 || !admin ? <TextAction label="Remove" again="Tap again to remove this app" style={{ color: c.faint, fontSize: 12.5 }} onPress={() => remove(f)} /> : null}
            </View>
          ))}
          <Button title="Add a backup app" kind="secondary" size="sm" busy={busy} onPress={start} />
          <Text style={{ color: c.faint, fontSize: 12.5 }}>A backup (a second phone or a password manager) lets you in if you lose this phone.{admin && factors.length === 1 ? ' As an admin you keep at least one app.' : ''}</Text>
        </View>
      ) : null}
      <ErrorText text={err} />
    </Card>
  );
}
