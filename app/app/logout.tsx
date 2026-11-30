import { useState } from 'react';
import { Text } from 'react-native';
import { Header } from '../src/components/Header';
import { Button, Chip, ErrorText, Field, Screen } from '../src/components/ui';
import { useUserId } from '../src/lib/auth';
import { errorText, supabase } from '../src/lib/supabase';
import { c } from '../src/theme';

const REASONS = ['Taking a break', 'Switching device', 'Privacy', "Didn't find what I needed"];

export default function Logout() {
  const uid = useUserId();
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  async function out() {
    setBusy(true);
    if (reason.trim()) await supabase.from('logout_feedback').insert({ user_id: uid, reason: reason.trim().slice(0, 300) });
    const { error } = await supabase.auth.signOut();
    setBusy(false);
    if (error) setErr(errorText(error)); // on success the auth gate returns to sign-in
  }

  return (
    <Screen header={<Header variant="inner" title="Log out" />} withNav={false}>
      <Text style={{ color: c.muted }}>Before you go — why are you logging out? (optional)</Text>
      <Text style={{ color: c.muted, fontSize: 12 }}>If you joined with Quick start (no email), logging out ends that account — you'll start fresh next time.</Text>
      {REASONS.map((r) => <Chip key={r} label={r} active={reason === r} onPress={() => setReason(r)} />)}
      <Field label="Or in your words" value={REASONS.includes(reason) ? '' : reason} onChangeText={setReason} maxLength={300} />
      <ErrorText text={err} />
      <Button title="Log out" kind="danger" onPress={out} busy={busy} />
    </Screen>
  );
}
