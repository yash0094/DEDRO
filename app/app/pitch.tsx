import { useState } from 'react';
import { Text } from 'react-native';
import { Header } from '../src/components/Header';
import { Button, Card, Chip, ErrorText, Field, Screen } from '../src/components/ui';
import { useUserId } from '../src/lib/auth';
import { errorText, supabase } from '../src/lib/supabase';
import { pickAndUploadPdf } from '../src/lib/upload';
import { c } from '../src/theme';

const STAGES = ['idea', 'prototype', 'revenue', 'scaling'] as const;

export default function Pitch() {
  const uid = useUserId();
  const [v, setV] = useState({ startup_name: '', problem: '', solution: '', plan: '', contact_email: '', contact_phone: '' });
  const [stage, setStage] = useState<(typeof STAGES)[number]>('idea');
  const [deck, setDeck] = useState<{ path: string; name: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const set = (k: keyof typeof v) => (t: string) => setV({ ...v, [k]: t });

  async function submit() {
    setBusy(true); setErr(null);
    const { error } = await supabase.from('pitches').insert({ user_id: uid, stage, deck_path: deck?.path ?? null, ...v });
    setBusy(false);
    if (error) setErr(errorText(error)); else setDone(true);
  }

  return (
    <Screen header={<Header variant="inner" title="Pitch a startup" />} withNav={false}>
      {done ? <Card><Text style={{ color: c.gain, fontWeight: '700' }}>Pitch submitted. The DEDRO team has been notified and will contact you.</Text></Card> : (
        <>
          <Field label="Startup name" value={v.startup_name} onChangeText={set('startup_name')} />
          <Field label="The problem" value={v.problem} onChangeText={set('problem')} multiline />
          <Field label="Your solution" value={v.solution} onChangeText={set('solution')} multiline />
          <Field label="Plan (market, team, money needed)" value={v.plan} onChangeText={set('plan')} multiline />
          <Text style={{ color: c.muted }}>Stage</Text>
          {STAGES.map((s) => <Chip key={s} label={s[0].toUpperCase() + s.slice(1)} active={stage === s} onPress={() => setStage(s)} />)}
          <Field label="Contact email" value={v.contact_email} onChangeText={set('contact_email')} keyboardType="email-address" autoCapitalize="none" />
          <Field label="Contact phone" value={v.contact_phone} onChangeText={set('contact_phone')} keyboardType="phone-pad" />
          <Button title={deck ? `Deck: ${deck.name}` : 'Attach pitch deck (PDF, optional)'} kind="ghost" onPress={async () => { try { setDeck(await pickAndUploadPdf(uid)); } catch (e) { setErr(errorText(e)); } }} />
          <ErrorText text={err} />
          <Button title="Submit pitch" onPress={submit} busy={busy} disabled={v.startup_name.length < 2 || v.problem.length < 10 || v.solution.length < 10 || !v.contact_email.includes('@')} />
        </>
      )}
    </Screen>
  );
}
