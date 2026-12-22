import { router } from 'expo-router';
import { useState } from 'react';
import { Linking, Pressable, Text, View } from 'react-native';
import { isLive, REVIEW, type Campaign, type Review } from '../lib/campaigns';
import { openDoc } from '../lib/docs';
import { errorText, rpcOk, supabase } from '../lib/supabase';
import { rows, useLoad } from '../lib/useLoad';
import { c, r, sp } from '../theme';
import { ago, Sheet } from './kit';
import { TextAction } from './TextAction';
import { Badge, Button, Card, Empty, ErrorText, Field, ListRow, Notice, SectionHeader, Shimmer } from './ui';

type Doc = { id: string; title: string; kind: string; path?: string };
const NEW = { id: '', title: '', summary: '', use_of_funds: '', business_model: '', risks: '', target_rupees: '', min_ticket: '10000', closes_on: '', doc_ids: [] as string[] };
export const reviewOf = (x: { review_status?: Review }) => REVIEW[x.review_status ?? 'approved'];

/** Company owner tools, Fundraising: write a round, attach papers, send it in, read the answer. The database keeps it hidden until an admin approved it. */
export function OwnerRounds({ companyId }: { companyId: string }) {
  const [f, setF] = useState<typeof NEW | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [say, setSay] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const d = useLoad(async () => {
    const [cs, ds, probe] = await Promise.all([supabase.from('campaigns').select('*').eq('company_id', companyId).order('created_at', { ascending: false }), supabase.from('documents').select('id,title,kind').eq('company_id', companyId).order('created_at', { ascending: false }).limit(50), supabase.from('campaigns').select('review_status').limit(1)]);
    const list = rows(cs) as Campaign[], ready = !probe.error;
    const notes = ready && list.length ? rows(await supabase.from('campaign_history').select('campaign_id,to_status,note').in('campaign_id', list.map((x) => x.id)).in('to_status', ['more_info', 'rejected']).order('id', { ascending: false })) as { campaign_id: string; note: string }[] : [];
    return { list, docs: rows(ds) as Doc[], ready, notes };
  }, [companyId]);
  const act = async (e: Promise<string | null>, ok: string) => { setErr(null); setSay(null); const m = await e; if (m) setErr(m); else setSay(ok); d.reload(); };
  async function save(send: boolean) {
    if (!f) return; setBusy(true); setErr(null);
    const base = { title: f.title.trim(), summary: f.summary.trim(), target_rupees: Number(f.target_rupees), min_ticket: Number(f.min_ticket) || 10000, closes_on: f.closes_on };
    const row = d.data!.ready ? { ...base, use_of_funds: f.use_of_funds.trim(), business_model: f.business_model.trim(), risks: f.risks.trim(), doc_ids: f.doc_ids } : base;
    const res = f.id ? await supabase.from('campaigns').update(row).eq('id', f.id).select('id') : await supabase.from('campaigns').insert({ ...row, company_id: companyId }).select('id');
    if (res.error || !res.data?.length) { setBusy(false); return setErr(res.error ? errorText(res.error) : 'Nothing was saved. Please try again.'); }
    const id = res.data[0].id as string; setF({ ...f, id });
    const m = send && d.data!.ready ? await rpcOk('submit_campaign', { p_campaign: id }) : null; setBusy(false);
    if (m) { setErr(m); d.reload(); return; }
    setF(null); setSay(send ? (d.data!.ready ? 'Sent. DEDRO reads it and tells you here.' : 'Your round is open.') : 'Saved as a draft.'); d.reload();
  }
  if (!d.data) return <><ErrorText text={d.err} /><Shimmer width="100%" height={120} radius={12} /></>;
  const { list, docs, ready, notes } = d.data, ok = !!f && f.title.trim().length >= 3 && Number(f.target_rupees) > 0 && /^\d{4}-\d{2}-\d{2}$/.test(f.closes_on);
  return (
    <>
      <Card style={{ gap: sp.sm }}>
        <SectionHeader title="Fundraising" caption={ready ? 'Practice with demo money. DEDRO reads every round before others see it.' : 'Investors pledge demo money, held until you close the round.'} />
        {say ? <Text style={{ color: c.gain, fontWeight: '700' }}>{say}</Text> : null}{!f ? <ErrorText text={err} /> : null}
        {list.length === 0 ? <Text style={{ color: c.faint }}>No rounds yet.</Text> : list.map((x) => {
          const st = x.review_status ?? 'approved', note = st === 'more_info' || st === 'rejected' ? notes.find((n) => n.campaign_id === x.id)?.note : '';
          return (
            <View key={x.id} style={{ gap: 6, paddingVertical: sp.sm }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: sp.sm }}><Text style={{ color: c.ink, fontWeight: '700', flex: 1 }} onPress={() => router.push(`/campaign/${x.id}`)}>{x.title}</Text><Badge label={isLive(x) ? (x.status === 'open' ? 'Open' : 'Closed') : reviewOf(x)[0]} tone={isLive(x) ? (x.status === 'open' ? 'gain' : 'neutral') : reviewOf(x)[1]} /></View>
              <Text style={{ color: c.faint, fontSize: 12.5 }}>Target ₹{Number(x.target_rupees).toLocaleString('en-IN')} (demo) · closes {x.closes_on}</Text>
              {note ? <Text style={{ color: c.caution, fontSize: 13 }}>DEDRO: {note}</Text> : null}
              <View style={{ flexDirection: 'row', gap: sp.sm, flexWrap: 'wrap' }}>
                <Button title="Open" size="sm" kind="secondary" onPress={() => router.push(`/campaign/${x.id}`)} />
                {st === 'draft' || st === 'more_info' ? <Button title={st === 'draft' ? 'Edit and send' : 'Answer and send again'} size="sm" onPress={() => { setErr(null); setF({ id: x.id, title: x.title, summary: x.summary, use_of_funds: x.use_of_funds ?? '', business_model: x.business_model ?? '', risks: x.risks ?? '', target_rupees: String(x.target_rupees), min_ticket: String(x.min_ticket), closes_on: x.closes_on, doc_ids: x.doc_ids ?? [] }); }} /> : null}
                {st === 'submitted' || st === 'under_review' || st === 'rejected' ? <Button title={st === 'rejected' ? 'Edit as a new draft' : 'Take back and edit'} size="sm" kind="secondary" onPress={() => act(rpcOk('unsubmit_campaign', { p_campaign: x.id }), 'It is a draft again.')} /> : null}
                {st === 'draft' ? <TextAction label="Delete draft" style={{ color: c.loss, fontWeight: '600', paddingVertical: 8 }} onPress={() => act((async () => { const res = await supabase.from('campaigns').delete().eq('id', x.id).select('id'); return res.error ? errorText(res.error) : null; })(), 'Deleted.')} /> : null}
              </View>
            </View>
          );
        })}
        <Button title="Start fundraising" onPress={() => { setErr(null); setSay(null); setF(NEW); }} />
      </Card>
      <Sheet open={!!f} onClose={() => setF(null)} title={f?.id ? 'Your round' : 'Start fundraising'} subtitle="Practice only: demo money, no real shares, no promise of any return. DEDRO is not a regulated intermediary.">
        {f ? (<>
          <Field label="Round name" value={f.title} onChangeText={(v) => setF({ ...f, title: v })} maxLength={100} placeholder="e.g. Seed round" />
          <Field label="Summary" value={f.summary} onChangeText={(v) => setF({ ...f, summary: v })} multiline maxLength={1500} placeholder="What you do and what this round is for" />
          {ready ? (<>
            <Field label="What the money is for" value={f.use_of_funds} onChangeText={(v) => setF({ ...f, use_of_funds: v })} multiline maxLength={1500} placeholder="Machine, salaries for 8 months, …" />
            <Field label="Who pays you, and for what" value={f.business_model} onChangeText={(v) => setF({ ...f, business_model: v })} multiline maxLength={1500} />
            <Field label="What could go wrong" value={f.risks} onChangeText={(v) => setF({ ...f, risks: v })} multiline maxLength={1500} placeholder="Be honest. Every business has risks." />
          </>) : null}
          <Field label="Target (₹)" value={f.target_rupees} onChangeText={(v) => setF({ ...f, target_rupees: v.replace(/[^0-9]/g, '') })} keyboardType="number-pad" />
          <Field label="Minimum ticket (₹)" value={f.min_ticket} onChangeText={(v) => setF({ ...f, min_ticket: v.replace(/[^0-9]/g, '') })} keyboardType="number-pad" />
          <Field label="Closes on" value={f.closes_on} onChangeText={(v) => setF({ ...f, closes_on: v })} placeholder="YYYY-MM-DD" />
          {ready ? (<>
            <Text style={{ color: c.muted, fontWeight: '600' }}>Papers for the reviewer (up to 5)</Text>
            {docs.length === 0 ? <Text style={{ color: c.faint, fontSize: 12.5 }}>None yet. Add them under Documents if you like. Only DEDRO can open them.</Text> : docs.map((x) => {
              const on = f.doc_ids.includes(x.id);
              return <Pressable key={x.id} accessibilityRole="checkbox" accessibilityState={{ checked: on }} accessibilityLabel={`Attach ${x.title}`} onPress={() => setF({ ...f, doc_ids: on ? f.doc_ids.filter((i) => i !== x.id) : [...f.doc_ids, x.id].slice(0, 5) })} style={{ flexDirection: 'row', gap: 10, alignItems: 'center', paddingVertical: 6 }}>
                <View style={{ width: 20, height: 20, borderRadius: r.sm / 2, backgroundColor: on ? c.amethyst : c.input, alignItems: 'center', justifyContent: 'center' }}><Text style={{ color: c.obsidian, fontWeight: '800' }}>{on ? '✓' : ''}</Text></View><Text style={{ color: c.ink, flex: 1 }}>{x.title}</Text></Pressable>;
            })}
          </>) : null}
          <ErrorText text={err} />
          <Button title={ready ? 'Send for review' : 'Start'} busy={busy} disabled={!ok} onPress={() => save(true)} />
          {ready ? <Button title="Save as a draft" kind="secondary" disabled={!ok || busy} onPress={() => save(false)} /> : null}
        </>) : null}
      </Sheet>
    </>
  );
}

/** On a round's page: "tell me more" without any money. The company sees who asked. */
export function RoundInterest({ id, uid, isOwner, live }: { id: string; uid: string; isOwner: boolean; live: boolean }) {
  const [note, setNote] = useState(''); const [err, setErr] = useState<string | null>(null);
  const d = useLoad(async () => { const res = await supabase.from('round_interests').select('user_id,note,created_at,person:profiles(full_name,headline)').eq('campaign_id', id).order('created_at', { ascending: false }).limit(100); return res.error ? null : (res.data as unknown as { user_id: string; note: string; created_at: string; person: { full_name: string; headline: string } | null }[]); }, [id, uid]);
  if (!d.data || !uid) return null;                       // before database update 0015
  const mine = d.data.find((x) => x.user_id === uid);
  if (isOwner) return d.data.length === 0 ? null : <Card style={{ gap: 0 }}><SectionHeader title="People who want to know more" caption="No money, just interest. Open a profile to connect and write." /><View style={{ height: sp.sm }} />{d.data.map((x, i) => <ListRow key={x.user_id} first={i === 0} lead={x.person?.full_name} title={x.person?.full_name || 'Member'} subtitle={[x.note, ago(x.created_at)].filter(Boolean).join(' · ')} onPress={() => router.push(`/person/${x.user_id}`)} />)}</Card>;
  if (!live) return null;
  return (
    <Card style={{ gap: sp.sm }}>
      <SectionHeader title="Not ready to pledge?" caption="Tell the company you want to know more. No money is involved." />
      {mine ? <><Text style={{ color: c.gain, fontWeight: '700' }}>The company knows you are interested.</Text><TextAction label="Take it back" style={{ color: c.loss, fontWeight: '600' }} onPress={async () => { const res = await supabase.from('round_interests').delete().eq('campaign_id', id).eq('user_id', uid); setErr(res.error ? errorText(res.error) : null); d.reload(); }} /></>
        : <><Field label="Your question (optional)" value={note} onChangeText={setNote} multiline maxLength={500} /><Button title="I want to know more" kind="secondary" onPress={async () => { const res = await supabase.from('round_interests').insert({ campaign_id: id, note: note.trim() }); setErr(res.error ? errorText(res.error) : null); if (!res.error) setNote(''); d.reload(); }} /></>}
      <ErrorText text={err} />
    </Card>
  );
}

const CHECKS: [string, string, string][] = [['founder', 'The founder', 'Identity is checked, or you know why not'], ['company', 'The company', 'It exists, and name and papers fit together'], ['plan', 'The plan', 'What they do and who pays is clear'], ['numbers', 'The numbers', 'Target and use of the money fit together'], ['claims', 'The claims', 'No promised returns, nothing that sounds false'], ['risks', 'The risks', 'They are named honestly']];
type Q = Campaign & { submitted_at: string | null; company: (Campaign['company'] & { owner: { id: string; full_name: string; kyc_verified: boolean } | null }) | null };
/** Admin > Rounds: read, tick six points, then approve, ask or refuse. Never your own company's round. */
export function AdminRounds({ uid }: { uid: string }) {
  const [note, setNote] = useState<Record<string, string>>({}); const [err, setErr] = useState<string | null>(null); const [say, setSay] = useState<string | null>(null);
  const d = useLoad(async () => {
    const res = await supabase.from('campaigns').select('*, company:companies(name,industry,stage,team_size,city,verified,owner_id,owner:profiles!companies_owner_id_fkey(id,full_name,kyc_verified))').in('review_status', ['submitted', 'under_review']).order('submitted_at').limit(50);
    if (res.error) { if (/review_status/.test(res.error.message)) return 'later' as const; throw res.error; }
    const list = (res.data ?? []) as unknown as Q[], ids = list.map((x) => x.id), docIds = list.flatMap((x) => x.doc_ids ?? []);
    const [ch, ds, hi] = await Promise.all([ids.length ? supabase.from('campaign_checks').select('campaign_id,key,done').in('campaign_id', ids) : { data: [], error: null }, docIds.length ? supabase.from('documents').select('id,title,kind,path').in('id', docIds) : { data: [], error: null }, supabase.from('campaign_history').select('id,to_status,note,created_at,round:campaigns(title)').in('to_status', ['approved', 'rejected', 'more_info']).order('id', { ascending: false }).limit(15)]);
    return { list, checks: rows(ch) as { campaign_id: string; key: string; done: boolean }[], docs: rows(ds) as Required<Doc>[], past: rows(hi) as unknown as { id: number; to_status: Review; note: string; created_at: string; round: { title: string } | null }[] };
  }, []);
  if (d.data === 'later') return <Notice text="This needs database update 0015. Until then rounds go live without a review, as before." />;
  if (!d.data) return <><ErrorText text={d.err} /><Shimmer width="100%" height={160} radius={12} /></>;
  const { list, checks, docs, past } = d.data;
  const decide = async (x: Q, to: string, ok: string) => { setErr(null); setSay(null); const m = await rpcOk('admin_review_campaign', { p_campaign: x.id, p_decision: to, p_note: (note[x.id] ?? '').trim() }); if (m) setErr(m); else { setSay(ok); setNote({ ...note, [x.id]: '' }); } d.reload(); };
  const box = (t: string, v?: string) => <View style={{ gap: 2 }}><Text style={{ color: c.faint, fontSize: 12.5 }}>{t}</Text><Text style={{ color: c.muted, lineHeight: 20 }}>{v || 'Nothing written.'}</Text></View>;
  return (
    <>
      <Notice text="Approving means DEDRO has read it, not that DEDRO recommends it. All rounds use demo money. Real fundraising needs a lawyer's written opinion first." />
      {say ? <Text style={{ color: c.gain, fontWeight: '700' }}>{say}</Text> : null}<ErrorText text={err || d.err} />
      {list.length === 0 ? <Empty title="No rounds waiting" body="When a founder sends in a round, it appears here." icon="rupee" /> : list.map((x) => {
        const done = (k: string) => !!checks.find((q) => q.campaign_id === x.id && q.key === k)?.done, n = CHECKS.filter(([k]) => done(k)).length, own = x.company?.owner_id === uid;
        return (
          <Card key={x.id} style={{ gap: sp.md }}>
            <View style={{ flexDirection: 'row', gap: sp.sm, alignItems: 'center' }}><View style={{ flex: 1 }}><Text style={{ color: c.ink, fontWeight: '800', fontSize: 16 }}>{x.title}</Text><Text style={{ color: c.faint, fontSize: 12.5 }} onPress={() => router.push(`/company/${x.company_id}`)}>{[x.company?.name, x.company?.industry, x.company?.stage, x.company?.city, x.company?.verified ? 'company verified' : 'company not verified'].filter(Boolean).join(' · ')}</Text></View><Badge label={reviewOf(x)[0]} tone={reviewOf(x)[1]} /></View>
            <Text style={{ color: x.company?.owner?.kyc_verified ? c.gain : c.caution, fontSize: 13 }} onPress={() => router.push(`/person/${x.company?.owner_id}`)}>Founder: {x.company?.owner?.full_name || 'No name'} · {x.company?.owner?.kyc_verified ? 'identity checked' : 'identity NOT checked'}</Text>
            <Text style={{ color: c.ink }}>Target ₹{Number(x.target_rupees).toLocaleString('en-IN')} · from ₹{Number(x.min_ticket).toLocaleString('en-IN')} · closes {x.closes_on}{x.submitted_at ? ` · sent ${ago(x.submitted_at)}` : ''}</Text>
            {box('Summary', x.summary)}{box('What the money is for', x.use_of_funds)}{box('Who pays, and for what', x.business_model)}{box('What could go wrong', x.risks)}
            {(x.doc_ids ?? []).map((i) => docs.find((q) => q.id === i)).filter(Boolean).map((q) => <Button key={q!.id} title={`Open paper: ${q!.title}`} size="sm" kind="secondary" onPress={async () => { try { await Linking.openURL(await openDoc(q!.path)); } catch (e) { setErr(errorText(e)); } }} />)}
            {own ? <Text style={{ color: c.caution }}>This is your own company. Another admin must review it.</Text> : (<>
              <Text style={{ color: c.ink, fontWeight: '700' }}>Checked {n} of 6</Text>
              {CHECKS.map(([k, l, h]) => <Pressable key={k} accessibilityRole="checkbox" accessibilityState={{ checked: done(k) }} accessibilityLabel={`${l}: ${h}`} onPress={async () => { const m = await rpcOk('admin_check_campaign', { p_campaign: x.id, p_key: k, p_done: !done(k) }); setErr(m); d.reload(); }} style={{ flexDirection: 'row', gap: 10, alignItems: 'center', paddingVertical: 4 }}>
                <View style={{ width: 22, height: 22, borderRadius: 6, backgroundColor: done(k) ? c.gain : c.input, alignItems: 'center', justifyContent: 'center' }}><Text style={{ color: c.obsidian, fontWeight: '800' }}>{done(k) ? '✓' : ''}</Text></View><View style={{ flex: 1 }}><Text style={{ color: c.ink, fontWeight: '600' }}>{l}</Text><Text style={{ color: c.faint, fontSize: 12.5 }}>{h}</Text></View></Pressable>)}
              <Field label="Note to the founder (needed to ask or refuse)" value={note[x.id] ?? ''} onChangeText={(v) => setNote({ ...note, [x.id]: v })} multiline maxLength={400} />
              <View style={{ flexDirection: 'row', gap: sp.sm, flexWrap: 'wrap' }}>
                <Button title="Approve round" size="sm" disabled={n < 6} onPress={() => decide(x, 'approved', 'Approved. It is live now and the founder was told.')} />
                {x.review_status === 'submitted' ? <Button title="I am reading it" size="sm" kind="secondary" onPress={() => decide(x, 'under_review', 'The founder was told.')} /> : null}
                <Button title="Ask for more" size="sm" kind="secondary" disabled={(note[x.id] ?? '').trim().length < 5} onPress={() => decide(x, 'more_info', 'The founder was asked.')} />
                <Button title="Refuse" size="sm" kind="danger" disabled={(note[x.id] ?? '').trim().length < 5} onPress={() => decide(x, 'rejected', 'Refused. The founder sees your note.')} />
              </View></>)}
          </Card>
        );
      })}
      {past.length ? <Card style={{ gap: 0 }}><SectionHeader title="Last decisions" /><View style={{ height: sp.sm }} />{past.map((x, i) => <ListRow key={x.id} first={i === 0} title={x.round?.title ?? 'Round'} subtitle={[ago(x.created_at), x.note].filter(Boolean).join(' · ')} right={<Badge label={REVIEW[x.to_status][0]} tone={REVIEW[x.to_status][1]} />} />)}</Card> : null}
    </>
  );
}
