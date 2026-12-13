import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useCallback, useMemo, useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { Header } from '../../src/components/Header';
import { WalletPanel } from '../../src/components/WalletPanel';
import { LineChart } from '../../src/components/LineChart';
import { Button, Card, Empty, ErrorText, Screen, st } from '../../src/components/ui';
import { useUserId } from '../../src/lib/auth';
import { inr, portfolioSeries, portfolioTotals, type InvestmentRecord } from '../../src/lib/calc';
import { errorText, supabase } from '../../src/lib/supabase';
import { c } from '../../src/theme';

type Row = InvestmentRecord & { company: { id: string; name: string } | null };
type Tab = 'invest' | 'invested' | 'pl' | 'following';

export default function Portfolio() {
  const uid = useUserId();
  const { pay } = useLocalSearchParams<{ pay?: string }>();
  const [rows, setRows] = useState<Row[]>([]);
  const [companies, setCompanies] = useState<{ id: string; name: string }[]>([]);
  const [follows, setFollows] = useState<{ id: string; name: string }[]>([]);
  const [focus, setFocus] = useState<string | null>(null); // company id shown on the chart
  const [tab, setTab] = useState<Tab>('invested');
  const [err, setErr] = useState<string | null>(null);

  useFocusEffect(useCallback(() => {
    (async () => {
      const [inv, cos, fol] = await Promise.all([
        supabase.from('investments').select('id,company_id,amount_invested,invested_on,valuations:investment_valuations(valued_on,value),company:companies(id,name)').eq('user_id', uid),
        supabase.from('companies').select('id,name').eq('status', 'approved').order('name'),
        supabase.from('follows').select('company:companies(id,name)').eq('user_id', uid),
      ]);
      const e = inv.error || cos.error || fol.error;
      if (e) setErr(errorText(e));
      setRows(((inv.data ?? []) as unknown as Row[]).map((r) => ({ ...r, amount_invested: Number(r.amount_invested), valuations: r.valuations.map((v) => ({ ...v, value: Number(v.value) })) })));
      setCompanies(cos.data ?? []);
      setFollows(((fol.data ?? []) as unknown as { company: { id: string; name: string } | null }[]).flatMap((f) => (f.company ? [f.company] : [])));
    })();
  }, [uid]));

  const shown = focus ? rows.filter((r) => r.company_id === focus) : rows;
  const series = useMemo(() => portfolioSeries(shown), [shown]);
  const totals = useMemo(() => portfolioTotals(shown), [shown]);
  const investedCompanies = [...new Map(rows.map((r) => [r.company_id, r.company?.name ?? 'Company'])).entries()];

  return (
    <Screen header={<Header variant="inner" title="Portfolio" />}>
      <WalletPanel payTo={typeof pay === 'string' ? pay : undefined} />
      <Card>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start' }}>
          <Text style={st.h2} numberOfLines={1}>{focus ? rows.find((r) => r.company_id === focus)?.company?.name : 'All holdings'}</Text>
          <View style={{ alignItems: 'flex-end' }}>
            <Text style={{ color: c.ink, fontSize: 18.5, fontWeight: '700' }}>{inr(totals.current)}</Text>
            <Text style={{ color: totals.isProfit ? c.gain : c.loss, fontSize: 12 }}>{totals.amount >= 0 ? '+' : ''}{inr(totals.amount)} ({totals.pct}%)</Text>
          </View>
        </View>
        <LineChart points={series} />
        <Text style={{ color: c.muted, fontSize: 11 }}>Money in ₹ by month, from investments you recorded. DEDRO does not process payments.</Text>
        {focus ? <Button title="Show all holdings" kind="ghost" onPress={() => setFocus(null)} /> : null}
      </Card>

      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
        {([['invest', 'Invest'], ['pl', 'Profit / Loss'], ['invested', 'Invested companies'], ['following', 'Following']] as [Tab, string][]).map(([k, l]) => (
          <Pressable key={k} onPress={() => setTab(k)} style={{ flexBasis: '47%', flexGrow: 1, minHeight: 56, borderRadius: 14, borderWidth: 1, borderColor: tab === k ? c.amethyst : c.line, backgroundColor: tab === k ? c.amethystDeep : c.surface, justifyContent: 'center', padding: 12 }}>
            <Text style={{ color: c.ink, fontWeight: '600' }}>{l}</Text>
          </Pressable>
        ))}
      </View>
      <ErrorText text={err} />

      {tab === 'invest' && (companies.length === 0
        ? <Empty title="No registered companies yet" body="Approved companies will appear here." />
        : companies.map((co) => (
          <Card key={co.id}><Pressable onPress={() => router.push(`/invest/${co.id}`)}>
            <Text style={{ color: c.ink, fontWeight: '600' }}>{co.name}</Text>
            <Text style={{ color: c.muted, fontSize: 11 }}>Send your details — the company contacts you directly</Text>
          </Pressable></Card>)))}

      {tab === 'invested' && (
        <>
          <Button title="Record an investment" onPress={() => router.push('/portfolio-record')} />
          {investedCompanies.length === 0
            ? <Empty title="Nothing recorded yet" body="After you invest with a company directly, record the amount and payment reference here. Your totals stay at ₹0 until then." />
            : investedCompanies.map(([id, name]) => (
              <Card key={id}><Pressable onPress={() => setFocus(id)}>
                <Text style={{ color: c.ink, fontWeight: '600' }}>{name}</Text>
                <Text style={{ color: c.muted, fontSize: 11 }}>Tap to show this company on the graph</Text>
              </Pressable></Card>))}
        </>
      )}

      {tab === 'pl' && (rows.length === 0 ? <Empty title="₹0 invested" body="Stats appear once you record an investment." /> : rows.map((r) => {
        const t = portfolioTotals([r]);
        const months = Math.max(0, Math.round((Date.now() - new Date(r.invested_on).getTime()) / (30.44 * 864e5)));
        return (
          <Card key={r.id}>
            <Text style={{ color: c.ink, fontWeight: '600' }}>{r.company?.name}</Text>
            <Text style={{ color: c.muted }}>Invested {inr(t.invested)} · {months} month{months === 1 ? '' : 's'} · now {inr(t.current)}</Text>
            <Text style={{ color: t.isProfit ? c.gain : c.loss, fontWeight: '600' }}>{t.isProfit ? 'Profit' : 'Loss'} {inr(Math.abs(t.amount))} ({t.pct}%)</Text>
            <Button title="Add a value update" kind="ghost" onPress={() => router.push(`/portfolio-record?investment=${r.id}`)} />
          </Card>
        );
      }))}

      {tab === 'following' && (follows.length === 0
        ? <Empty title="Not following anyone" body="Tap Follow on a Home ad to track a company here." />
        : follows.map((f) => <Card key={f.id}><Pressable onPress={() => router.push(`/company/${f.id}`)}><Text style={{ color: c.ink, fontWeight: '600' }}>{f.name}</Text></Pressable></Card>))}
    </Screen>
  );
}
