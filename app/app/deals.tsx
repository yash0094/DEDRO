import { useState } from 'react';
import { Text, View } from 'react-native';
import { Header } from '../src/components/Header';
import { Pills, Sheet } from '../src/components/kit';
import { Badge, Button, Card, Chip, Empty, ErrorText, Field, ListRow, Notice, PageTitle, Screen, Segmented, Shimmer, StatTile } from '../src/components/ui';
import { useAuth } from '../src/lib/auth';
import { inrShort } from '../src/lib/format';
import { errorText, supabase } from '../src/lib/supabase';
import { rows, useLoad } from '../src/lib/useLoad';
import { c, sp } from '../src/theme';

type Stage = 'sourced' | 'reviewing' | 'diligence' | 'offer' | 'invested' | 'passed';
type Deal = { id: string; name: string; sector: string; stage: Stage; ticket_rupees: number; valuation_rupees: number; conviction: number; risk: 'low' | 'medium' | 'high'; thesis: string };
type Check = { id: string; deal_id: string; label: string; done: boolean };
const STAGES: [Stage, string][] = [['sourced', 'Sourced'], ['reviewing', 'Reviewing'], ['diligence', 'Diligence'], ['offer', 'Offer'], ['invested', 'Invested'], ['passed', 'Passed']];
const STARTER = ['Review pitch deck', 'Check founder background', 'Review financials', 'Review cap table', 'Market and competitors', 'Legal and compliance'];
const num = (s: string) => { const n = Number(s.replace(/[,\s₹]/g, '')); return s.trim() === '' ? 0 : Number.isFinite(n) && n >= 0 && n < 1e12 ? n : NaN; };

/** Investor deal flow: a private pipeline with a due-diligence checklist per deal, and a side-by-side comparison. */
export default function Deals() {
  const { uid } = useAuth();
  const [tab, setTab] = useState<'pipeline' | 'compare'>('pipeline');
  const [stage, setStage] = useState<Stage>('sourced');
  const [sel, setSel] = useState<Deal | null>(null);
  const [sheet, setSheet] = useState(false);
  const [cmp, setCmp] = useState<string[]>([]);
  const [err, setErr] = useState<string | null>(null);
  const [f, setF] = useState({ name: '', sector: '', ticket: '', val: '', thesis: '', conviction: 3, risk: 'medium' as Deal['risk'] });
  const [newCheck, setNewCheck] = useState('');

  const d = useLoad(async () => {
    const [dl, ck] = await Promise.all([
      supabase.from('deals').select('id,name,sector,stage,ticket_rupees,valuation_rupees,conviction,risk,thesis').eq('user_id', uid).order('created_at', { ascending: false }).limit(200),
      supabase.from('deal_checks').select('id,deal_id,label,done').eq('user_id', uid).limit(1000),
    ]);
    return { deals: (rows(dl) as Deal[]).map((x) => ({ ...x, ticket_rupees: Number(x.ticket_rupees), valuation_rupees: Number(x.valuation_rupees) })), checks: rows(ck) as Check[] };
  }, [uid]);
  const run = async (q: PromiseLike<{ error: unknown }>, close = false) => { const { error } = await q; if (error) { setErr(errorText(error)); return false; } setErr(null); if (close) { setSheet(false); setSel(null); } d.reload(); return true; };
  const prog = (id: string) => { const k = (d.data?.checks ?? []).filter((x) => x.deal_id === id); return { n: k.length, done: k.filter((x) => x.done).length }; };

  const open = (x: Deal | null) => {
    setErr(null); setSel(x); setNewCheck('');
    setF(x ? { name: x.name, sector: x.sector, ticket: x.ticket_rupees ? String(x.ticket_rupees) : '', val: x.valuation_rupees ? String(x.valuation_rupees) : '', thesis: x.thesis, conviction: x.conviction, risk: x.risk }
      : { name: '', sector: '', ticket: '', val: '', thesis: '', conviction: 3, risk: 'medium' });
    setSheet(true);
  };
  const save = async () => {
    const name = f.name.trim(); const ticket = num(f.ticket); const val = num(f.val);
    if (!name) return setErr('Enter the company name.');
    if (Number.isNaN(ticket) || Number.isNaN(val)) return setErr('Ticket and valuation must be numbers, zero or more.');
    const row = { name, sector: f.sector.trim(), ticket_rupees: ticket, valuation_rupees: val, thesis: f.thesis.trim(), conviction: f.conviction, risk: f.risk };
    if (sel) return void (await run(supabase.from('deals').update(row).eq('id', sel.id), true));
    const { data, error } = await supabase.from('deals').insert({ ...row, stage }).select('id').single();
    if (error) return setErr(errorText(error));
    await supabase.from('deal_checks').insert(STARTER.map((label) => ({ deal_id: data.id, label })));
    setSheet(false); setErr(null); d.reload();
  };

  const all = d.data?.deals ?? [];
  const live = all.filter((x) => !['invested', 'passed'].includes(x.stage));
  const shown = all.filter((x) => x.stage === stage);
  const myChecks = sel ? (d.data?.checks ?? []).filter((x) => x.deal_id === sel.id) : [];
  const picked = all.filter((x) => cmp.includes(x.id));
  const ROWS: [string, (x: Deal) => string][] = [
    ['Stage', (x) => STAGES.find(([k]) => k === x.stage)![1]], ['Sector', (x) => x.sector || '–'], ['Ticket', (x) => (x.ticket_rupees ? inrShort(x.ticket_rupees) : '–')],
    ['Valuation', (x) => (x.valuation_rupees ? inrShort(x.valuation_rupees) : '–')],
    ['Stake', (x) => (x.valuation_rupees && x.ticket_rupees ? `${((x.ticket_rupees / (x.valuation_rupees + x.ticket_rupees)) * 100).toFixed(2)}%` : '–')],
    ['Conviction', (x) => `${x.conviction} / 5`], ['Risk', (x) => x.risk], ['Diligence', (x) => { const p = prog(x.id); return p.n ? `${p.done} of ${p.n}` : '–'; }],
  ];

  return (
    <Screen header={<Header variant="inner" />} withNav={false}>
      <PageTitle title="Deal flow" subtitle="Your private pipeline" />
      <Notice text="Private notes only. Nothing here is shared, and no money moves." />
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: sp.md }}>
        <StatTile label="Active deals" count={live.length} format={(n) => String(Math.round(n))} value="" loading={!d.data} />
        <StatTile label="Ticket in play" count={live.reduce((a, x) => a + x.ticket_rupees, 0)} format={inrShort} value="" loading={!d.data} />
        <StatTile label="Invested" count={all.filter((x) => x.stage === 'invested').reduce((a, x) => a + x.ticket_rupees, 0)} format={inrShort} value="" tone="gain" loading={!d.data} />
      </View>
      <Segmented value={tab} onChange={setTab} options={[['pipeline', 'Pipeline'], ['compare', 'Compare']]} />
      <ErrorText text={err ?? d.err} />
      {!d.data ? <Shimmer width="100%" height={100} radius={12} /> : null}

      {d.data && tab === 'pipeline' ? (
        <>
          <Segmented value={stage} onChange={setStage} options={STAGES.map(([k, l]) => [k, `${l} ${all.filter((x) => x.stage === k).length}`] as [Stage, string])} />
          <Button title={`Add to ${STAGES.find(([k]) => k === stage)![1]}`} onPress={() => open(null)} />
          {shown.length === 0 ? <Empty title="No deals here" body="Add a company you are looking at, then move it along as you learn more." /> : (
            <Card>{shown.map((x, i) => { const p = prog(x.id); return (
              <ListRow key={x.id} first={i === 0} lead={x.name} title={x.name} subtitle={[x.sector, p.n ? `diligence ${p.done}/${p.n}` : ''].filter(Boolean).join(' · ') || 'No details yet'}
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
                  <View key={l} style={{ flexDirection: 'row', paddingVertical: 8, borderTopWidth: 1, borderTopColor: c.lineSubtle }}>
                    <Text style={{ width: 84, color: c.faint, fontSize: 12.5 }}>{l}</Text>
                    {picked.map((x) => <Text key={x.id} style={{ flex: 1, color: c.ink, fontSize: 13 }}>{fn(x)}</Text>)}
                  </View>))}
              </Card>) : null}
          </>)
      ) : null}

      <Sheet open={sheet} onClose={() => setSheet(false)} title={sel ? sel.name : 'New deal'}>
        <Field label="Company" value={f.name} onChangeText={(x) => setF({ ...f, name: x })} maxLength={120} />
        <Field label="Sector" value={f.sector} onChangeText={(x) => setF({ ...f, sector: x })} maxLength={60} />
        <Field label="Your ticket (₹)" value={f.ticket} onChangeText={(x) => setF({ ...f, ticket: x })} keyboardType="decimal-pad" />
        <Field label="Pre-money valuation (₹)" value={f.val} onChangeText={(x) => setF({ ...f, val: x })} keyboardType="decimal-pad" />
        <Text style={{ color: c.muted, fontSize: 13, fontWeight: '600' }}>Conviction</Text>
        <Pills value={f.conviction} onChange={(k) => setF({ ...f, conviction: Number(k) })} options={[[1, '1'], [2, '2'], [3, '3'], [4, '4'], [5, '5']]} />
        <Text style={{ color: c.muted, fontSize: 13, fontWeight: '600' }}>Risk</Text>
        <Pills value={f.risk} onChange={(k) => setF({ ...f, risk: k })} options={[['low', 'Low'], ['medium', 'Medium'], ['high', 'High']]} />
        <Field label="Thesis and notes" value={f.thesis} onChangeText={(x) => setF({ ...f, thesis: x })} multiline maxLength={2000} />
        {sel ? (
          <>
            <Text style={{ color: c.muted, fontSize: 13, fontWeight: '600' }}>Stage</Text>
            <Pills value={sel.stage} onChange={(k) => { setSel({ ...sel, stage: k }); run(supabase.from('deals').update({ stage: k }).eq('id', sel.id)); }} options={STAGES} />
            <Text style={{ color: c.ink, fontWeight: '800' }}>Due diligence {myChecks.length ? `(${myChecks.filter((x) => x.done).length}/${myChecks.length})` : ''}</Text>
            {myChecks.map((x) => (
              <ListRow key={x.id} title={x.done ? `✓ ${x.label}` : x.label}
                right={<View style={{ flexDirection: 'row', gap: 6 }}>
                  <Button title={x.done ? 'Undo' : 'Done'} size="sm" kind="secondary" onPress={() => run(supabase.from('deal_checks').update({ done: !x.done }).eq('id', x.id))} />
                  <Button title="×" size="sm" kind="secondary" onPress={() => run(supabase.from('deal_checks').delete().eq('id', x.id))} /></View>} />))}
            <Field label="Add a check" value={newCheck} onChangeText={setNewCheck} maxLength={160} />
            <Button title="Add check" kind="secondary" disabled={!newCheck.trim()} onPress={async () => { if (await run(supabase.from('deal_checks').insert({ deal_id: sel.id, label: newCheck.trim() }))) setNewCheck(''); }} />
          </>
        ) : null}
        <ErrorText text={err} />
        <Button title="Save" onPress={save} />
        {sel ? <Button title="Delete deal" kind="danger" onPress={() => run(supabase.from('deals').delete().eq('id', sel.id), true)} /> : null}
      </Sheet>
    </Screen>
  );
}
