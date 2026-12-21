import { useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Text, View } from 'react-native';
import { Header } from '../src/components/Header';
import { Badge, Button, Card, ErrorText, Field, ListRow, Notice, PageTitle, Screen, Segmented } from '../src/components/ui';
import { breakEven, comps, dcf, exitScenarios, memo, rounds } from '../src/lib/dealmath';
import { download } from '../src/lib/download';
import { inrShort } from '../src/lib/format';
import { fileName } from '../src/lib/notes';
import { c, sp } from '../src/theme';

type Tool = 'value' | 'dilution' | 'returns' | 'comps' | 'memo';
const num = (s: string) => { const t = s.replace(/[,₹\s]/g, ''); if (t === '') return null; const n = Number(t); return Number.isFinite(n) ? n : NaN; };
const list = (s: string) => s.split(/[,\n;]+/).map((x) => num(x)).filter((x): x is number => x !== null);
const pct = (n: number) => `${n.toLocaleString('en-IN', { maximumFractionDigits: 2 })}%`;

function Row({ label, value, first }: { label: string; value: string; first?: boolean }) {
  return <ListRow first={first} title={label} value={value} />;
}

/** Deal calculators. Each one is plain arithmetic on the numbers you type. None is a valuation, a forecast or advice. */
export default function DealTools() {
  const p = useLocalSearchParams<{ ticket?: string; pre?: string }>();
  const [tool, setTool] = useState<Tool>('value');
  return (
    <Screen header={<Header variant="inner" />} withNav={false}>
      <PageTitle title="Deal calculators" subtitle="Check the numbers before you decide" />
      <Notice text="These do arithmetic on what you type. The answer is only as good as your assumptions. They are not a valuation or advice, and nothing is saved." />
      <Segmented value={tool} onChange={setTool} options={[['value', 'Cash flow'], ['dilution', 'Dilution'], ['returns', 'Returns'], ['comps', 'Comps'], ['memo', 'Memo']]} />
      {tool === 'value' ? <Value /> : tool === 'dilution' ? <Dilution pre={p.pre} /> : tool === 'returns' ? <Returns ticket={p.ticket} pre={p.pre} /> : tool === 'comps' ? <Comps /> : <MemoTool ticket={p.ticket} pre={p.pre} />}
    </Screen>
  );
}

function Value() {
  const [flows, setFlows] = useState('');
  const [rate, setRate] = useState('15');
  const [growth, setGrowth] = useState('4');
  const fl = list(flows);
  const bad = flows.trim() !== '' && fl.some(Number.isNaN);
  const r = bad ? null : dcf(fl, Number(rate), Number(growth));
  return (
    <Card style={{ gap: sp.md }}>
      <Text style={{ color: c.muted, lineHeight: 20 }}>Add up what future cash is worth today. Type the cash you expect each year, one number per year, separated by commas.</Text>
      <Field label="Expected cash each year (₹)" value={flows} onChangeText={setFlows} placeholder="e.g. 2000000, 3500000, 5000000" hint="Year 1 first. Up to 30 years." />
      <Field label="Discount rate (% a year)" value={rate} onChangeText={setRate} keyboardType="decimal-pad" hint="The return you need for the risk. Higher means cash later is worth less." />
      <Field label="Growth after the last year (% a year)" value={growth} onChangeText={setGrowth} keyboardType="decimal-pad" hint="Must be below the discount rate." />
      <ErrorText text={bad ? 'Every year must be a number.' : fl.length && !r ? 'The discount rate must be above zero and above the growth rate.' : null} />
      {r ? (
        <View>
          <Row first label="Value of the years you listed" value={inrShort(r.pv)} />
          <Row label="Value of everything after" value={inrShort(r.tv)} />
          <Row label="Total value today" value={inrShort(r.ev)} />
          {r.tvShare !== null ? <Row label="Share that comes from after the last year" value={pct(r.tvShare)} /> : null}
          {r.tvShare !== null && r.tvShare > 75 ? <Text style={{ color: c.caution, fontSize: 12.5, marginTop: 6 }}>Most of this value rests on what happens after your listed years. Treat it with care.</Text> : null}
        </View>
      ) : <Text style={{ color: c.faint }}>Enter the yearly cash to see the result.</Text>}
    </Card>
  );
}

function Dilution({ pre }: { pre?: string }) {
  const [own, setOwn] = useState('');
  const [rs, setRs] = useState<{ pre: string; raise: string }[]>([{ pre: pre ?? '', raise: '' }, { pre: '', raise: '' }]);
  const set = (i: number, k: 'pre' | 'raise', v: string) => setRs((s) => s.map((x, j) => (j === i ? { ...x, [k]: v } : x)));
  const start = num(own);
  const parsed = rs.map((x) => ({ preMoney: num(x.pre), raise: num(x.raise) }));
  const used = parsed.filter((x) => x.preMoney !== null || x.raise !== null);
  const valid = start !== null && !Number.isNaN(start) && used.length > 0 && used.every((x) => x.preMoney !== null && x.raise !== null && !Number.isNaN(x.preMoney) && !Number.isNaN(x.raise));
  const out = valid ? rounds(start as number, used.map((x) => ({ preMoney: x.preMoney as number, raise: x.raise as number }))) : null;
  return (
    <Card style={{ gap: sp.md }}>
      <Text style={{ color: c.muted, lineHeight: 20 }}>See how much of a company you keep as new money comes in. Each new round makes your share a little smaller.</Text>
      <Field label="Your share today (%)" value={own} onChangeText={setOwn} keyboardType="decimal-pad" hint="Between 0 and 100." />
      {rs.map((x, i) => (
        <View key={i} style={{ gap: sp.sm }}>
          <Text style={{ color: c.ink, fontWeight: '800' }}>Round {i + 1}</Text>
          <Field label="Value before the round (₹)" value={x.pre} onChangeText={(v) => set(i, 'pre', v)} keyboardType="decimal-pad" />
          <Field label="New money raised (₹)" value={x.raise} onChangeText={(v) => set(i, 'raise', v)} keyboardType="decimal-pad" />
        </View>))}
      <View style={{ flexDirection: 'row', gap: sp.sm }}>
        {rs.length < 6 ? <Button title="Add a round" size="sm" kind="secondary" onPress={() => setRs((s) => [...s, { pre: '', raise: '' }])} /> : null}
        {rs.length > 1 ? <Button title="Remove last" size="sm" kind="secondary" onPress={() => setRs((s) => s.slice(0, -1))} /> : null}
      </View>
      {valid && !out ? <ErrorText text="Check the numbers: values and money raised must be above zero, and your share between 0 and 100." /> : null}
      {out ? (
        <View>
          {out.map((x, i) => (
            <ListRow key={i} first={i === 0} title={`After round ${i + 1}`} subtitle={`Value after the round ${inrShort(x.postMoney)} · new investors hold ${pct(x.investorPct)}`} value={pct(x.ownedAfter)} />))}
          <Text style={{ color: c.muted, fontSize: 12.5, marginTop: 6 }}>You would keep {pct(out[out.length - 1].ownedAfter)} of today's {pct(start as number)}. Your money is not lost: the same share is simply worth a different amount.</Text>
        </View>
      ) : <Text style={{ color: c.faint }}>Fill in your share and at least one round.</Text>}
    </Card>
  );
}

function Returns({ ticket, pre }: { ticket?: string; pre?: string }) {
  const [inv, setInv] = useState(ticket ?? '');
  const [post, setPost] = useState(pre && ticket ? String((num(pre) ?? 0) + (num(ticket) ?? 0)) : '');
  const [yrs, setYrs] = useState('5');
  const [dil, setDil] = useState('30');
  const [ex, setEx] = useState({ low: '', base: '', high: '' });
  const I = num(inv), P = num(post), Y = num(yrs), D = num(dil);
  const exits = ([['Low', ex.low], ['Base', ex.base], ['High', ex.high]] as const).map(([label, v]) => ({ label, exitValue: num(v) })).filter((x) => x.exitValue !== null && !Number.isNaN(x.exitValue)) as { label: string; exitValue: number }[];
  const ok = [I, P, Y, D].every((x) => x !== null && !Number.isNaN(x));
  const out = ok && exits.length ? exitScenarios({ invest: I as number, entryPostMoney: P as number, years: Y as number, futureDilution: D as number, exits }) : null;
  const be = ok ? breakEven(I as number, P as number, D as number) : null;
  return (
    <Card style={{ gap: sp.md }}>
      <Text style={{ color: c.muted, lineHeight: 20 }}>Try a low, a base and a high exit and see what your money could turn into. These are scenarios you choose, not predictions.</Text>
      <Field label="Your investment (₹)" value={inv} onChangeText={setInv} keyboardType="decimal-pad" />
      <Field label="Company value right after you invest (₹)" value={post} onChangeText={setPost} keyboardType="decimal-pad" hint="Value before the round plus new money." />
      <Field label="Years until you sell" value={yrs} onChangeText={setYrs} keyboardType="decimal-pad" />
      <Field label="Share you may lose to later rounds (%)" value={dil} onChangeText={setDil} keyboardType="decimal-pad" hint="Later funding rounds shrink your share. 20 to 40 is common, but yours may differ." />
      <Field label="Low exit: company sells for (₹)" value={ex.low} onChangeText={(v) => setEx({ ...ex, low: v })} keyboardType="decimal-pad" />
      <Field label="Base exit (₹)" value={ex.base} onChangeText={(v) => setEx({ ...ex, base: v })} keyboardType="decimal-pad" />
      <Field label="High exit (₹)" value={ex.high} onChangeText={(v) => setEx({ ...ex, high: v })} keyboardType="decimal-pad" />
      {ok && !out && exits.length ? <ErrorText text="Check the numbers: your investment cannot be more than the company value, years must be above zero and the lost share below 100." /> : null}
      {out ? (
        <View>
          <Row first label="Your share when you buy" value={pct(out.entryPct)} />
          <Row label="Your share when you sell" value={pct(out.exitPct)} />
          {be ? <Row label="Company must sell for at least" value={inrShort(be)} /> : null}
          {out.rows.map((x) => (
            <ListRow key={x.label} title={`${x.label}: sells for ${inrShort(x.exitValue)}`} subtitle={`You receive ${inrShort(x.proceeds)} · ${x.moic}x your money`} value={`${x.irr >= 0 ? '+' : ''}${x.irr}% a year`} tone={x.irr >= 0 ? 'gain' : 'loss'} />))}
          <Text style={{ color: c.muted, fontSize: 12.5, marginTop: 6 }}>Most young companies return nothing, so a table of good outcomes is a best case, not an average.</Text>
        </View>
      ) : <Text style={{ color: c.faint }}>Enter at least one exit value to see the result.</Text>}
    </Card>
  );
}

function Comps() {
  const [mult, setMult] = useState('');
  const [metric, setMetric] = useState('');
  const m = list(mult);
  const M = num(metric);
  const bad = (mult.trim() !== '' && m.some(Number.isNaN)) || (M !== null && Number.isNaN(M));
  const r = !bad && M !== null ? comps(m, M) : null;
  return (
    <Card style={{ gap: sp.md }}>
      <Text style={{ color: c.muted, lineHeight: 20 }}>Look at what similar companies are valued at, as a multiple of something like yearly sales, and apply the range to this company.</Text>
      <Field label="Multiples of similar companies" value={mult} onChangeText={setMult} placeholder="e.g. 2.5, 4, 3.2, 6" hint="At least two. Example: a company worth 4 times its yearly sales has a multiple of 4." />
      <Field label="This company's number (₹)" value={metric} onChangeText={setMetric} keyboardType="decimal-pad" hint="The same measure, such as yearly sales." />
      <ErrorText text={bad ? 'Use numbers only.' : null} />
      {r ? (
        <View>
          <Row first label="Lowest multiple" value={`${r.low}x`} />
          <Row label="Middle (median)" value={`${r.median}x`} />
          <Row label="Highest multiple" value={`${r.high}x`} />
          <Row label="Implied value, low" value={inrShort(r.implied.low)} />
          <Row label="Implied value, middle" value={inrShort(r.implied.median)} />
          <Row label="Implied value, high" value={inrShort(r.implied.high)} />
          <Text style={{ color: c.muted, fontSize: 12.5, marginTop: 6 }}>Only as good as how alike the companies really are. Small samples mislead.</Text>
        </View>
      ) : <Text style={{ color: c.faint }}>Enter two or more multiples and the company number.</Text>}
    </Card>
  );
}

function MemoTool({ ticket, pre }: { ticket?: string; pre?: string }) {
  const [f, setF] = useState({ name: '', sector: '', stage: 'Under review', ticket: ticket ?? '', val: pre ?? '', thesis: '', decision: '' });
  const [risk, setRisk] = useState<'low' | 'medium' | 'high'>('medium');
  const [conv, setConv] = useState(3);
  const t = num(f.ticket) ?? 0, v = num(f.val) ?? 0;
  const bad = Number.isNaN(t) || Number.isNaN(v);
  return (
    <Card style={{ gap: sp.md }}>
      <Text style={{ color: c.muted, lineHeight: 20 }}>Turns what you type into a plain memo you can download. It is a template, not an opinion.</Text>
      <Field label="Company" value={f.name} onChangeText={(x) => setF({ ...f, name: x })} maxLength={120} />
      <Field label="Sector" value={f.sector} onChangeText={(x) => setF({ ...f, sector: x })} maxLength={60} />
      <Field label="Your ticket (₹)" value={f.ticket} onChangeText={(x) => setF({ ...f, ticket: x })} keyboardType="decimal-pad" />
      <Field label="Company valuation (₹)" value={f.val} onChangeText={(x) => setF({ ...f, val: x })} keyboardType="decimal-pad" />
      <View style={{ flexDirection: 'row', gap: sp.sm, flexWrap: 'wrap' }}>
        {(['low', 'medium', 'high'] as const).map((k) => <Button key={k} title={`${k} risk`} size="sm" kind={risk === k ? 'primary' : 'secondary'} onPress={() => setRisk(k)} />)}
        <Badge label={`Conviction ${conv} of 5`} tone="blue" />
        <Button title="−" size="sm" kind="secondary" disabled={conv <= 1} onPress={() => setConv(conv - 1)} />
        <Button title="+" size="sm" kind="secondary" disabled={conv >= 5} onPress={() => setConv(conv + 1)} />
      </View>
      <Field label="Thesis" value={f.thesis} onChangeText={(x) => setF({ ...f, thesis: x })} multiline maxLength={2000} />
      <Field label="Decision" value={f.decision} onChangeText={(x) => setF({ ...f, decision: x })} multiline maxLength={1000} />
      <ErrorText text={bad ? 'Ticket and valuation must be numbers.' : null} />
      <Button title="Download memo" disabled={!f.name.trim() || bad} onPress={() => download(fileName(`${f.name} memo`), memo({ name: f.name.trim(), sector: f.sector.trim(), stage: f.stage, ticket: t, valuation: v, risk, conviction: conv, thesis: f.thesis, done: 0, total: 0, open: [], decision: f.decision }))} />
    </Card>
  );
}
