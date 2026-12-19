import { useCallback, useState } from 'react';
import { useFocusEffect, useLocalSearchParams } from 'expo-router';
import { Text, View } from 'react-native';
import { SUPPORT_EMAIL } from '../src/lib/legal';
import { Header } from '../src/components/Header';
import { Button, Card, Chip, ErrorText, Field, Screen } from '../src/components/ui';
import { useUserId } from '../src/lib/auth';
import { errorText, supabase } from '../src/lib/supabase';
import { c } from '../src/theme';


type Ticket = { id: string; kind: string; subject: string; status: string; created_at: string };

/** Quick support: one box and one button. Every message is saved in the database and alerts the admins. */
export default function Support() {
  const uid = useUserId();
  const params = useLocalSearchParams<{ kind?: string }>();
  const [kind, setKind] = useState<'query' | 'feedback' | 'bug'>(params.kind === 'bug' || params.kind === 'feedback' ? params.kind : 'query');
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);
  const [mine, setMine] = useState<Ticket[]>([]);
  const [err, setErr] = useState<string | null>(null);

  const loadMine = useCallback(async () => {
    const { data } = await supabase.from('support_tickets').select('id,kind,subject,status,created_at').eq('user_id', uid).order('created_at', { ascending: false }).limit(5);
    setMine((data as Ticket[]) ?? []);
  }, [uid]);
  useFocusEffect(useCallback(() => { loadMine(); }, [loadMine]));

  async function send() {
    const text = message.trim();
    setBusy(true); setErr(null);
    // Subject is made from the first words, so the person only has to type one thing.
    const subject = text.replace(/\s+/g, ' ').slice(0, 60);
    const { error } = await supabase.from('support_tickets').insert({ user_id: uid, kind, subject, message: text });
    setBusy(false);
    if (error) return setErr(`Not sent yet: ${errorText(error)} Your text is still here, please tap Send again.`);
    setMessage(''); setSent(true); loadMine();
  }

  return (
    <Screen header={<Header variant="inner" title="Support & feedback" />} withNav={false}>
      {sent ? (
        <Card>
          <Text style={{ color: c.gain, fontWeight: '700' }}>Received. It is saved and the DEDRO team has been alerted.</Text>
          <Button title="Send another" kind="ghost" onPress={() => setSent(false)} />
        </Card>
      ) : (
        <>
          <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap' }}>
            {(['query', 'feedback', 'bug'] as const).map((k) => <Chip key={k} label={k === 'bug' ? 'Report a problem' : k[0].toUpperCase() + k.slice(1)} active={kind === k} onPress={() => setKind(k)} />)}
          </View>
          <Field label="How can we help?" value={message} onChangeText={setMessage} multiline maxLength={4000} placeholder="Type your question or problem" />
          <ErrorText text={err} />
          <Button title="Send" onPress={send} busy={busy} disabled={message.trim().length < 5} />
        </>
      )}
      {mine.length ? (
        <Card>
          <Text style={{ color: c.ink, fontWeight: '700' }}>Your recent messages</Text>
          {mine.map((t) => (
            <View key={t.id} style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 10 }}>
              <Text numberOfLines={1} style={{ color: c.muted, flex: 1 }}>{t.subject}</Text>
              <Text style={{ color: t.status === 'open' ? c.amethystBright : c.gain }}>{t.status === 'open' ? 'Received' : t.status === 'answered' ? 'Answered' : 'Closed'}</Text>
            </View>
          ))}
        </Card>
      ) : null}
      <Card><Text style={{ color: c.muted }}>Or email us</Text><Text selectable style={{ color: c.ink, fontWeight: '600' }}>{SUPPORT_EMAIL}</Text></Card>
    </Screen>
  );
}
