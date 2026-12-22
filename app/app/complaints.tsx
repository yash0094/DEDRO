import { useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { Text, View } from 'react-native';
import { GrievanceCard } from '../src/components/Grievance';
import { Header } from '../src/components/Header';
import { dayTime, Pills, Sheet } from '../src/components/kit';
import { Badge, Button, Card, Empty, ErrorText, Field, ListRow, Notice, PageTitle, Screen, Shimmer } from '../src/components/ui';
import { useAuth } from '../src/lib/auth';
import { errorText, rpcOk, supabase } from '../src/lib/supabase';
import { rows, useLoad } from '../src/lib/useLoad';
import { c, sp } from '../src/theme';

const KINDS: [string, string][] = [['content', 'A post or comment'], ['account', 'My account'], ['privacy', 'My data or privacy'], ['money', 'Demo money or a plan'], ['harassment', 'Harassment or threats'],
  ['impersonation', 'Someone pretends to be me'], ['copyright', 'Copyright or trademark'], ['other', 'Something else']];
const STATUS: Record<string, [string, 'neutral' | 'blue' | 'gain' | 'loss' | 'caution']> = { received: ['Received', 'caution'], in_review: ['In review', 'blue'], resolved: ['Resolved', 'gain'], rejected: ['Answered', 'neutral'], escalated: ['With the grievance officer', 'loss'], closed: ['Closed', 'neutral'] };
type Cp = { id: string; ref: string; category: string; subject: string; details: string; link: string; status: string; resolution: string; created_at: string; ack_due: string; resolve_due: string; acknowledged_at: string | null; resolved_at: string | null; escalated_at: string | null };
type Up = { id: number; from_staff: boolean; status: string | null; body: string; created_at: string };

/** Complaints (update 0016): make one, get a reference number, follow what happens, add information, escalate to the grievance officer. */
export default function Complaints() {
  const { ref } = useLocalSearchParams<{ ref?: string }>();
  const { uid, isGuest } = useAuth();
  const [f, setF] = useState({ category: '', subject: '', details: '', link: '' });
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [made, setMade] = useState<string | null>(null);
  const [open, setOpen] = useState<string | null>(ref ?? null);
  const d = useLoad(async () => rows(await supabase.from('complaints').select('*').eq('user_id', uid).order('created_at', { ascending: false }).limit(50)) as Cp[], [uid]);
  useEffect(() => { if (ref) setOpen(ref); }, [ref]);
  async function send() {
    setBusy(true); setErr(null);
    const { data, error } = await supabase.rpc('file_complaint', { p_category: f.category, p_subject: f.subject.trim(), p_details: f.details.trim(), p_link: f.link.trim() });
    setBusy(false);
    if (error) return setErr(errorText(error));
    setMade(String(data)); setF({ category: '', subject: '', details: '', link: '' }); d.reload();
  }
  return (
    <Screen header={<Header variant="inner" />} withNav={false}>
      <PageTitle title="Complaints" subtitle="Every complaint gets a reference number. You can follow it here, add information, and escalate it." />
      <GrievanceCard />
      {made ? <Notice text={`Sent. Your reference number is ${made}. We tell you in the app (and by e-mail) when something changes.`} /> : null}
      {isGuest ? <Notice text="Sign in with e-mail or Google to make a complaint." /> : (
        <Card style={{ gap: sp.sm }}>
          <Text style={{ color: c.ink, fontWeight: '800', fontSize: 16 }}>Make a complaint</Text>
          <Text style={{ color: c.muted, fontSize: 13 }}>What is it about?</Text>
          <Pills options={KINDS} value={f.category || null} onChange={(v) => setF({ ...f, category: v })} />
          <Field label="Short title" value={f.subject} onChangeText={(v) => setF({ ...f, subject: v })} maxLength={140} placeholder="For example: A false post about my shop" />
          <Field label="What happened" value={f.details} onChangeText={(v) => setF({ ...f, details: v })} multiline maxLength={4000} placeholder="What, who, and when. Do not write passwords or ID numbers." />
          <Field label="Where (a link or a name, optional)" value={f.link} onChangeText={(v) => setF({ ...f, link: v })} maxLength={300} autoCapitalize="none" />
          <ErrorText text={err} />
          <Button title="Send complaint" busy={busy} disabled={!f.category || f.subject.trim().length < 5 || f.details.trim().length < 20} onPress={send} />
        </Card>
      )}
      <Text style={{ color: c.ink, fontWeight: '800', fontSize: 16, marginTop: sp.sm }}>Your complaints</Text>
      {!d.data ? <Shimmer width="100%" height={120} radius={12} /> : d.data.length === 0 ? <Empty title="No complaints" body="Complaints you make appear here with their reference number and status." /> : (
        <Card style={{ gap: 0, paddingVertical: sp.sm }}>
          {d.data.map((x, i) => (
            <ListRow key={x.id} first={i === 0} title={`${x.ref} · ${x.subject}`} subtitle={`Sent ${dayTime(x.created_at)}${x.resolved_at ? ` · answered ${dayTime(x.resolved_at)}` : ` · resolve by ${dayTime(x.resolve_due)}`}`}
              onPress={() => setOpen(x.ref)} right={<Badge label={STATUS[x.status]?.[0] ?? x.status} tone={STATUS[x.status]?.[1] ?? 'neutral'} />} />
          ))}
        </Card>
      )}
      <Detail c={d.data?.find((x) => x.ref === open) ?? null} onClose={() => setOpen(null)} onChanged={d.reload} />
    </Screen>
  );
}

function Detail({ c: cp, onClose, onChanged }: { c: Cp | null; onClose: () => void; onChanged: () => void }) {
  const [more, setMore] = useState('');
  const [why, setWhy] = useState('');
  const [err, setErr] = useState<string | null>(null);
  const u = useLoad(async () => (cp ? (rows(await supabase.from('complaint_updates').select('id,from_staff,status,body,created_at').eq('complaint_id', cp.id).order('created_at')) as Up[]) : []), [cp?.id, cp?.status]);
  const canEscalate = !!cp && !['escalated', 'closed'].includes(cp.status) && (['resolved', 'rejected'].includes(cp.status) || new Date(cp.resolve_due) < new Date());
  return (
    <Sheet open={!!cp} onClose={onClose} title={cp ? cp.ref : ''} subtitle={cp ? `${STATUS[cp.status]?.[0] ?? cp.status} · sent ${dayTime(cp.created_at)}` : undefined}>
      {cp ? (
        <>
          <Text style={{ color: c.ink, fontWeight: '800' }}>{cp.subject}</Text>
          <Text style={{ color: c.muted, lineHeight: 20 }}>{cp.details}</Text>
          <Text style={{ color: c.faint, fontSize: 12.5 }}>{cp.acknowledged_at ? `Answered first ${dayTime(cp.acknowledged_at)}` : `First answer by ${dayTime(cp.ack_due)}`} · {cp.resolved_at ? `resolved ${dayTime(cp.resolved_at)}` : `resolve by ${dayTime(cp.resolve_due)}`}</Text>
          {cp.resolution ? <Notice text={`DEDRO's answer: ${cp.resolution}`} /> : null}
          <Text style={{ color: c.ink, fontWeight: '800', marginTop: sp.sm }}>What happened so far</Text>
          {(u.data ?? []).map((x) => (
            <View key={x.id} style={{ gap: 2 }}>
              <Text style={{ color: c.faint, fontSize: 12 }}>{dayTime(x.created_at)} · {x.from_staff ? 'DEDRO' : 'You'}{x.status ? ` · ${STATUS[x.status]?.[0] ?? x.status}` : ''}</Text>
              <Text style={{ color: c.muted }}>{x.body}</Text>
            </View>
          ))}
          {cp.status !== 'closed' ? (
            <>
              <Field label="Add information" value={more} onChangeText={setMore} multiline maxLength={2000} />
              <Button title="Add" size="sm" kind="secondary" disabled={more.trim().length < 3} onPress={async () => { const e = await rpcOk('add_complaint_info', { p_ref: cp.ref, p_body: more.trim() }); setErr(e); if (!e) { setMore(''); u.reload(); onChanged(); } }} />
            </>
          ) : null}
          {canEscalate ? (
            <>
              <Text style={{ color: c.ink, fontWeight: '800', marginTop: sp.sm }}>Not happy with the answer, or it took too long?</Text>
              <Field label="Why you escalate it" value={why} onChangeText={setWhy} multiline maxLength={1000} />
              <Button title="Escalate to the grievance officer" size="sm" disabled={why.trim().length < 10} onPress={async () => { const e = await rpcOk('escalate_complaint', { p_ref: cp.ref, p_reason: why.trim() }); setErr(e); if (!e) { setWhy(''); onChanged(); } }} />
            </>
          ) : null}
          <ErrorText text={err} />
        </>
      ) : null}
    </Sheet>
  );
}
