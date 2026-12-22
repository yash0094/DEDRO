import { useLocalSearchParams } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { Platform, Pressable, Text, TextInput, View } from 'react-native';
import { Header } from '../src/components/Header';
import { Sheet } from '../src/components/kit';
import { Badge, Button, Card, ErrorText, Field, ListRow, Notice, PageTitle, Screen, SectionHeader } from '../src/components/ui';
import { deleteChat, listChats, saveChat, type SavedChat } from '../src/lib/aiChats';
import { useAuth } from '../src/lib/auth';
import { download } from '../src/lib/download';
import { supabase } from '../src/lib/supabase';
import { c, r, sp } from '../src/theme';

/** Workspaces: the same DEDRO AI with a short context line and starter questions for each job. */
type Ws = 'general' | 'research' | 'documents' | 'finance' | 'business';
const WS: Record<Ws, { label: string; intro: string; context: string; starters: string[] }> = {
  general: { label: 'Assistant', intro: 'Ask about startups, investing terms, careers, or how to use DEDRO.', context: '',
    starters: ['What is equity, in simple words?', 'How do I spot a fake startup or scam?', 'Summarise what a term sheet is'] },
  research: { label: 'Research', intro: 'Get a short brief: what it is, key players, risks, and questions to ask next.', context: 'Workspace: research. Reply as a short structured brief with headings and, where you can, name sources.',
    starters: ['Brief me on EV charging startups in India', 'What drives fintech funding right now?', 'Explain the seed to Series A journey'] },
  documents: { label: 'Documents', intro: 'Paste text from a document, or attach a text file, and ask for a summary or the key points.', context: 'Workspace: document analysis. The user pastes text; summarise it, list key points and red flags.',
    starters: ['Summarise this in five bullet points:', 'What are the red flags in this clause:', 'Explain this paragraph in simple words:'] },
  finance: { label: 'Finance', intro: 'Ratios, valuation and returns, explained with worked examples.', context: 'Workspace: financial analysis. Show the formula and a worked example in rupees.',
    starters: ['How do I calculate CAGR? Show an example', 'Compare DCF and comparables valuation', 'What is a healthy runway for a startup?'] },
  business: { label: 'Business', intro: 'Plans, pitches, pricing and go-to-market, as checklists you can act on.', context: 'Workspace: business tools. Give practical, step-by-step output.',
    starters: ['Outline a one-page business plan for a café', 'Write a 60-second pitch for a delivery app', 'How should a new SaaS price its first plan?'] },
};
type M = { role: 'user' | 'assistant'; content: string };
const WHY: Record<string, string> = {
  sign_in_required: 'The AI needs an account. Guests can create one from Security.', not_configured: 'The AI is not switched on yet on the server.',
  key_problem: 'The server AI key was rejected.', quota: 'The free AI limit is used up for now. Try again in a few minutes.',
  daily_limit: "You've used today's 20 AI questions. Try again tomorrow.", unavailable: 'The AI is not answering right now. Try again shortly.',
};

function bold(text: string) {
  return text.replace(/^\* /gm, '• ').split(/(\*\*[^*]+\*\*)/g).map((p, i) => (p.startsWith('**') && p.endsWith('**') && p.length > 4 ? <Text key={i} style={{ fontWeight: '800', color: c.ink }}>{p.slice(2, -2)}</Text> : p.replace(/\*([^*]+)\*/g, '$1')));
}

export default function Ai() {
  const { uid } = useAuth();
  const params = useLocalSearchParams<{ q?: string; ws?: string }>();
  const wsKey = (Object.keys(WS) as Ws[]).find((k) => k === params.ws) ?? 'general';
  const [ws, setWs] = useState<Ws>(wsKey);
  const [msgs, setMsgs] = useState<M[]>([]);
  const [q, setQ] = useState(typeof params.q === 'string' ? params.q : '');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [chatId, setChatId] = useState(() => String(Date.now()));
  const [history, setHistory] = useState<SavedChat[]>([]);
  const [showHistory, setShowHistory] = useState(false);
  const [find, setFind] = useState('');
  const [rename, setRename] = useState<SavedChat | null>(null);
  const [newName, setNewName] = useState('');
  const turn = useRef(0);
  const W = WS[ws];
  useEffect(() => { listChats(uid).then(setHistory); }, [uid]);
  useEffect(() => { setWs(wsKey); setMsgs([]); setChatId(String(Date.now())); }, [wsKey]);
  useEffect(() => { if (typeof params.q === 'string' && params.q.trim()) setQ(params.q); }, [params.q]);

  async function ask(text?: string, base: M[] = msgs) {
    const asked = (text ?? q).trim();
    if (!asked || busy) return;
    const next: M[] = [...base, { role: 'user', content: asked }];
    setMsgs(next); setQ(''); setBusy(true); setErr(null);
    const my = ++turn.current;
    const sent = W.context ? next.map((m, i) => (i === 0 ? { ...m, content: `${W.context}\n\n${m.content}` } : m)) : next;
    const { data, error } = await supabase.functions.invoke('ai-assistant', { body: { messages: sent } });
    if (my !== turn.current) return; // stopped
    setBusy(false);
    if (error || data?.error) { setMsgs(base); setQ(asked); setErr(error ? 'The AI could not be reached.' : WHY[data.error] ?? 'Something went wrong.'); return; }
    const done: M[] = [...next, { role: 'assistant', content: String(data?.text ?? '') }];
    setMsgs(done);
    const prev = history.find((h) => h.id === chatId);
    await saveChat(uid, { id: chatId, title: prev?.title ?? done[0].content.slice(0, 70), ws, msgs: done, at: Date.now() });
    listChats(uid).then(setHistory);
  }
  const stop = () => { turn.current++; setBusy(false); setMsgs((m) => (m.length && m[m.length - 1].role === 'user' ? m.slice(0, -1) : m)); };
  const regenerate = () => { const lastUser = [...msgs].reverse().find((m) => m.role === 'user'); if (!lastUser) return; const i = msgs.lastIndexOf(lastUser); ask(lastUser.content, msgs.slice(0, i)); };
  const newChat = () => { setMsgs([]); setErr(null); setChatId(String(Date.now())); };
  function attach() {
    if (Platform.OS !== 'web' || typeof document === 'undefined') return;
    const input = document.createElement('input'); input.type = 'file'; input.accept = '.txt,.md,.csv,text/plain';
    input.onchange = async () => { const f = input.files?.[0]; if (!f) return; if (f.size > 60000) return setErr('Text files up to 60 KB.'); setQ(`${q ? q + '\n\n' : ''}${(await f.text()).slice(0, 3500)}`); };
    input.click();
  }
  const exportChat = (h: SavedChat) => download(`dedro-ai-${h.id}.txt`, h.msgs.map((m) => `${m.role === 'user' ? 'You' : 'DEDRO AI'}: ${m.content}`).join('\n\n'));
  const shownHistory = history.filter((h) => !find.trim() || h.title.toLowerCase().includes(find.trim().toLowerCase()));

  return (
    <Screen header={<Header variant="inner" />} withNav={false}>
      <PageTitle title="DEDRO AI" badge={`Live AI · ${W.label}`}>
        <Button title="New chat" size="sm" kind="secondary" onPress={newChat} />
        <Button title={`History ${history.length}`} size="sm" kind="secondary" onPress={() => setShowHistory(true)} />
      </PageTitle>
      {msgs.length === 0 ? (
        <Card>
          <Text style={{ color: c.muted, lineHeight: 20 }}>{W.intro}</Text>
          {W.starters.map((st) => (
            <Pressable key={st} onPress={() => (st.endsWith(':') ? setQ(st + ' ') : ask(st))} accessibilityRole="button"
              style={({ pressed }) => ({ backgroundColor: pressed ? c.elevated : c.input, borderRadius: r.sm + 2, borderWidth: 0, borderColor: c.lineSubtle, padding: 12, flexDirection: 'row', gap: 8 })}>
              <Text style={{ color: c.ink, flex: 1 }}>{st}</Text><Text style={{ color: c.faint }}>→</Text>
            </Pressable>
          ))}
        </Card>
      ) : null}
      {msgs.map((m, i) => (
        <View key={i} style={{ alignSelf: m.role === 'user' ? 'flex-end' : 'flex-start', maxWidth: '90%', backgroundColor: m.role === 'user' ? c.amethystDeep : c.surface, borderWidth: 0, borderColor: m.role === 'user' ? c.amethyst : c.lineSubtle, borderRadius: r.md, padding: 14 }}>
          <Text style={{ color: m.role === 'user' ? c.ink : c.muted, lineHeight: 21 }} selectable>{m.role === 'assistant' ? bold(m.content) : m.content}</Text>
          {m.role === 'assistant' ? <Text style={{ color: c.faint, fontSize: 11, marginTop: 8 }}>AI suggestion · not checked by DEDRO</Text> : null}
        </View>
      ))}
      {busy ? <View style={{ flexDirection: 'row', alignItems: 'center', gap: sp.md }} accessibilityLiveRegion="polite"><Text style={{ color: c.faint }}>Thinking…</Text><Dots /><Button title="Stop" size="sm" kind="secondary" onPress={stop} /></View> : null}
      {!busy && msgs.length > 1 ? <View style={{ flexDirection: 'row', gap: sp.sm }}><Button title="Regenerate" size="sm" kind="secondary" onPress={regenerate} /><Button title="Copy chat" size="sm" kind="secondary" onPress={() => exportChat({ id: chatId, title: '', ws, msgs, at: 0 })} /></View> : null}
      <ErrorText text={err} />
      <Field label={ws === 'documents' ? 'Paste text and your question' : 'Your question'} value={q} onChangeText={setQ} multiline maxLength={4000} />
      <View style={{ flexDirection: 'row', gap: sp.sm }}>
        <Button title="Ask" onPress={() => ask()} busy={busy} disabled={!q.trim()} style={{ flex: 1 }} />
        {Platform.OS === 'web' ? <Button title="Attach text file" kind="secondary" onPress={attach} /> : null}
      </View>
      <Notice text="Answers are general information from Gemini, not financial advice. 20 questions a day, more with Pro (see Membership). Chats are saved on this device only." />

      <Sheet open={showHistory} onClose={() => setShowHistory(false)} title="Saved conversations" subtitle="On this device only">
        <TextInput value={find} onChangeText={setFind} placeholder="Search chats" placeholderTextColor={c.faint} style={{ minHeight: 44, borderRadius: r.sm + 2, borderWidth: 0, borderColor: c.line, backgroundColor: c.input, color: c.ink, paddingHorizontal: 12 }} />
        {shownHistory.length === 0 ? <Text style={{ color: c.faint }}>No saved chats.</Text> : shownHistory.map((h, i) => (
          <ListRow key={h.id} first={i === 0} title={h.title} subtitle={`${WS[h.ws as Ws]?.label ?? 'Assistant'} · ${new Date(h.at).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })}`}
            onPress={() => { setMsgs(h.msgs); setChatId(h.id); setWs((Object.keys(WS) as Ws[]).includes(h.ws as Ws) ? (h.ws as Ws) : 'general'); setShowHistory(false); }}
            right={<View style={{ flexDirection: 'row', gap: 10 }}>
              <Text onPress={() => { setRename(h); setNewName(h.title); }} style={{ color: c.amethystBright, fontSize: 12.5 }}>Rename</Text>
              <Text onPress={() => exportChat(h)} style={{ color: c.amethystBright, fontSize: 12.5 }}>Export</Text>
              <Text onPress={async () => { await deleteChat(uid, h.id); listChats(uid).then(setHistory); }} style={{ color: c.loss, fontSize: 12.5 }}>Delete</Text>
            </View>} />
        ))}
      </Sheet>
      <Sheet open={!!rename} onClose={() => setRename(null)} title="Rename chat">
        <Field label="Name" value={newName} onChangeText={setNewName} maxLength={70} />
        <Button title="Save" disabled={!newName.trim()} onPress={async () => { await saveChat(uid, { ...rename!, title: newName.trim() }); setRename(null); listChats(uid).then(setHistory); }} />
      </Sheet>
      <SectionHeader title="" />
      <Badge label="Gemini via a DEDRO server function; your key never reaches the app" />
    </Screen>
  );
}

/** Three small cyan dots that breathe while the answer is written (website: CSS, see webPolish.ts; still with reduced motion). */
function Dots() {
  return (
    <View style={{ flexDirection: 'row', gap: 4 }} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      {['1', '2', '3'].map((k) => <View key={k} {...({ dataSet: { dedroDot: k } } as object)} style={{ width: 5, height: 5, borderRadius: 3, backgroundColor: c.amethystBright, opacity: 0.6 }} />)}
    </View>
  );
}
