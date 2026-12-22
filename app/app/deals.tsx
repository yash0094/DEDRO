import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { Text, View } from 'react-native';
import { Header } from '../src/components/Header';
import { Pills, Sheet, dayTime } from '../src/components/kit';
import { TextAction } from '../src/components/TextAction';
import { Badge, Button, Card, Chip, Empty, ErrorText, Field, ListRow, Notice, PageTitle, Screen, Segmented, Shimmer, StatTile } from '../src/components/ui';
import { useAuth } from '../src/lib/auth';
import { DealRoom } from '../src/components/DealRoom';
import { DealSteps } from '../src/components/DealSteps';
import { type Check, byCategory, CATEGORIES, isLive, nextStage, pipelineSummary, progress, STARTER, stageLabel, stagesFor, type Stage, type Category } from '../src/lib/dealstages';
import { memo } from '../src/lib/dealmath';
import { rupees } from '../src/lib/discovery';
import { download } from '../src/lib/download';
import { inrShort } from '../src/lib/format';
import { fileName } from '../src/lib/notes';
import { NEEDS_UPDATE } from '../src/lib/missing';
import { useWorkspaceReady } from '../src/lib/ready';
import { errorText, supabase } from '../src/lib/supabase';
import { rows, useLoad } from '../src/lib/useLoad';
import { c, sp } from '../src/theme';

type Deal = { id: string; name: string; sector: string; stage: Stage; ticket_rupees: number; valuation_rupees: number; conviction: number; risk: 'low' | 'medium' | 'high'; thesis: string;
  company_id?: string | null; campaign_id?: string | null; decision?: string; decided_on?: string | null };
type Note = { id: string; body: string; created_at: string };
type Event = { id: number; kind: string; from_stage: string | null; to_stage: string | null; created_at: string };
const BASE = 'id,name,sector,stage,ticket_rupees,valuation_rupees,conviction,risk,thesis';
const today = () => new Date().toISOString().slice(0, 10);

/** Investor pipeline: private deals through nine stages, a due-diligence checklist by topic, notes, history, a decision record and a side-by-side comparison. */
export default function Deals() {
  const { uid } = useAuth();
  const ready = useWorkspaceReady() === true;
  const [tab, setTab] = useState<'pipeline' | 'compare'>('pipeline');
  const [stage, setStage] = useState<Stage | 'live'>('live');
  const [sel, setSel] = useState<Deal | null>(null);
  const [sheet, setSheet] = useState(false);
  const [cmp, setCmp] = useState<string[]>([]);
  const [err, setErr] = useState<string | null>(null);
  const [f, setF] = useState({ name: '', sector: '', ticket: '', val: '', thesis: '', conviction: 3, risk: 'medium' as Deal['risk'], decision: '' });
  const [newCheck, setNewCheck] = useState('');
  const [cat, setCat] = useState<Category>('general');
  const [note, setNote] = useState('');
  const [detail, setDetail] = useState<{ notes: Note[]; events: Event[] }>({ notes: [], events: [] });

  const d = useLoad(async () => {
    const [dl, ck] = await Promise.all([
      supabase.from('deals').select(ready ? `${BASE},company_id,campaign_id,decision,decided_on` : BASE).eq('user_id', uid).order('created_at', { ascending: false }).limit(200),
      supabase.from('deal_checks').select(ready ? 'id,deal_id,label,done,category' : 'id,deal_id,label,done').eq('user_id', uid).limit(1500),
    ]);
    return { deals: (rows(dl) as unknown as Deal[]).map((x) => ({ ...x, ticket_rupees: Number(x.ticket_rupees), valuation_rupees: Number(x.valuation_rupees) })), checks: rows(ck) as unknown as Check[] };
  }, [uid, ready]);

  const loadDetail = async (id: string) => {
    if (!ready) return setDetail({ notes: [], events: [] });
    const [n, e] = await Promise.all([
      supabase.from('deal_notes').select('id,body,created_at').eq('deal_id', id).order('created_at', { ascending: false }).limit(100),
      supabase.from('deal_events').select('id,kind,from_stage,to_stage,created_at').eq('deal_id', id).order('created_at', { ascending: false }).limit(100),
    ]);
    setDetail({ notes: (n.data ?? []) as Note[], events: (e.data ?? []) as Event[] });
  };
  useEffect(() => { if (sel && sheet) loadDetail(sel.id); /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, [sel?.id, sheet, ready]);

  const run = async (q: PromiseLike<{ error: unknown }>, close = false) => { const { error } = await q; if (error) { setErr(errorText(error)); return false; } setErr(null); if (close) { setSheet(false); setSel(null); } d.reload(); return true; };

  const open = (x: Deal | null) => {
    setErr(null); setSel(x); setNewCheck(''); setNote(''); setDetail({ notes: [], events: [] });
    setF(x ? { name: x.name, sector: x.sector, ticket: x.ticket_rupees ? String(x.ticket_rupees) : '', val: x.valuation_rupees ? String(x.valuation_rupees) : '', thesis: x.thesis, conviction: x.conviction, risk: x.risk, decision: x.decision ?? '' }
      : { name: '', sector: '', ticket: '', val: '', thesis: '', conviction: 3, risk: 'medium', decision: '' });
    setSheet(true);
  };
  const save = async () => {
    const name = f.name.trim(); const ticket = rupees(f.ticket) ?? 0; const val = rupees(f.val) ?? 0;
    if (!name) return setErr('Enter the company name.');
    if (Number.isNaN(ticket) || Number.isNaN(val)) return setErr('Ticket and valuation must be numbers, zero or more.');
    const row = { name, sector: f.sector.trim(), ticket_rupees: ticket, valuation_rupees: val, thesis: f.thesis.trim(), conviction: f.conviction, risk: f.risk, ...(ready ? { decision: f.decision.trim() } : {}) };
    if (sel) return void (await run(supabase.from('deals').update(row).eq('id', sel.id), true));
    const { data, error } = await supabase.from('deals').insert({ ...row, stage: 'sourced' }).select('id').single();
    if (error) return setErr(errorText(error));
    await supabase.from('deal_checks').insert(STARTER.map((s) => (ready ? { deal_id: data.id, label: s.label, category: s.category } : { deal_id: data.id, label: s.label })));
    setSheet(false); setErr(null); d.reload();
  };
  const move = async (to: Stage) => {
    if (!sel) return;
    const patch = { stage: to, ...(ready && (to === 'invested' || to === 'passed') ? { decided_on: today() } : {}) };
    if (await run(supabase.from('deals').update(patch).eq('id', sel.id))) { setSel({ ...sel, stage: to, decided_on: patch.decided_on ?? sel.decided_on }); loadDetail(sel.id); }
  };
  const addNote = async () => {
    if (!sel || !note.trim()) return;
    const { error } = await supabase.from('deal_notes').insert({ deal_id: sel.id, body: note.trim() });
    if (error) return setErr(errorText(error));
    setNote(''); setErr(null); loadDetail(sel.id);
  };

  const all = d.data?.deals ?? [];
  const checks = d.data?.checks ?? [];
  const sum = pipelineSummary(all);
  const shown = stage === 'live' ? all.filter((x) => isLive(x.stage)) : all.filter((x) => x.stage === stage);
  const myChecks = sel ? checks.filter((x) => x.deal_id === sel.id) : [];
  const picked = all.filter((x) => cmp.includes(x.id));
  const next = sel ? nextStage(sel.stage, ready) : null;
  const ROWS: [string, (x: Deal) => string][] = [
    ['Stage', (x) => stageLabel(x.stage)], ['Sector', (x) => x.sector || '–'], ['Ticket', (x) => (x.ticket_rupees ? inrShort(x.ticket_rupees) : '–')],
    ['Valuation', (x) => (x.valuation_rupees ? inrShort(x.valuation_rupees) : '–')],
    ['Stake', (x) => (x.valuation_rupees && x.ticket_rupees ? `${((x.ticket_rupees / (x.valuation_rupees + x.ticket_rupees)) * 100).toFixed(2)}%` : '–')],
    ['Conviction', (x) => `${x.conviction} / 5`], ['Risk', (x) => x.risk], ['Diligence', (x) => { const p = progress(checks, x.id); return p.n ? `${p.done} of ${p.n}` : '–'; }],
  ];
  const stageOpts: [Stage | 'live', string][] = [['live', `Active ${sum.live}`], ...stagesFor(ready).map(([k, l]) => [k, `${l} ${sum.perStage[k]}`] as [Stage, string])];

  return (
    <Screen header={<Header variant="inner" />} withNav={false}>
      <PageTitle title="Deal pipeline" subtitle="Your private deals, from first look to decision" />
      <Notice text="Private notes only. Nothing here is shared, and no money moves." />
      {!ready ? <Notice tone="caution" text={`${NEEDS_UPDATE} Until then the pipeline has the original six stages.`} /> : null}
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: sp.md }}>
        <StatTile label="Active deals" count={sum.live} format={(n) => String(Math.round(n))} value="" loading={!d.data} />
        <StatTile label="Ticket in play" count={sum.inPlay} format={inrShort} value="" loading={!d.data} />
        <StatTile label="Closed" count={sum.closedTicket} format={inrShort} value="" tone="gain" loading={!d.data} sub={d.data ? `${sum.closed} deal${sum.closed === 1 ? '' : 's'}${sum.closeRate === null ? '' : ` · ${sum.closeRate}% of decided`}` : undefined} />
      </View>
      <Segmented value={tab} onChange={setTab} options={[['pipeline', 'Pipeline'], ['compare', 'Compare']]} />
      <ErrorText text={err ?? d.err} />
      {!d.data ? <Shimmer width="100%" height={100} radius={12} /> : null}

      {d.data && tab === 'pipeline' ? (
        <>
          <DealSteps deals={all} />
          <Segmented value={stage} onChange={setStage} options={stageOpts} />
          <View style={{ flexDirection: 'row', gap: sp.sm, flexWrap: 'wrap' }}>
            <Button title="Add a deal" onPress={() => open(null)} style={{ flexGrow: 1 }} />
            <Button title="Find rounds" kind="secondary" onPress={() => router.push('/dealflow')} style={{ flexGrow: 1 }} />
            <Button title="Calculators" kind="secondary" onPress={() => router.push('/deal-tools')} style={{ flexGrow: 1 }} />
          </View>
          {shown.length === 0 ? <Empty title="No deals here" body="Add a company you are looking at, or find an open round and add it from DEALS. Then move it along as you learn more." /> : (
            <Card>{shown.map((x, i) => { const p = progress(checks, x.id); return (
              <ListRow key={x.id} first={i === 0} lead={x.name} title={x.name} subtitle={[stage === 'live' ? stageLabel(x.stage) : '', x.sector, p.n ? `diligence ${p.done}/${p.n}` : ''].filter(Boolean).join(' · ') || 'No details yet'}
                value={x.ticket_rupees ? inrShort(x.ticket_rupees) : undefined} right={<Badge label={`${x.risk} risk`} tone={x.risk === 'low' ? 'gain' : x.risk === 'high' ? 'loss' : 'neutral'} />} onPress={() => open(x)} />); })}</Card>)}
        </>
      ) : null}

      {d.data && tab === 'compare' ? (
        all.length < 2 ? <Empty title="Add at least two deals" body="Then pick up to three to compare side by side." /> : (
          <>
            <Text style={{ color: c.muted, fontSize: 13 }}>Pick up to three deals.</Text>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: sp.sm }}>
              {all.map((x) => <Chip key={x.id} label={x.name} active={cmp.includes(x.id)} onPress={() => setCmp((s) => s.includes(x.id) ? s.filter((q) => q !== x.id) : s.length < 3 ? [...s, x.id] : s)} />)}
            </View>
            {picked.length >= 2 ? (
              <Card style={{ gap: 0 }}>
                <View style={{ flexDirection: 'row', paddingBottom: sp.sm }}>
                  <Text style={{ width: 84 }} />{picked.map((x) => <Text key={x.id} style={{ flex: 1, color: c.ink, fontWeight: '800', fontSize: 13 }} numberOfLines={2}>{x.name}</Text>)}
                </View>
                {ROWS.map(([l, fn]) => (
                  <View key={l} style={{ flexDirection: 'row', paddingVertical: 8 }}>
                    <Text style={{ width: 84, color: c.faint, fontSize: 12.5 }}>{l}</Text>
                    {picked.map((x) => <Text key={x.id} style={{ flex: 1, color: c.ink, fontSize: 13 }}>{fn(x)}</Text>)}
                  </View>))}
              </Card>) : null}
          </>)
      ) : null}

      <Sheet open={sheet} onClose={() => setSheet(false)} title={sel ? sel.name : 'New deal'} subtitle={sel ? stageLabel(sel.stage) : undefined}>
        <Field label="Company" value={f.name} onChangeText={(x) => setF({ ...f, name: x })} maxLength={120} />
        <Field label="Sector" value={f.sector} onChangeText={(x) => setF({ ...f, sector: x })} maxLength={60} />
        <Field label="Your ticket (₹)" value={f.ticket} onChangeText={(x) => setF({ ...f, ticket: x })} keyboardType="decimal-pad" />
        <Field label="Pre-money valuation (₹)" value={f.val} onChangeText={(x) => setF({ ...f, val: x })} keyboardType="decimal-pad" />
        <Text style={{ color: c.muted, fontSize: 13, fontWeight: '600' }}>Conviction</Text>
        <Pills value={f.conviction} onChange={(k) => setF({ ...f, conviction: Number(k) })} options={[[1, '1'], [2, '2'], [3, '3'], [4, '4'], [5, '5']]} />
        <Text style={{ color: c.muted, fontSize: 13, fontWeight: '600' }}>Risk</Text>
        <Pills value={f.risk} onChange={(k) => setF({ ...f, risk: k })} options={[['low', 'Low'], ['medium', 'Medium'], ['high', 'High']]} />
        <Field label="Thesis and notes" value={f.thesis} onChangeText={(x) => setF({ ...f, thesis: x })} multiline maxLength={2000} />
        {sel && ready ? <Field label="Decision record (why you decided)" value={f.decision} onChangeText={(x) => setF({ ...f, decision: x })} multiline maxLength={1000} hint={sel.decided_on ? `Decided on ${sel.decided_on}` : 'Filled in when the deal is closed or rejected.'} /> : null}
        {sel ? (
          <>
            {sel.company_id || sel.campaign_id ? (
              <View style={{ flexDirection: 'row', gap: sp.sm }}>
                {sel.company_id ? <Button title="Company intel" size="sm" kind="secondary" style={{ flex: 1 }} onPress={() => { setSheet(false); router.push(`/company-intel/${sel.company_id}`); }} /> : null}
                {sel.campaign_id ? <Button title="View round" size="sm" kind="secondary" style={{ flex: 1 }} onPress={() => { setSheet(false); router.push(`/campaign/${sel.campaign_id}`); }} /> : null}
              </View>
            ) : null}
            <Text style={{ color: c.muted, fontSize: 13, fontWeight: '600' }}>Stage</Text>
            <DealSteps stage={sel.stage} />
            <Pills value={sel.stage} onChange={(k) => move(k)} options={stagesFor(ready)} />
            {next ? <Button title={`Move to ${stageLabel(next)}`} kind="secondary" onPress={() => move(next)} /> : null}

            <Text style={{ color: c.ink, fontWeight: '800' }}>Due diligence {myChecks.length ? `(${myChecks.filter((x) => x.done).length}/${myChecks.length})` : ''}</Text>
            {(ready ? byCategory(myChecks) : [{ category: 'all', label: '', items: myChecks }]).map((g) => (
              <View key={g.category} style={{ gap: 2 }}>
                {g.label ? <Text style={{ color: c.faint, fontSize: 11.5, fontWeight: '800', letterSpacing: 1, textTransform: 'uppercase' }}>{g.label}</Text> : null}
                {g.items.map((x) => (
                  <ListRow key={x.id} title={x.done ? `✓ ${x.label}` : x.label}
                    right={<View style={{ flexDirection: 'row', gap: 6 }}>
                      <Button title={x.done ? 'Undo' : 'Done'} size="sm" kind="secondary" onPress={() => run(supabase.from('deal_checks').update({ done: !x.done }).eq('id', x.id))} />
                      <Button title="×" size="sm" kind="secondary" onPress={() => run(supabase.from('deal_checks').delete().eq('id', x.id))} /></View>} />))}
              </View>
            ))}
            {ready ? <Pills value={cat} onChange={setCat} options={CATEGORIES} /> : null}
            <Field label="Add a check" value={newCheck} onChangeText={setNewCheck} maxLength={160} />
            <Button title="Add check" kind="secondary" disabled={!newCheck.trim()} onPress={async () => { if (await run(supabase.from('deal_checks').insert({ deal_id: sel.id, label: newCheck.trim(), ...(ready ? { category: cat } : {}) }))) setNewCheck(''); }} />

            {ready ? (
              <>
                <Text style={{ color: c.ink, fontWeight: '800' }}>Notes</Text>
                {detail.notes.length === 0 ? <Text style={{ color: c.faint }}>No notes yet.</Text> : detail.notes.map((n) => (
                  <View key={n.id} style={{ backgroundColor: c.input, borderRadius: 10, padding: sp.md, gap: 4 }}>
                    <Text style={{ color: c.ink, lineHeight: 20 }}>{n.body}</Text>
                    <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
                      <Text style={{ color: c.faint, fontSize: 11.5 }}>{dayTime(n.created_at)}</Text>
                      <TextAction label="Delete" style={{ color: c.faint, fontSize: 12 }} onPress={async () => { const { error } = await supabase.from('deal_notes').delete().eq('id', n.id); if (error) setErr(errorText(error)); loadDetail(sel.id); }} />
                    </View>
                  </View>))}
                <Field label="Add a note" value={note} onChangeText={setNote} multiline maxLength={2000} />
                <Button title="Save note" kind="secondary" disabled={!note.trim()} onPress={addNote} />
                <Text style={{ color: c.ink, fontWeight: '800' }}>History</Text>
                {detail.events.length === 0 ? <Text style={{ color: c.faint }}>No history yet.</Text> : detail.events.map((e) => (
                  <Text key={e.id} style={{ color: c.muted, fontSize: 13 }}>{dayTime(e.created_at)} · {e.kind === 'created' ? `Added as ${stageLabel(e.to_stage ?? 'sourced')}` : `Moved from ${stageLabel(e.from_stage ?? '')} to ${stageLabel(e.to_stage ?? '')}`}</Text>))}
              </>
            ) : null}
            <DealRoom dealId={sel.id} />
            {/* Fills in the question on the AI screen; it is only sent if the person presses send there. Only the name and sector go with it. */}
            <Button title="Ask AI what to check" kind="secondary" onPress={() => { setSheet(false); router.push(`/ai?ws=research&q=${encodeURIComponent(`What should I check before investing in ${f.name} (${f.sector || 'sector not set'})? List questions to ask. No advice on whether to invest.`)}`); }} />
            <View style={{ flexDirection: 'row', gap: sp.sm }}>
              <Button title="Download memo" kind="secondary" style={{ flex: 1 }} onPress={() => {
                const open = myChecks.filter((x) => !x.done).map((x) => x.label);
                download(fileName(`${sel.name} memo`), memo({ name: f.name, sector: f.sector, stage: stageLabel(sel.stage), ticket: rupees(f.ticket) || 0, valuation: rupees(f.val) || 0, risk: f.risk, conviction: f.conviction, thesis: f.thesis, done: myChecks.length - open.length, total: myChecks.length, open, decision: f.decision }));
              }} />
              <Button title="Calculators" kind="secondary" style={{ flex: 1 }} onPress={() => { setSheet(false); router.push(`/deal-tools?ticket=${rupees(f.ticket) || ''}&pre=${rupees(f.val) || ''}`); }} />
            </View>
          </>
        ) : null}
        <ErrorText text={err} />
        <Button title="Save" onPress={save} />
        {sel ? <Button title="Delete deal" kind="danger" onPress={() => run(supabase.from('deals').delete().eq('id', sel.id), true)} /> : null}
      </Sheet>
    </Screen>
  );
}
