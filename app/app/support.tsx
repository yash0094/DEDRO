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
];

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
      <PageTitle title="Help and support" />
      <Field label="Search help" value={find} onChangeText={setFind} />
      <Card style={{ gap: 0 }}>
        {faq.map(([q, a], i) => <ListRow key={q} first={i === 0} title={q} subtitle={open === i ? a : undefined} onPress={() => setOpen(open === i ? null : i)} right={<Text style={{ color: c.faint }}>{open === i ? '−' : '+'}</Text>} />)}
      </Card>
      <Card style={{ gap: sp.sm }}>
        <SectionHeader title="Contact us" caption="Admins read every message and reply here." />
        <Pills value={kind} onChange={setKind} options={[['question', 'Question'], ['feedback', 'Feedback'], ['problem', 'Report a problem']]} />
        <Field label="Message" value={msg} onChangeText={setMsg} multiline maxLength={2000} />
        <ErrorText text={err} />
        <Button title="Send" disabled={msg.trim().length < 5} onPress={send} />
        <Text onPress={() => Linking.openURL(`mailto:${EMAIL}`).catch(() => {})} style={{ color: c.amethystBright }}>Or email {EMAIL}</Text>
      </Card>
      {(t.data ?? []).length ? (
        <Card style={{ gap: 0 }}>
          <SectionHeader title="Your tickets" />
          {t.data!.map((x, i) => <ListRow key={x.id} first={i === 0} title={x.message.slice(0, 80)} subtitle={`${x.kind} · ${ago(x.created_at)}${x.reply ? '\nReply: ' + x.reply : ''}`} right={<Badge label={x.status} tone={x.status === 'answered' ? 'gain' : 'neutral'} />} />)}
        </Card>
      ) : null}
    </Screen>
  );
}
