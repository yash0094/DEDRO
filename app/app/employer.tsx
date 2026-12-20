import { router } from 'expo-router';
import { useState } from 'react';
import { Linking, ScrollView, Text, View } from 'react-native';
import { Header } from '../src/components/Header';
import { ReceiptButton, ago } from '../src/components/kit';
import { Badge, Button, DemoMoney, Card, Chip, Empty, ErrorText, Field, Notice, PageTitle, Screen, Shimmer } from '../src/components/ui';
import { useAuth } from '../src/lib/auth';
import { openDoc } from '../src/lib/docs';
import { errorText, rpcOk, supabase } from '../src/lib/supabase';
import { Sheet } from '../src/components/kit';
import { STAGES, STAGE_LABEL, type Stage } from '../src/lib/stages';
import { rows, useLoad } from '../src/lib/useLoad';
import { c, sp } from '../src/theme';

type A = { id: string; status: Stage; note: string; resume_path: string | null; created_at: string; applicant: { id: string; full_name: string; headline: string } | null; job: { title: string; company_id: string } | null };

/** Hiring pipeline across all your companies. Move candidates through the six stages; each move notifies them. */
export default function Employer() {
  const { uid } = useAuth();
  const [stage, setStage] = useState<Stage | 'all'>('all');
  const [err, setErr] = useState<string | null>(null);
  const [payFor, setPayFor] = useState<A | null>(null);
  const [amt, setAmt] = useState('');
  const [payNote, setPayNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState<string | null>(null);
  const d = useLoad(async () => {
    const cos = rows(await supabase.from('companies').select('id').eq('owner_id', uid)).map((x) => x.id as string);
    if (!cos.length) return [] as A[];
    const jobs = rows(await supabase.from('jobs').select('id').in('company_id', cos)).map((x) => x.id as string);
    if (!jobs.length) return [] as A[];
    return rows(await supabase.from('applications').select('id,status,note,resume_path,created_at,applicant:profiles(id,full_name,headline),job:jobs(title,company_id)').in('job_id', jobs).order('created_at', { ascending: false })) as unknown as A[];
  }, [uid]);
  const list = (d.data ?? []).filter((a) => stage === 'all' || a.status === stage);
  async function pay() {
    const n = Math.floor(Number(amt.replace(/[^0-9]/g, '')) || 0);
    if (n < 100) return setErr('The smallest payment is ₹100.');
    setBusy(true); const m = await rpcOk('pay_applicant', { p_application: payFor!.id, p_rupees: n, p_note: payNote.trim() }); setBusy(false);
    if (m) return setErr(m);
    setErr(null); setDone(`Paid ₹${n.toLocaleString('en-IN')} (demo money) to ${payFor!.applicant?.full_name ?? 'the person'}.`); setPayFor(null); setAmt(''); setPayNote('');
  }
  async function openResume(a: A) { try { await Linking.openURL(await openDoc(a.resume_path!)); } catch (e) { setErr(errorText(e)); } }
  async function move(a: A, to: Stage) { const { error } = await supabase.from('applications').update({ status: to }).eq('id', a.id); if (error) setErr(errorText(error)); else d.reload(); }
  return (
    <Screen header={<Header variant="inner" />} withNav={false}>
      <PageTitle title="Hiring pipeline" subtitle="Applicants to roles at your companies." />
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: sp.sm }}>
        <Chip label={`All ${(d.data ?? []).length}`} active={stage === 'all'} onPress={() => setStage('all')} />
        {STAGES.map((s) => <Chip key={s} label={`${STAGE_LABEL[s]} ${(d.data ?? []).filter((a) => a.status === s).length}`} active={stage === s} onPress={() => setStage(s)} />)}
      </ScrollView>
      <ErrorText text={err || d.err} />
      {!d.data ? <Shimmer width="100%" height={160} radius={12} /> : list.length === 0 ? <Empty title="No applicants here" body="Post a role from My companies. Applicants appear here." /> : list.map((a) => {
        const i = STAGES.indexOf(a.status);
        return (
          <Card key={a.id} style={{ gap: sp.sm }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: sp.sm }}>
              <View style={{ flex: 1 }}>
                <Text style={{ color: c.ink, fontWeight: '700' }} onPress={() => a.applicant && router.push(`/person/${a.applicant.id}`)}>{a.applicant?.full_name ?? 'Applicant'}</Text>
                <Text style={{ color: c.faint, fontSize: 12.5 }}>{a.job?.title} · {ago(a.created_at)}</Text>
              </View>
              <Badge label={STAGE_LABEL[a.status]} tone={a.status === 'hired' ? 'gain' : a.status === 'rejected' ? 'loss' : 'blue'} />
            </View>
            {a.note ? <Text style={{ color: c.muted, lineHeight: 19 }}>“{a.note}”</Text> : null}
            {a.resume_path ? <><Button title="Open resume" size="sm" kind="secondary" onPress={() => openResume(a)} /><Text style={{ color: c.faint, fontSize: 12 }}>The resume is deleted automatically when you mark this person hired or not selected. Save anything you need first.</Text></> : null}
            {a.status !== 'hired' && a.status !== 'rejected' ? (
              <View style={{ flexDirection: 'row', gap: sp.sm }}>
                <Button title={`Move to ${STAGE_LABEL[STAGES[i + 1]]}`} size="sm" onPress={() => move(a, STAGES[i + 1])} style={{ flex: 1 }} />
                <Button title="Not selected" size="sm" kind="secondary" onPress={() => move(a, 'rejected')} />
                {a.applicant ? <Button title="Message" size="sm" kind="secondary" onPress={() => router.push(`/person/${a.applicant!.id}`)} /> : null}
              </View>
            ) : null}
            {a.status === 'hired' ? <Button title="Pay from my wallet" size="sm" onPress={() => { setErr(null); setDone(null); setPayFor(a); }} /> : null}
          </Card>
        );
      })}
      {done ? <><Notice text={done} /><ReceiptButton title="Work payment" lines={[['Details', done.replace(' (demo money)', '')], ['Date', new Date().toLocaleDateString('en-IN')]]} /></> : null}
      <Sheet open={!!payFor} onClose={() => setPayFor(null)} title={`Pay ${payFor?.applicant?.full_name ?? ''}`} subtitle="Demo money from your wallet. Up to ₹1,00,000 at a time.">
        <DemoMoney compact />
        <Field label="Amount (₹)" value={amt} onChangeText={setAmt} keyboardType="number-pad" />
        <Field label="For (optional)" value={payNote} onChangeText={setPayNote} maxLength={140} placeholder="First month, project fee…" />
        <ErrorText text={err} />
        <Button title="Pay now" busy={busy} disabled={!amt} onPress={pay} />
      </Sheet>
    </Screen>
  );
}
