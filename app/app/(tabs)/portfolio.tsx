import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { Header } from '../../src/components/Header';
import { InvestorCapital } from '../../src/components/InvestorCapital';
import { Wallet } from '../../src/components/Wallet';
import { InvestmentForm } from '../../src/components/InvestmentForm';
import { Progress } from '../../src/components/kit';
import { LineChart } from '../../src/components/LineChart';
import { Badge, Button, Card, Empty, ErrorText, ListRow, Notice, PageTitle, Screen, SectionHeader, Shimmer, StatTile, Segmented } from '../../src/components/ui';
import { useAuth } from '../../src/lib/auth';
import { useMode } from '../../src/lib/mode';
import { currentValue, inr, series, split, totals, type Investment } from '../../src/lib/calc';
import { inrShort } from '../../src/lib/format';
import { loadEntries } from '../../src/lib/finance';
import { KIND_LABEL } from '../../src/lib/walletKinds';
import { contributors, daysOf, performance, PERIODS, type Period } from '../../src/lib/vault';
import { Donut } from '../../src/components/Donut';
import { SipCard } from '../../src/components/SipCard';
import { Glyph } from '../../src/components/icons';
import { supabase } from '../../src/lib/supabase';
import { rows, useLoad } from '../../src/lib/useLoad';
import { c, num, r, sp } from '../../src/theme';

type View_ = 'overview' | 'wallet' | 'investments';

/** Investors get CAPITAL (portfolios, returns, risk, income, reports). Members get the simple WALLET. */
export default function Portfolio() {
  const mode = useMode();
  return mode === 'investor' ? <Screen header={<Header />}><InvestorCapital /></Screen> : <MemberWallet />;
}

function MemberWallet() {
  const { uid } = useAuth();
  const params = useLocalSearchParams<{ view?: string; do?: string }>();
  const pv = (params.view === 'wallet' || params.view === 'investments' ? params.view : 'overview') as View_;
  const [view, setView] = useState<View_>(pv);
  useEffect(() => setView(pv), [pv]);
  const pick = (v: View_) => { setView(v); router.setParams({ view: v === 'overview' ? '' : v }); };
  const [hide, setHide] = useState(false);
  const [form, setForm] = useState(false);

  const data = useLoad(async () => {
    const [inv, w, goals, ent] = await Promise.all([
      supabase.from('investments').select('*, valuations(valued_on,value)').eq('user_id', uid).order('invested_on', { ascending: false }),
      supabase.rpc('wallet_status'),
      supabase.from('goals').select('*').eq('user_id', uid).order('created_at').limit(3),
      loadEntries(uid, 5),
    ]);
    const wal = w.data as { open?: boolean; balance?: number } | null;
    return {
      inv: rows(inv).map((x) => ({ ...x, amount: Number(x.amount), valuations: (x.valuations ?? []).map((v: { valued_on: string; value: number }) => ({ ...v, value: Number(v.value) })) })) as Investment[],
      cash: wal?.open ? (wal.balance ?? 0) / 100 : 0, walletOpen: !!wal?.open, entries: ent,
      goals: rows(goals) as { id: string; title: string; target: number; saved: number; due_on: string | null }[],
    };
  }, [uid]);

  const inv = data.data?.inv ?? [];
  const t = totals(inv);
  const cash = data.data?.cash ?? 0;
  const [period, setPeriod] = useState<Period>('30D');
  const perf = useMemo(() => performance(inv, daysOf(period)), [inv, period]);
  const earners = useMemo(() => contributors(inv, daysOf(period)).filter((x) => x.gain > 0), [inv, period]);
  const recent = (data.data?.entries ?? []).slice(0, 5);
  const byCat = split(inv, 'category');
  const m = (n: number) => (hide ? '₹ ••••' : inrShort(n));

  return (
    <Screen header={<Header />}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: sp.md }}>
        <Text accessibilityRole="header" style={{ color: c.ink, fontSize: 26, lineHeight: 32, fontWeight: '700', letterSpacing: -0.35, flex: 1 }}>WALLET</Text>
        <Badge label="Simulated" tone="caution" />
      </View>
      <Segmented value={view} onChange={pick} options={[['overview', 'Overview'], ['wallet', 'Wallet'], ['investments', 'Investments']]} />
      <ErrorText text={data.err} />

      {view === 'wallet' ? <Wallet /> : null}

      {view === 'overview' ? (!data.data ? <Shimmer width="100%" height={260} radius={12} /> : (
        <>
          {/* Wallet: cash only. Investments are counted separately below. */}
          <Card style={{ gap: sp.lg, padding: sp.xl }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
              <Text style={{ color: c.faint, fontSize: 12, fontWeight: '800', letterSpacing: 1.6 }}>WALLET · CASH</Text>
              <Pressable onPress={() => setHide((h) => !h)} hitSlop={10} accessibilityRole="button" accessibilityLabel={hide ? 'Show balances' : 'Hide balances'}
                style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                <Glyph name="eye" size={20} color={hide ? c.faint : c.amethystBright} />
                <Text style={{ color: c.muted, fontSize: 12.5 }}>{hide ? 'Show' : 'Hide'}</Text>
              </Pressable>
            </View>
            <Text style={[{ color: c.ink, fontSize: 38, lineHeight: 46, fontWeight: '700', letterSpacing: -0.8 }, num]}>{data.data.walletOpen ? (hide ? '₹ ••••••' : inr(cash)) : 'Not opened'}</Text>
            <Text style={{ color: c.faint, fontSize: 13.5, lineHeight: 20 }}>Cash in your demo wallet. Your investments are counted separately below.</Text>
            <View style={{ flexDirection: 'row', gap: sp.sm }}>
              <Button title="Add funds" onPress={() => router.push('/portfolio?view=wallet&do=add')} style={{ flex: 1 }} />
              <Button title="Transfer to Bank" kind="secondary" onPress={() => router.push('/portfolio?view=wallet&do=withdraw')} style={{ flex: 1 }} />
            </View>
          </Card>

          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: sp.md }}>
            <StatTile label="TOTAL INVESTMENTS" value={m(t.current)} sub={`${inv.length} holding${inv.length === 1 ? '' : 's'} · ${hide ? '••••' : inrShort(t.invested)} put in`} onPress={() => pick('investments')} />
            <StatTile label="OVERALL P&L" value={hide ? '••••' : inv.length ? `${t.up ? '+' : '−'}${inrShort(Math.abs(t.gain))}` : '—'} sub={inv.length ? `${t.pct}% · ${t.gain === 0 ? 'no change' : t.up ? 'profit' : 'loss'} · unrealised` : 'No investments yet'} tone={inv.length && t.gain !== 0 ? (t.up ? 'gain' : 'loss') : undefined} />
          </View>
          {inv.length ? <Text style={{ color: c.faint, fontSize: 11.5, marginTop: -sp.sm }}>P&L is unrealised: it compares what you put in with the latest value you recorded. Sales are not tracked separately.</Text> : null}

          <Card style={{ gap: sp.md }}>
            <SectionHeader title="Asset allocation" caption="Share of your investments by type" action="Analyse" onAction={() => router.push('/analytics')} />
            {inv.length === 0 ? <Text style={{ color: c.muted }}>Nothing yet. Record an investment to see how it is spread.</Text> : <Donut items={byCat} hide={hide} fmt={inrShort} />}
          </Card>

          <SipCard hide={hide} onChanged={data.reload} />

          <Card style={{ gap: sp.md }}>
            <SectionHeader title="Performance" caption="Change in the value of your investments" />
            <Segmented value={period} onChange={setPeriod} options={PERIODS.map((x) => [x[0], x[0]] as [Period, string])} />
            {inv.length === 0 ? <Text style={{ color: c.faint }}>No investments yet, so nothing to chart.</Text> : (<>
              <Text style={[{ color: perf.gain === 0 ? c.muted : perf.gain > 0 ? c.gain : c.loss, fontSize: 20, fontWeight: '800' }, num]}>{hide ? '••••' : `${perf.gain >= 0 ? '+' : '−'}${inr(Math.abs(perf.gain))} (${perf.pct}%)`}</Text>
              {hide ? null : <LineChart points={perf.points} height={190} />}
              <Text style={{ color: c.faint, fontSize: 12, fontWeight: '800', letterSpacing: 1 }}>EARNING IN THIS PERIOD</Text>
              {earners.length === 0 ? <Text style={{ color: c.faint }}>No investment grew in this period.</Text> : earners.slice(0, 5).map((x, i) => (
                <ListRow key={x.id} first={i === 0} lead={x.name} title={x.name} subtitle={x.category} value={hide ? '••••' : `+${inrShort(x.gain)} (${x.pct}%)`} tone="gain" onPress={() => router.push(`/investment/${x.id}`)} />
              ))}
            </>)}
          </Card>

          <Card style={{ gap: sp.sm }}>
            <SectionHeader title="Recent activity" caption="Latest wallet movements" action="Complete history" onAction={() => router.push('/transactions')} />
            {recent.length === 0 ? <Text style={{ color: c.faint, paddingVertical: sp.sm }}>No activity yet. Add funds to start.</Text> : recent.map((x, i) => (
              <ListRow key={x.id} first={i === 0} lead={x.amount_paise > 0 ? '↓' : '↑'} title={`${KIND_LABEL[x.kind]}${x.counterparty ? ' · ' + x.counterparty : ''}`} subtitle={new Date(x.created_at).toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' })}
                value={hide ? '••••' : `${x.amount_paise > 0 ? '+' : '−'}${inr(Math.abs(x.amount_paise) / 100)}`} tone={x.amount_paise > 0 ? 'gain' : undefined} />
            ))}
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
