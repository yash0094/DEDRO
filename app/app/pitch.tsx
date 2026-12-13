import { GuestNotice, useIsGuest } from '../src/components/GuestNotice';
import { useState } from 'react';
import { Text } from 'react-native';
import { Header } from '../src/components/Header';
import { Button, Card, Chip, ErrorText, Field, Screen } from '../src/components/ui';
import { useUserId } from '../src/lib/auth';
import { errorText, supabase } from '../src/lib/supabase';
import { pickAndUploadPdf } from '../src/lib/upload';
import { c } from '../src/theme';

const STAGES = ['idea', 'prototype', 'revenue', 'scaling'] as const;

function PitchInner() {
  const uid = useUserId();
  const [v, setV] = useState({ startup_name: '', problem: '', solution: '', budget: '', contact_email: '', contact_phone: '' });
  const [stage, setStage] = useState<(typeof STAGES)[number]>('idea');
  const [deck, setDeck] = useState<{ path: string; name: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const set = (k: keyof typeof v) => (t: string) => setV({ ...v, [k]: t });

  async function submit() {
    setBusy(true); setErr(null);
    // DEDRO Special request: idea -> startup_name, problem solved -> problem, support needed -> solution, budget -> plan.
    const { budget, ...rest } = v;
    const { error } = await supabase.from('pitches').insert({ user_id: uid, stage, deck_path: deck?.path ?? null, ...rest, plan: `Budget expected: ${budget.trim() || 'not stated'}` });
    setBusy(false);
    if (error) setErr(errorText(error)); else setDone(true);
  }

  return (
    <Screen header={<Header variant="inner" title="DEDRO Special appointment" />} withNav={false}>
      {done ? <Card><Text style={{ color: c.gain, fontWeight: '600' }}>Request sent. The DEDRO team has been notified and will contact you to fix a slot.</Text></Card> : (
        <>
          <Text style={{ color: c.muted, lineHeight: 18.5 }}>Book a DEDRO Special appointment to take your idea forward. The DEDRO team reviews every request.</Text>
          <Field label="Your idea" value={v.startup_name} onChangeText={set('startup_name')} />
          <Field label="What problem does it solve?" value={v.problem} onChangeText={set('problem')} multiline />
          <Field label="Budget expected" value={v.budget} onChangeText={set('budget')} placeholder="e.g. ₹2,00,000" />
          <Field label="What support do you need from DEDRO?" value={v.solution} onChangeText={set('solution')} multiline />
          <Text style={{ color: c.muted }}>Stage</Text>
          {STAGES.map((s) => <Chip key={s} label={s[0].toUpperCase() + s.slice(1)} active={stage === s} onPress={() => setStage(s)} />)}
          <Field label="Contact email" value={v.contact_email} onChangeText={set('contact_email')} keyboardType="email-address" autoCapitalize="none" />
          <Field label="Contact phone" value={v.contact_phone} onChangeText={set('contact_phone')} keyboardType="phone-pad" />
          <Button title={deck ? `Deck: ${deck.name}` : 'Attach pitch deck (PDF, optional)'} kind="ghost" onPress={async () => { try { setDeck(await pickAndUploadPdf(uid)); } catch (e) { setErr(errorText(e)); } }} />
          <ErrorText text={err} />
          <Button title="Request appointment" onPress={submit} busy={busy} disabled={v.startup_name.length < 2 || v.problem.length < 10 || v.solution.length < 10 || !v.contact_email.includes('@')} />
        </>
      )}
    </Screen>
  );
}

export default function Pitch() {
  const isGuest = useIsGuest();
  if (isGuest) return <Screen header={<Header variant="inner" title="DEDRO Special appointment" />} withNav={false}><GuestNotice what="request an appointment" /></Screen>;
  return <PitchInner />;
}
