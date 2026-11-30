import { useState } from 'react';
import { Text, View } from 'react-native';
import { Header } from '../src/components/Header';
import { Button, Card, ErrorText, Field, Screen } from '../src/components/ui';
import { supabase } from '../src/lib/supabase';
import { c } from '../src/theme';

type M = { role: 'user' | 'assistant'; content: string };

/** AI Mode — talks to the ai-assistant Edge Function. The AI key never reaches the phone. */
export default function AiMode() {
  const [msgs, setMsgs] = useState<M[]>([]);
  const [q, setQ] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  async function ask() {
    const next: M[] = [...msgs, { role: 'user', content: q.trim() }];
    setMsgs(next); setQ(''); setBusy(true); setErr(null);
    const { data, error } = await supabase.functions.invoke('ai-assistant', { body: { messages: next } });
    setBusy(false);
    if (error) { setErr('AI Mode is unavailable right now. If this keeps happening, the server key may not be configured.'); return; }
    setMsgs([...next, { role: 'assistant', content: String(data?.text ?? '') }]);
  }

  return (
    <Screen header={<Header variant="inner" title="AI Mode" />} withNav={false}>
      {msgs.length === 0 ? <Card><Text style={{ color: c.muted, lineHeight: 20 }}>Ask about how startup investing works, what a term means, or how to use DEDRO. Answers are general information, not financial advice.</Text></Card> : null}
      {msgs.map((m, i) => (
        <View key={i} style={{ alignSelf: m.role === 'user' ? 'flex-end' : 'flex-start', maxWidth: '88%', backgroundColor: m.role === 'user' ? c.amethyst : c.surface2, borderRadius: 16, padding: 12 }}>
          <Text style={{ color: c.ink, lineHeight: 21 }}>{m.content}</Text>
        </View>
      ))}
      <ErrorText text={err} />
      <Field label="Your question" value={q} onChangeText={setQ} multiline maxLength={2000} />
      <Button title="Ask" onPress={ask} busy={busy} disabled={!q.trim()} />
    </Screen>
  );
}
