import { useState } from 'react';
import { Linking, Text } from 'react-native';
import { Header } from '../src/components/Header';
import { ago, Pills } from '../src/components/kit';
import { Badge, Button, Card, ErrorText, Field, ListRow, PageTitle, Screen, SectionHeader } from '../src/components/ui';
import { useAuth } from '../src/lib/auth';
import { errorText, supabase } from '../src/lib/supabase';
import { rows, useLoad } from '../src/lib/useLoad';
import { c, sp } from '../src/theme';

const EMAIL = 'mdq793@gmail.com';
const FAQ: [string, string][] = [
  ['Is the money real?', 'No. The wallet uses simulated money with real-world limits. Nothing is paid in or out.'],
  ['Are market prices live?', 'No. Markets, the ticker and watchlist prices are simulated and labelled so.'],
  ['How does a company get approved?', 'Register it from My companies. A DEDRO admin checks it before it becomes public.'],
  ['Who can message me?', 'Only people you have connected with.'],
  ['Where are my AI chats stored?', 'On your device only, separately for each account.'],
  ['How do I delete my account?', 'Settings › Security › Delete account.'],
  ['What is DEDRO Special?', 'Founder meetups organised by the DEDRO team. Find them in the Meetups tab and register for free.'],
  ['How do I pitch an idea?', 'Open Ideas and tap Pitch your idea. Only a name, the problem and your solution are needed.'],
  ['Who sees that I am interested in an idea?', 'Only the idea creator sees your name and note. Everyone else sees just the number.'],
  ['What is KYC and is it required?', 'An identity check reviewed by the DEDRO team. It is optional and gives you a KYC verified badge. More › KYC.'],
  ['How do I partner with DEDRO?', 'Send a Partnership or Business enquiry below. The team replies here in the app.'],
];
const KINDS: [string, string][] = [['question', 'Question'], ['problem', 'Report an issue'], ['partnership', 'Partnership'], ['business', 'Business collaboration'], ['feedback', 'Feedback']];
const LABEL = Object.fromEntries(KINDS);

/** Help centre: searchable FAQ, support tickets with replies, and email. */
export default function Support() {
  const { uid } = useAuth();
  const [find, setFind] = useState('');
  const [open, setOpen] = useState<number | null>(null);
  const [kind, setKind] = useState('question');
  const [msg, setMsg] = useState('');
  const [err, setErr] = useState<string | null>(null);
  const t = useLoad(async () => rows(await supabase.from('support_tickets').select('*').eq('user_id', uid).order('created_at', { ascending: false })) as { id: string; kind: string; message: string; status: string; reply: string; created_at: string }[], [uid]);
  const faq = FAQ.filter(([q, a]) => !find.trim() || `${q} ${a}`.toLowerCase().includes(find.trim().toLowerCase()));
  async function send() { const { error } = await supabase.from('support_tickets').insert({ kind, message: msg.trim() }); if (error) setErr(errorText(error)); else { setMsg(''); setErr(null); t.reload(); } }
  return (
    <Screen header={<Header variant="inner" />} withNav={false}>
      <ErrorText text={t.err} />
      <PageTitle title="Contact and support" icon="help" subtitle="Ask the DEDRO team anything. Answers to common questions are below." />
      <Card style={{ gap: sp.sm }}>
        <SectionHeader title="Message the DEDRO team" caption="We read every message and reply here and in your notifications." />
        <Pills value={kind} onChange={setKind} options={KINDS} />
        <Field label="Message" value={msg} onChangeText={setMsg} multiline maxLength={2000} />
        <ErrorText text={err} />
        <Button title="Send" disabled={msg.trim().length < 5} onPress={send} />
        <Text onPress={() => Linking.openURL(`mailto:${EMAIL}`).catch(() => {})} style={{ color: c.amethystBright }}>Or email {EMAIL}</Text>
      </Card>
      <SectionHeader title="Common questions" />
      <Field label="Search help" value={find} onChangeText={setFind} />
      <Card style={{ gap: 0 }}>
        {faq.map(([q, a], i) => <ListRow key={q} first={i === 0} title={q} subtitle={open === i ? a : undefined} onPress={() => setOpen(open === i ? null : i)} right={<Text style={{ color: c.faint }}>{open === i ? '−' : '+'}</Text>} />)}
      </Card>
      {(t.data ?? []).length ? (
        <Card style={{ gap: 0 }}>
          <SectionHeader title="Your tickets" />
          {t.data!.map((x, i) => <ListRow key={x.id} first={i === 0} title={x.message.slice(0, 80)} subtitle={`${LABEL[x.kind] ?? x.kind} · ${ago(x.created_at)}${x.reply ? '\nReply: ' + x.reply : ''}`} right={<Badge label={x.status} tone={x.status === 'answered' ? 'gain' : 'neutral'} />} />)}
        </Card>
      ) : null}
    </Screen>
  );
}
