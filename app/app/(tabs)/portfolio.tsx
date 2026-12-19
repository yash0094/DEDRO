import { router, useFocusEffect } from 'expo-router';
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

  const [view, setView] = useState<'overview' | 'wallet' | 'investments'>('overview');
  const [hide, setHide] = useState(false);
  const [range, setRange] = useState<'1M' | '3M' | '6M' | '1Y' | '2Y'>('1Y');
  const months = { '1M': 1, '3M': 3, '6M': 6, '1Y': 12, '2Y': 24 }[range];
  const ranged = series.slice(-Math.max(2, months + 1));
  const money = (n: number) => (hide ? '₹ ••••••' : inr(n));
  const alloc = investedCompanies.map(([id, name]) => {
    const v = portfolioTotals(rows.filter((r) => r.company_id === id)).current;
    return { id, name, v };
  }).sort((x, y) => y.v - x.v);
  const allocTotal = alloc.reduce((t, x) => t + x.v, 0) || 1;

  return (
    <Screen header={<Header variant="inner" title="" />}>
      <View style={{ gap: 6 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
          <Text style={{ color: c.ink, fontSize: 30, fontWeight: '700' }}>Portfolio</Text>
          <View style={{ backgroundColor: c.active, borderRadius: 999, paddingHorizontal: 9, paddingVertical: 3 }}>
            <Text style={{ color: c.muted, fontSize: 11, fontWeight: '700' }}>Simulated</Text>
          </View>
        </View>
        <Text style={{ color: c.muted, fontSize: 14, lineHeight: 20 }}>Your net worth, performance and allocation.</Text>
        <View style={{ flexDirection: 'row', gap: 10, marginTop: 6 }}>
          <Button title="Add funds" onPress={() => setView('wallet')} style={{ flex: 1, borderRadius: 12 }} />
          <Button title="Transfer" kind="ghost" onPress={() => setView('wallet')} style={{ flex: 1, borderRadius: 12 }} />
        </View>
      </View>

      <View style={{ flexDirection: 'row', gap: 8 }}>
        {([['overview', 'Overview'], ['wallet', 'Wallet'], ['investments', 'Investments']] as ['overview' | 'wallet' | 'investments', string][]).map(([k, l]) => (
          <Pressable key={k} onPress={() => setView(k)} style={{ borderRadius: 12, borderWidth: 1, borderColor: view === k ? c.amethyst : 'transparent', backgroundColor: view === k ? c.active : 'transparent', paddingHorizontal: 14, paddingVertical: 9 }}>
            <Text style={{ color: view === k ? c.ink : c.faint, fontWeight: '700', fontSize: 13.5 }}>{l}</Text>
          </Pressable>
        ))}
      </View>
      <ErrorText text={err} />

      {view === 'wallet' ? <WalletPanel /> : null}

      {view === 'overview' ? (
        <>
          <Card>
            <Pressable onPress={() => setHide((h) => !h)} style={{ flexDirection: 'row', gap: 8, alignItems: 'center' }} accessibilityLabel="Hide or show balance">
              <Text style={{ color: c.faint, fontSize: 13 }}>Total portfolio value</Text>
              <Text style={{ color: c.faint, fontSize: 13 }}>{hide ? '🙈' : '👁'}</Text>
            </Pressable>
            <Text style={{ color: c.ink, fontSize: 34, fontWeight: '800' }}>{money(totals.current)}</Text>
            <Text style={{ color: totals.isProfit ? c.gain : c.loss, fontSize: 13 }}>{hide ? '••••' : `${totals.amount >= 0 ? '↗ +' : '↘ '}${inr(totals.amount)} (${totals.pct}%) all time`}</Text>
            <View style={{ flexDirection: 'row', gap: 6, justifyContent: 'center', marginTop: 6 }}>
              {(['1M', '3M', '6M', '1Y', '2Y'] as const).map((k) => (
                <Pressable key={k} onPress={() => setRange(k)} style={{ borderRadius: 10, paddingHorizontal: 12, paddingVertical: 6, backgroundColor: range === k ? c.active : 'transparent' }}>
                  <Text style={{ color: range === k ? c.ink : c.faint, fontWeight: '700', fontSize: 12.5 }}>{k}</Text>
                </Pressable>
              ))}
            </View>
            {hide ? null : <LineChart points={ranged} height={200} />}
            <Text style={{ color: c.faint, fontSize: 11 }}>Built from investments you recorded. DEDRO does not process payments.</Text>
          </Card>

          <View style={{ flexDirection: 'row', gap: 10 }}>
            <View style={{ flex: 1, backgroundColor: c.surface, borderRadius: 14, borderWidth: 1, borderColor: c.line, padding: 14, gap: 4 }}>
              <Text style={{ color: c.faint, fontSize: 12 }}>Total invested</Text>
              <Text style={{ color: c.ink, fontSize: 19, fontWeight: '800' }}>{money(totals.invested)}</Text>
              <Text style={{ color: c.faint, fontSize: 11 }}>{rows.length} holding{rows.length === 1 ? '' : 's'}</Text>
            </View>
            <View style={{ flex: 1, backgroundColor: c.surface, borderRadius: 14, borderWidth: 1, borderColor: c.line, padding: 14, gap: 4 }}>
              <Text style={{ color: c.faint, fontSize: 12 }}>Profit and loss</Text>
              <Text style={{ color: totals.isProfit ? c.gain : c.loss, fontSize: 19, fontWeight: '800' }}>{hide ? '••••' : `${totals.amount >= 0 ? '+' : ''}${inr(totals.amount)}`}</Text>
              <Text style={{ color: c.faint, fontSize: 11 }}>{totals.pct}% all time</Text>
            </View>
          </View>

          <Card>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
              <Text style={st.h2}>Asset allocation</Text>
              <Text style={{ color: c.faint, fontSize: 12 }}>{alloc.length} compan{alloc.length === 1 ? 'y' : 'ies'}</Text>
            </View>
            {alloc.length === 0 ? <Text style={{ color: c.muted }}>Nothing recorded yet. Record an investment under Investments.</Text> : alloc.map((a) => {
              const pct = (a.v / allocTotal) * 100;
              return (
                <Pressable key={a.id} onPress={() => { setFocus(a.id); setView('investments'); }} style={{ gap: 5 }}>
                  <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
                    <Text style={{ color: c.ink, fontSize: 13.5, flex: 1 }} numberOfLines={1}>{a.name}</Text>
                    <Text style={{ color: c.muted, fontSize: 13 }}>{hide ? '••••' : inr(a.v)}  {pct.toFixed(1)}%</Text>
                  </View>
                  <View style={{ height: 6, borderRadius: 3, backgroundColor: c.active }}><View style={{ height: 6, borderRadius: 3, width: `${Math.max(2, pct)}%`, backgroundColor: c.amethyst }} /></View>
                </Pressable>
              );
            })}
          </Card>

          <Card>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
              <Text style={st.h2}>Goals</Text>
              <Pressable onPress={() => router.push('/s/goals')}><Text style={{ color: c.amethystBright, fontWeight: '600' }}>All goals</Text></Pressable>
            </View>
            <Text style={{ color: c.faint, fontSize: 12 }}>Savings, investment and portfolio goals with a target and date.</Text>
          </Card>
          <Text style={{ color: c.faint, fontSize: 11.5 }}>Balances shown here come from your own records and the demo wallet. Nothing here is investment advice.</Text>
        </>
      ) : null}

      {view === 'investments' ? (<>
      {focus ? <Button title="Show all holdings" kind="ghost" onPress={() => setFocus(null)} /> : null}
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
      </>) : null}
    </Screen>
  );
}
