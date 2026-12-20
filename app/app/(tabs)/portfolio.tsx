import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { Header } from '../../src/components/Header';
import { Wallet } from '../../src/components/Wallet';
import { InvestmentForm } from '../../src/components/InvestmentForm';
import { Progress } from '../../src/components/kit';
import { LineChart } from '../../src/components/LineChart';
import { Badge, Button, Card, Empty, ErrorText, ListRow, Notice, PageTitle, Screen, SectionHeader, Shimmer, StatTile, Segmented } from '../../src/components/ui';
import { useAuth } from '../../src/lib/auth';
import { currentValue, inr, series, split, totals, type Investment } from '../../src/lib/calc';
import { inrShort } from '../../src/lib/format';
import { supabase } from '../../src/lib/supabase';
import { rows, useLoad } from '../../src/lib/useLoad';
import { c, num, r, sp } from '../../src/theme';

type View_ = 'overview' | 'wallet' | 'investments';
const RANGES = { '1M': 2, '3M': 4, '6M': 7, '1Y': 13, '2Y': 25 } as const;

export default function Portfolio() {
  const { uid } = useAuth();
  const params = useLocalSearchParams<{ view?: string; do?: string }>();
  const pv = (params.view === 'wallet' || params.view === 'investments' ? params.view : 'overview') as View_;
  const [view, setView] = useState<View_>(pv);
  useEffect(() => setView(pv), [pv]);
  const pick = (v: View_) => { setView(v); router.setParams({ view: v === 'overview' ? '' : v }); };
  const [hide, setHide] = useState(false);
  const [range, setRange] = useState<keyof typeof RANGES>('1Y');
  const [form, setForm] = useState(false);

  const data = useLoad(async () => {
    const [inv, w, goals] = await Promise.all([
      supabase.from('investments').select('*, valuations(valued_on,value)').eq('user_id', uid).order('invested_on', { ascending: false }),
      supabase.rpc('wallet_status'),
      supabase.from('goals').select('*').eq('user_id', uid).order('created_at').limit(3),
    ]);
    const wal = w.data as { open?: boolean; balance?: number } | null;
    return {
      inv: rows(inv).map((x) => ({ ...x, amount: Number(x.amount), valuations: (x.valuations ?? []).map((v: { valued_on: string; value: number }) => ({ ...v, value: Number(v.value) })) })) as Investment[],
      cash: wal?.open ? (wal.balance ?? 0) / 100 : 0,
      goals: rows(goals) as { id: string; title: string; target: number; saved: number; due_on: string | null }[],
    };
  }, [uid]);

  const inv = data.data?.inv ?? [];
  const t = totals(inv);
  const cash = data.data?.cash ?? 0;
  const all = series(inv);
  const ranged = all.slice(-RANGES[range]);
  const change = ranged.length > 1 ? ranged[ranged.length - 1].value - ranged[0].value : 0;
  const changePct = ranged.length > 1 && ranged[0].value ? Math.round((change / ranged[0].value) * 10000) / 100 : 0;
  const monthly = useMemo(() => all.slice(-7).map((p, i, a) => (i ? { month: p.month, pl: p.value - a[i - 1].value } : null)).filter(Boolean) as { month: string; pl: number }[], [all]);
  const byCat = split(inv, 'category');
  const allocation = [...byCat, ...(cash ? [{ name: 'Cash (demo wallet)', value: cash, pct: 0 }] : [])];
  const allocTotal = allocation.reduce((s, x) => s + x.value, 0) || 1;
  const top = [...inv].sort((a, b) => currentValue(b) - currentValue(a)).slice(0, 5);
  const m = (n: number) => (hide ? '₹ ••••' : inrShort(n));

  return (
    <Screen header={<Header />}>
      <PageTitle title="Portfolio" badge="Simulated" subtitle="Net worth, wallet and investments. Demo money only.">
        <Button title="Add funds" onPress={() => router.push('/portfolio?view=wallet&do=add')} style={{ flex: 1, minWidth: 130 }} />
        <Button title="Transfer" kind="secondary" onPress={() => router.push('/portfolio?view=wallet&do=send')} style={{ flex: 1, minWidth: 130 }} />
      </PageTitle>
      <Segmented value={view} onChange={pick} options={[['overview', 'Overview'], ['wallet', 'Wallet'], ['investments', 'Investments']]} />
      <ErrorText text={data.err} />

      {view === 'wallet' ? <Wallet /> : null}


      {view === 'overview' ? (!data.data ? <Shimmer width="100%" height={260} radius={12} /> : (
        <>
          <Card>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
              <Pressable onPress={() => setHide((h) => !h)} accessibilityRole="button" accessibilityLabel={hide ? 'Show balances' : 'Hide balances'}>
                <Text style={{ color: c.faint, fontSize: 13 }}>Total portfolio value  <Text style={{ color: c.amethystBright, fontWeight: '700' }}>{hide ? 'Show' : 'Hide'}</Text></Text>
              </Pressable>
            </View>
            <Text style={[{ color: c.ink, fontSize: 34, fontWeight: '800', letterSpacing: -0.8 }, num]}>{hide ? '₹ ••••••' : inr(t.current + cash)}</Text>
            {!hide && inv.length ? (
              <View style={{ gap: 2 }}>
                <Text style={{ color: change >= 0 ? c.gain : c.loss, fontSize: 13 }}>{change >= 0 ? '↗ +' : '↘ −'}{inr(Math.abs(change))} ({changePct}%) over {range}</Text>
                <Text style={{ color: t.up ? c.gain : c.loss, fontSize: 13 }}>{t.up ? '↗ +' : '↘ −'}{inr(Math.abs(t.gain))} ({t.pct}%) all time</Text>
              </View>
            ) : null}
            <View style={{ flexDirection: 'row', gap: 4, alignSelf: 'flex-end' }}>
              {(Object.keys(RANGES) as (keyof typeof RANGES)[]).map((k) => (
                <Pressable key={k} onPress={() => setRange(k)} accessibilityRole="button" accessibilityState={{ selected: range === k }}
                  style={{ borderRadius: r.xs + 1, paddingHorizontal: 10, paddingVertical: 5, backgroundColor: range === k ? c.active : 'transparent' }}>
                  <Text style={{ color: range === k ? c.ink : c.faint, fontWeight: '700', fontSize: 12 }}>{k}</Text>
                </Pressable>
              ))}
            </View>
            {hide ? null : <LineChart points={ranged} height={210} />}
          </Card>

          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: sp.md }}>
            <StatTile label="Available balance" value={m(cash)} sub="Demo wallet" onPress={() => pick('wallet')} />
            <StatTile label="Total investments" value={m(t.current)} sub={`${inv.length} holding${inv.length === 1 ? '' : 's'}`} onPress={() => pick('investments')} />
            <StatTile label="Profit and loss" value={hide ? '••••' : `${t.up ? '+' : '−'}${inrShort(Math.abs(t.gain))}`} sub={`${t.pct}% all time`} tone={t.up ? 'gain' : 'loss'} />
            <StatTile label="This month" value={hide || !monthly.length ? '—' : `${monthly[monthly.length - 1].pl >= 0 ? '+' : '−'}${inrShort(Math.abs(monthly[monthly.length - 1].pl))}`} sub="Change in value" tone={monthly.length && monthly[monthly.length - 1].pl < 0 ? 'loss' : 'gain'} />
          </View>

          <Card>
            <SectionHeader title="Asset allocation" caption={`${allocation.length} asset class${allocation.length === 1 ? '' : 'es'}`} action="Analyse" onAction={() => router.push('/analytics')} />
            {allocation.length === 0 ? <Text style={{ color: c.muted }}>Nothing yet. Record an investment or open your wallet.</Text>
              : allocation.map((a) => <Progress key={a.name} label={a.name} right={`${hide ? '••••' : inrShort(a.value)}   ${((a.value / allocTotal) * 100).toFixed(1)}%`} value={a.value / allocTotal} />)}
          </Card>

          {monthly.length ? (
            <Card>
              <SectionHeader title="Monthly profit and loss" caption="Change in recorded value" />
              <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: 8, height: 110 }}>
                {monthly.map((x) => {
                  const max = Math.max(...monthly.map((y) => Math.abs(y.pl)), 1);
                  return (
                    <View key={x.month} style={{ flex: 1, alignItems: 'center', gap: 4 }}>
                      <View style={{ width: '70%', height: Math.max(3, (Math.abs(x.pl) / max) * 80), borderRadius: 3, backgroundColor: x.pl >= 0 ? c.gain : c.loss, opacity: 0.85 }} />
                      <Text style={{ color: c.faint, fontSize: 10 }}>{x.month.slice(5)}</Text>
                    </View>
                  );
                })}
              </View>
            </Card>
          ) : null}

          <Card style={{ gap: 0 }}>
            <SectionHeader title="Top holdings" action="All" onAction={() => pick('investments')} />
            <View style={{ height: sp.sm }} />
            {top.length === 0 ? <Text style={{ color: c.faint }}>No holdings yet.</Text> : top.map((x, i) => {
              const tt = totals([x]);
              return <ListRow key={x.id} first={i === 0} lead={x.name} title={x.name} subtitle={`${x.category}${x.stage ? ' · ' + x.stage : ''}`} value={hide ? '••••' : inrShort(tt.current)} onPress={() => router.push(`/investment/${x.id}`)} />;
            })}
          </Card>

          <Card style={{ gap: sp.md }}>
            <SectionHeader title="Goals" action="All goals" onAction={() => router.push('/goals')} />
            {data.data.goals.length === 0 ? <Text style={{ color: c.faint }}>No goals yet. Set one in Goals.</Text> : data.data.goals.map((g) => (
              <Progress key={g.id} label={g.title} right={`${Math.round((Number(g.saved) / Number(g.target)) * 100)}%`} value={Number(g.saved) / Number(g.target)} tone="gain" />
            ))}
          </Card>
          <Notice text="Balances, prices and returns come from your own records and the demo wallet. Nothing here is investment advice." />
        </>
      )) : null}

      {view === 'investments' ? (
        <>
          <Button title="New investment" onPress={() => setForm(true)} />
          {inv.length === 0 ? <Empty title="No investments yet" body="Record money you invested directly with a company, or in funds and shares, to track it here." /> : (
            <>
              <Card style={{ gap: 0 }}>
                <SectionHeader title="Positions" caption={`${inv.length} recorded`} />
                <View style={{ height: sp.sm }} />
                {inv.map((x, i) => {
                  const tt = totals([x]);
                  return (
                    <ListRow key={x.id} first={i === 0} lead={x.name} title={x.name} subtitle={`${x.category}${x.sector ? ' · ' + x.sector : ''} · ${tt.up ? '+' : '−'}${inrShort(Math.abs(tt.gain))} (${tt.pct}%)`}
                      onPress={() => router.push(`/investment/${x.id}`)} right={<View style={{ alignItems: 'flex-end', gap: 4 }}><Text style={[{ color: c.ink, fontWeight: '700' }, num]}>{inrShort(tt.current)}</Text><Badge label={`${x.risk} risk`} tone={x.risk === 'high' ? 'loss' : x.risk === 'low' ? 'gain' : 'caution'} /></View>} />
                  );
                })}
              </Card>
              {(['stage', 'sector'] as const).map((k) => (
                <Card key={k} style={{ gap: sp.md }}>
                  <SectionHeader title={k === 'stage' ? 'By stage' : 'By sector'} />
                  {split(inv, k).map((s) => <Progress key={s.name} label={s.name} right={`${s.pct}%`} value={s.pct / 100} />)}
                </Card>
              ))}
            </>
          )}
        </>
      ) : null}
      <InvestmentForm open={form} onClose={() => setForm(false)} onSaved={data.reload} />
    </Screen>
  );
}
