import { useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { Header } from '../src/components/Header';
import { GeminiGlow } from '../src/components/GeminiGlow';
import { Button, Card, ErrorText, Field, Screen } from '../src/components/ui';
import { supabase } from '../src/lib/supabase';
import { c } from '../src/theme';

const STARTERS = [
  'What is equity, in simple words?',
  'How do I spot a fake startup or scam?',
  'How do I earn from Work & Earn on DEDRO?',
];

type M = { role: 'user' | 'assistant'; content: string };

/** AI Mode — talks to the ai-assistant Edge Function. The AI key never reaches the phone. */
export default function AiMode() {
  const [msgs, setMsgs] = useState<M[]>([]);
  const params = useLocalSearchParams<{ q?: string }>();
  const [q, setQ] = useState(typeof params.q === 'string' ? params.q : '');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  async function ask(text?: string) {
    const asked = (text ?? q).trim();
    if (!asked || busy) return;
    const next: M[] = [...msgs, { role: 'user', content: asked }];
    setMsgs(next); setQ(''); setBusy(true); setErr(null);
    const { data, error } = await supabase.functions.invoke('ai-assistant', { body: { messages: next } });
    setBusy(false);
    if (error) { setMsgs(msgs); setQ(asked); setErr('AI Mode could not be reached. Check that the ai-assistant function is deployed in Supabase.'); return; }
    if (data?.error) {
      const why: Record<string, string> = {
        sign_in_required: 'AI Mode needs a full account. Log out and use Continue with Google or email.',
        not_configured: 'AI Mode is not switched on yet (the Gemini key is missing on the server).',
        key_problem: 'The Gemini key was rejected. Please check the key and that it is for the Gemini API.',
        quota: 'The free Gemini limit is used up for now. Please try again in a few minutes.',
        daily_limit: "You've used today's 20 AI questions. Try again tomorrow.",
        unavailable: 'Gemini is not answering right now. Please try again shortly.',
      };
      setMsgs(msgs); setQ(asked);
      setErr(`${why[data.error] ?? 'Something went wrong.'}${data.detail && data.error !== 'daily_limit' ? `\n(${data.detail})` : ''}`);
      return;
    }
    setMsgs([...next, { role: 'assistant', content: String(data?.text ?? '') }]);
  }

  return (
    <Screen header={<View><Header variant="inner" title="AI Mode" /><GeminiGlow height={3} /></View>} withNav={false}>
      {msgs.length === 0 ? (
        <Card>
          <Text style={{ color: c.muted, lineHeight: 18.5 }}>Ask about how startup investing works, what a term means, or how to use DEDRO. Answers are general information, not financial advice.</Text>
          <View style={{ gap: 8, marginTop: 12 }}>
            {STARTERS.map((s) => (
              <Pressable key={s} onPress={() => ask(s)} accessibilityRole="button" style={{ backgroundColor: c.surface2, borderRadius: 12, padding: 10 }}>
                <Text style={{ color: c.ink }}>{s}</Text>
              </Pressable>
            ))}
          </View>
        </Card>
      ) : null}
      {msgs.map((m, i) => (
        <View key={i} style={{ alignSelf: m.role === 'user' ? 'flex-end' : 'flex-start', maxWidth: '88%', backgroundColor: m.role === 'user' ? c.amethyst : c.surface2, borderRadius: 16, padding: 12 }}>
          <Text style={{ color: c.ink, lineHeight: 19.5 }}>{m.role === 'assistant' ? renderBold(m.content) : m.content}</Text>
        </View>
      ))}
      <ErrorText text={err} />
      <Field label="Your question" value={q} onChangeText={setQ} multiline maxLength={2000} />
      {busy ? <View style={{ gap: 6 }}><Text style={{ color: c.muted }}>Thinking…</Text><GeminiGlow height={6} glow /></View> : null}
      <Button title="Ask" onPress={() => ask()} busy={busy} disabled={!q.trim()} />
      {msgs.length > 0 && !busy ? (
        <Pressable onPress={() => { setMsgs([]); setErr(null); }} accessibilityRole="button"><Text style={{ color: c.muted, textAlign: 'center', padding: 8 }}>Start a new chat</Text></Pressable>
      ) : null}
    </Screen>
  );
}

// Turns **bold** markers into real bold text and "* " bullets into "• ".
function renderBold(text: string) {
  return text.replace(/^\* /gm, '• ').split(/(\*\*[^*]+\*\*)/g).map((part, i) =>
    part.startsWith('**') && part.endsWith('**') && part.length > 4
      ? <Text key={i} style={{ fontWeight: '600' }}>{part.slice(2, -2)}</Text>
      : part.replace(/\*([^*]+)\*/g, '$1'),
  );
}
