import { useEffect, useState } from 'react';
import { Text, View } from 'react-native';
import { isDate } from '../lib/investorExtras';
import { useUpdate20 } from '../lib/ready';
import { errorText, supabase } from '../lib/supabase';
import { c, sp } from '../theme';
import { day, Pills } from './kit';
import { TextAction } from './TextAction';
import { Badge, Button, ErrorText, Field } from './ui';

type Kind = 'question' | 'meeting' | 'term';
type Rec = { id: string; kind: Kind; title: string; detail: string; answer: string; on_date: string | null; status: string };
const KINDS: [Kind, string][] = [['question', 'Questions'], ['meeting', 'Meetings'], ['term', 'Terms discussed']];
const TITLE: Record<Kind, string> = { question: 'Question to ask', meeting: 'Meeting with', term: 'Term or offer' };
const NEXT: Record<Kind, [string, string][]> = { question: [['answered', 'Mark answered']], meeting: [['done', 'Mark done']], term: [['agreed', 'Mark agreed'], ['declined', 'Mark declined']] };
const FIRST: Record<Kind, string> = { question: 'open', meeting: 'open', term: 'proposed' };

/** A private deal room for one deal: questions and answers, meetings and the terms discussed. A record only; nothing is sent or signed. */
export function DealRoom({ dealId }: { dealId: string }) {
  const ready = useUpdate20();
  const [list, setList] = useState<Rec[]>([]);
  const [kind, setKind] = useState<Kind>('question');
  const [f, setF] = useState({ title: '', detail: '', on: '' });
  const [answer, setAnswer] = useState<Record<string, string>>({});
  const [err, setErr] = useState<string | null>(null);
  const load = async () => {
    const { data, error } = await supabase.from('deal_records').select('id,kind,title,detail,answer,on_date,status').eq('deal_id', dealId).order('created_at', { ascending: false }).limit(200);
    if (error) return setErr(errorText(error));
    setErr(null); setList((data ?? []) as Rec[]);
  };
  useEffect(() => { setList([]); if (ready) load(); /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, [dealId, ready]);
  const run = async (q: PromiseLike<{ error: unknown }>) => { const { error } = await q; if (error) { setErr(errorText(error)); return false; } await load(); return true; };

  if (ready === false) return <Text style={{ color: c.faint, fontSize: 12.5 }}>The deal room turns on after the latest database update is run.</Text>;
  if (!ready) return null;
  const add = async () => {
    const title = f.title.trim();
    if (!title) return setErr(`Fill in "${TITLE[kind]}".`);
    if (f.on && !isDate(f.on)) return setErr('Write the date like 2026-06-30.');
    if (await run(supabase.from('deal_records').insert({ deal_id: dealId, kind, title, detail: f.detail.trim(), on_date: f.on || null, status: FIRST[kind] }))) setF({ title: '', detail: '', on: '' });
  };
  const mine = list.filter((x) => x.kind === kind);
  return (
    <View style={{ gap: sp.sm }}>
      <Text style={{ color: c.ink, fontWeight: '800' }}>Deal room</Text>
      <Text style={{ color: c.faint, fontSize: 12 }}>Private to you. Nothing here is sent to the company or is a commitment.</Text>
      <Pills value={kind} onChange={setKind} options={KINDS.map(([k, l]) => [k, `${l} ${list.filter((x) => x.kind === k).length}`])} />
      {mine.length === 0 ? <Text style={{ color: c.faint }}>Nothing recorded yet.</Text> : mine.map((x) => (
        <View key={x.id} style={{ backgroundColor: c.input, borderRadius: 10, padding: sp.md, gap: 6 }}>
          <View style={{ flexDirection: 'row', gap: sp.sm, alignItems: 'center' }}>
            <Text style={{ color: c.ink, fontWeight: '700', flex: 1 }}>{x.title}</Text>
            <Badge label={x.status} tone={x.status === 'agreed' || x.status === 'answered' || x.status === 'done' ? 'gain' : x.status === 'declined' ? 'loss' : 'neutral'} />
          </View>
          {x.detail ? <Text style={{ color: c.muted, fontSize: 13 }}>{x.detail}</Text> : null}
          {x.on_date ? <Text style={{ color: c.faint, fontSize: 12 }}>{day(x.on_date)}</Text> : null}
          {x.answer ? <Text style={{ color: c.ink, fontSize: 13 }}>Answer: {x.answer}</Text> : null}
          {x.kind === 'question' && x.status === 'open' ? <Field label="Answer" value={answer[x.id] ?? ''} onChangeText={(v) => setAnswer({ ...answer, [x.id]: v })} multiline maxLength={2000} /> : null}
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: sp.sm }}>
            {x.status === FIRST[x.kind] ? NEXT[x.kind].map(([to, label]) => (
              <Button key={to} title={label} size="sm" kind="secondary" onPress={() => run(supabase.from('deal_records').update({ status: to, ...(x.kind === 'question' ? { answer: (answer[x.id] ?? '').trim() } : {}) }).eq('id', x.id))} />)) : null}
            <TextAction label="Remove" style={{ color: c.faint, fontSize: 12.5 }} onPress={() => run(supabase.from('deal_records').delete().eq('id', x.id))} />
          </View>
        </View>
      ))}
      <Field label={TITLE[kind]} value={f.title} onChangeText={(v) => setF({ ...f, title: v })} maxLength={160} />
      <Field label="Details (optional)" value={f.detail} onChangeText={(v) => setF({ ...f, detail: v })} multiline maxLength={2000} />
      <Field label="Date (optional)" value={f.on} onChangeText={(v) => setF({ ...f, on: v })} placeholder="YYYY-MM-DD" />
      <Button title="Add to deal room" kind="secondary" disabled={!f.title.trim()} onPress={add} />
      <ErrorText text={err} />
    </View>
  );
}
