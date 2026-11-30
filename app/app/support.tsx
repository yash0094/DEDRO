import { useState } from 'react';
import { Text } from 'react-native';
import { Header } from '../src/components/Header';
import { Button, Card, Chip, ErrorText, Field, Screen } from '../src/components/ui';
import { useUserId } from '../src/lib/auth';
import { errorText, supabase } from '../src/lib/supabase';
import { c } from '../src/theme';

// Replace with DEDRO's real support contact before launch.
const SUPPORT_EMAIL = 'support@your-domain.example';

export default function Support() {
  const uid = useUserId();
  const [kind, setKind] = useState<'query' | 'feedback' | 'bug'>('query');
  const [subject, setSubject] = useState('');
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  async function send() {
    setBusy(true); setErr(null);
    const { error } = await supabase.from('support_tickets').insert({ user_id: uid, kind, subject: subject.trim(), message: message.trim() });
    setBusy(false);
    if (error) setErr(errorText(error)); else setDone(true);
  }

  return (
    <Screen header={<Header variant="inner" title="Support & feedback" />} withNav={false}>
      <Card><Text style={{ color: c.muted }}>Email us</Text><Text selectable style={{ color: c.ink, fontWeight: '700' }}>{SUPPORT_EMAIL}</Text></Card>
      {done ? <Card><Text style={{ color: c.gain, fontWeight: '700' }}>Thanks — your message reached the DEDRO team.</Text></Card> : (
        <>
          {(['query', 'feedback', 'bug'] as const).map((k) => <Chip key={k} label={k === 'bug' ? 'Report a problem' : k[0].toUpperCase() + k.slice(1)} active={kind === k} onPress={() => setKind(k)} />)}
          <Field label="Subject" value={subject} onChangeText={setSubject} maxLength={120} />
          <Field label="Message" value={message} onChangeText={setMessage} multiline maxLength={4000} />
          <ErrorText text={err} />
          <Button title="Send" onPress={send} busy={busy} disabled={subject.trim().length < 3 || message.trim().length < 5} />
        </>
      )}
    </Screen>
  );
}
