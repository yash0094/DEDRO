import { useState } from 'react';
import { ScrollView, Text, View } from 'react-native';
import { Header } from '../src/components/Header';
import { Card, Chip, Field, Screen } from '../src/components/ui';
import { cagr, compoundInterest, inr, margins, profitLoss, simpleInterest } from '../src/lib/calc';
import { c } from '../src/theme';

type Kind = 'si' | 'ci' | 'pl' | 'turnover' | 'cagr';
const n = (s: string) => { const v = Number(s.replace(/,/g, '')); return Number.isFinite(v) ? v : 0; };

function Result({ rows }: { rows: [string, string][] }) {
  return (
    <Card style={{ borderColor: c.amethyst }}>
      {rows.map(([k, v]) => (
        <View key={k} style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
          <Text style={{ color: c.muted }}>{k}</Text><Text style={{ color: c.ink, fontWeight: '800', fontSize: 16 }}>{v}</Text>
        </View>
      ))}
    </Card>
  );
}

export default function Calculators() {
  const [kind, setKind] = useState<Kind>('si');
  const [a, setA] = useState(''); const [b, setB] = useState(''); const [d, setD] = useState('');

  let fields: [string, string, (t: string) => void][] = [];
  let rows: [string, string][] = [];
  if (kind === 'si' || kind === 'ci') {
    fields = [['Principal (₹)', a, setA], ['Rate (% per year)', b, setB], ['Years', d, setD]];
    const r = kind === 'si' ? simpleInterest(n(a), n(b), n(d)) : compoundInterest(n(a), n(b), n(d), 12);
    rows = [['Interest', inr(r.interest)], ['Total', inr(r.total)]];
  } else if (kind === 'pl') {
    fields = [['Cost (₹)', a, setA], ['Selling price / revenue (₹)', b, setB]];
    const r = profitLoss(n(a), n(b));
    rows = [[r.isProfit ? 'Profit' : 'Loss', inr(Math.abs(r.amount))], ['Percent', `${r.pct}%`]];
  } else if (kind === 'turnover') {
    fields = [['Turnover (₹)', a, setA], ['Cost of goods (₹)', b, setB], ['Other expenses (₹)', d, setD]];
    const r = margins(n(a), n(b), n(d));
    rows = [['Gross profit', `${inr(r.gross)} (${r.grossPct}%)`], ['Net profit', `${inr(r.net)} (${r.netPct}%)`]];
  } else {
    fields = [['Start value (₹)', a, setA], ['End value (₹)', b, setB], ['Years', d, setD]];
    rows = [['CAGR', `${cagr(n(a), n(b), n(d))}% per year`]];
  }

  return (
    <Screen header={<Header variant="inner" title="Calculators" />} withNav={false}>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
        {([['si', 'Simple interest'], ['ci', 'Compound interest'], ['pl', 'Profit / loss'], ['turnover', 'Turnover & margin'], ['cagr', 'CAGR']] as [Kind, string][]).map(([k, l]) => (
          <Chip key={k} label={l} active={kind === k} onPress={() => { setKind(k); setA(''); setB(''); setD(''); }} />
        ))}
      </ScrollView>
      {fields.map(([label, value, set]) => <Field key={label} label={label} value={value} onChangeText={set} keyboardType="numeric" />)}
      <Result rows={rows} />
      {kind === 'ci' ? <Text style={{ color: c.muted, fontSize: 12 }}>Compounded monthly.</Text> : null}
    </Screen>
  );
}
