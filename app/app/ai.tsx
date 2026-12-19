import { useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { Header } from '../src/components/Header';
import { GeminiGlow } from '../src/components/GeminiGlow';
import { Badge, Button, Card, ErrorText, Field, ListRow, Notice, Screen, SectionHeader } from '../src/components/ui';
import { supabase } from '../src/lib/supabase';
import { useUserId } from '../src/lib/auth';
import { deleteChat, listChats, saveChat, type SavedChat } from '../src/lib/aiChats';
import { c } from '../src/theme';

/** Workspaces: the same DEDRO AI, with a short context line and starter questions for each job. */
type Ws = 'general' | 'research' | 'documents' | 'business' | 'finance';
const WS: Record<Ws, { label: string; intro: string; context: string; starters: string[] }> = {
  general: { label: 'Assistant', intro: 'Ask about how startup investing works, what a term means, or how to use DEDRO.', context: '',
    starters: ['What is equity, in simple words?', 'How do I spot a fake startup or scam?', 'How do I earn from Work & Earn on DEDRO?'] },
  research: { label: 'Research', intro: 'Get a short brief on a topic: what it is, key players, risks, and questions to ask next.', context: 'Workspace: research. Reply as a short structured brief with headings.',
    starters: ['Brief me on EV charging startups in India', 'What drives food-tech funding right now?', 'Explain the seed to Series A journey'] },
  documents: { label: 'Documents', intro: 'Paste text from a document (a term sheet, pitch, report) and ask for a summary or the key points.', context: 'Workspace: document analysis. The user will paste text; summarise it and list key points and red flags.',
    starters: ['Summarise this text in five bullet points:', 'What are the red flags in this term sheet clause:', 'Explain this paragraph in simple words:'] },
  business: { label: 'Business', intro: 'Plans, pitches, pricing and go-to-market, written as checklists you can act on.', context: 'Workspace: business tools. Give practical, step-by-step output.',
    starters: ['Outline a one-page business plan for a café', 'Write a 60-second pitch for a delivery app', 'How should a new SaaS price its first plan?'] },
  finance: { label: 'Finance', intro: 'Ratios, valuation methods and returns, explained with worked examples.', context: 'Workspace: financial analysis. Show the formula and a worked example.',
    starters: ['How do I calculate CAGR? Show an example', 'Compare DCF and comparables valuation', 'What is a good gross margin for a startup?'] },
};

type M = { role: 'user' | 'assistant'; content: string };

/** AI Mode — talks to the ai-assistant Edge Function. The AI key never reaches the phone. */
export default function AiMode() {
  const uid = useUserId();
  const [msgs, setMsgs] = useState<M[]>([]);
  const [chatId, setChatId] = useState(() => String(Date.now()));
  const [history, setHistory] = useState<SavedChat[]>([]);
  useEffect(() => { listChats(uid).then(setHistory); }, [uid]);
  const params = useLocalSearchParams<{ q?: string; ws?: string }>();
  const wsKey = (Object.keys(WS) as Ws[]).find((k) => k === params.ws) ?? 'general';
  const [ws, setWs] = useState<Ws>(wsKey);
  useEffect(() => { setWs(wsKey); setMsgs([]); setChatId(String(Date.now())); }, [wsKey]);
  const W = WS[ws];
  const [q, setQ] = useState(typeof params.q === 'string' ? params.q : '');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  async function ask(text?: string) {
    const asked = (text ?? q).trim();
    if (!asked || busy) return;
    const next: M[] = [...msgs, { role: 'user', content: asked }];
    setMsgs(next); setQ(''); setBusy(true); setErr(null);
    // The workspace context is added to the first question only; the server and its limits are unchanged.
    const sent = W.context ? next.map((m, i) => (i === 0 ? { ...m, content: `${W.context}\n\n${m.content}` } : m)) : next;
    const { data, error } = await supabase.functions.invoke('ai-assistant', { body: { messages: sent } });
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
    const done: M[] = [...next, { role: 'assistant', content: String(data?.text ?? '') }];
    setMsgs(done);
    await saveChat(uid, { id: chatId, title: done[0].content.slice(0, 80), ws, msgs: done, at: Date.now() });
    listChats(uid).then(setHistory);
  }

  return (
    <Screen header={<Header variant="inner" />} withNav={false}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
        <Text style={{ color: c.ink, fontSize: 28, fontWeight: '800', letterSpacing: -0.5 }}>DEDRO AI</Text>
        <Badge label="Live AI · Gemini" tone="blue" />
        {ws !== 'general' ? <Badge label={W.label} /> : null}
      </View>
      {msgs.length === 0 ? (
        <Card>
          <Text style={{ color: c.muted, lineHeight: 20 }}>{W.intro}</Text>
          <View style={{ gap: 8 }}>
            {W.starters.map((st) => (
              <Pressable key={st} onPress={() => (st.endsWith(':') ? setQ(st + ' ') : ask(st))} accessibilityRole="button"
                style={({ pressed }) => ({ backgroundColor: pressed ? c.elevated : c.input, borderRadius: 10, borderWidth: 1, borderColor: c.lineSubtle, padding: 12, flexDirection: 'row', justifyContent: 'space-between', gap: 8 })}>
                <Text style={{ color: c.ink, flex: 1 }}>{st}</Text><Text style={{ color: c.faint }}>→</Text>
              </Pressable>
            ))}
          </View>
        </Card>
      ) : null}
      {msgs.length === 0 && history.length ? (
        <Card style={{ gap: 0 }}>
          <SectionHeader title="Saved conversations" caption="Kept on this device only" />
          <View style={{ height: 8 }} />
          {history.slice(0, 8).map((h, i) => (
            <ListRow key={h.id} first={i === 0} title={h.title} subtitle={`${WS[(h.ws as Ws)]?.label ?? 'Assistant'} · ${new Date(h.at).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })} · ${h.msgs.length / 2 | 0} replies`}
              onPress={() => { setMsgs(h.msgs); setChatId(h.id); setWs((Object.keys(WS) as Ws[]).includes(h.ws as Ws) ? (h.ws as Ws) : 'general'); setErr(null); }}
              right={<Text onPress={async () => { await deleteChat(uid, h.id); listChats(uid).then(setHistory); }} accessibilityRole="button" accessibilityLabel={`Delete ${h.title}`} style={{ color: c.faint, fontSize: 15, paddingLeft: 10 }}>✕</Text>} />
          ))}
        </Card>
      ) : null}
      {msgs.map((m, i) => (
        <View key={i} style={{ alignSelf: m.role === 'user' ? 'flex-end' : 'flex-start', maxWidth: '88%', backgroundColor: m.role === 'user' ? c.amethystDeep : c.surface, borderWidth: 1, borderColor: m.role === 'user' ? c.amethyst : c.lineSubtle, borderRadius: 14, padding: 14 }}>
          <Text style={{ color: c.ink, lineHeight: 19.5 }}>{m.role === 'assistant' ? renderBold(m.content) : m.content}</Text>
        </View>
      ))}
      <ErrorText text={err} />
      <Field label={ws === 'documents' ? 'Paste text and your question' : 'Your question'} value={q} onChangeText={setQ} multiline maxLength={2000} />
      {busy ? <View style={{ gap: 6 }}><Text style={{ color: c.muted }}>Thinking…</Text><GeminiGlow height={6} glow /></View> : null}
      <Button title="Ask" onPress={() => ask()} busy={busy} disabled={!q.trim()} />
      <Notice text="Answers are general information, not financial advice. 20 questions a day per account." />
      {msgs.length > 0 && !busy ? (
        <Pressable onPress={() => { setMsgs([]); setErr(null); setChatId(String(Date.now())); }} accessibilityRole="button"><Text style={{ color: c.muted, textAlign: 'center', padding: 8 }}>Start a new chat</Text></Pressable>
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
