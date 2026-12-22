import AsyncStorage from '@react-native-async-storage/async-storage';
import { useEffect, useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { Header } from '../src/components/Header';
import { Card, Field, Notice, PageTitle, Screen, Segmented } from '../src/components/ui';
import { inrShort } from '../src/lib/format';
import { FORMATION, revenueRange, runwayMonths, startupNeed } from '../src/lib/launch';
import { c, r, sp } from '../src/theme';
import { onAccent } from '../src/lib/modeColours';

const KEY = 'dedro.formation';
const n = (s: string) => { const x = Number(s.replace(/[,\s₹]/g, '')); return Number.isFinite(x) && x >= 0 ? x : 0; };
/** Launch tools. Everything is worked out on your device; nothing is saved to DEDRO except the checklist ticks on this device. */
export default function Launch() {
  const [tab, setTab] = useState<'cost' | 'value' | 'steps'>('cost');
  const [v, setV] = useState({ oneTime: '', monthly: '', buffer: '6', cash: '', revenue: '', yearly: '' });
  const [done, setDone] = useState<string[]>([]);
  useEffect(() => { AsyncStorage.getItem(KEY).then((s) => { if (s) try { setDone(JSON.parse(s)); } catch { /* ignore */ } }).catch(() => {}); }, []);
  const tick = (k: string) => setDone((d) => { const nx = d.includes(k) ? d.filter((x) => x !== k) : [...d, k]; AsyncStorage.setItem(KEY, JSON.stringify(nx)).catch(() => {}); return nx; });
  const run = runwayMonths(n(v.cash), n(v.monthly), n(v.revenue));
  const [lo, hi] = revenueRange(n(v.yearly));
  const set = (k: keyof typeof v) => (x: string) => setV({ ...v, [k]: x });
  return (
    <Screen header={<Header variant="inner" />} withNav={false}>
      <PageTitle title="Launch tools" subtitle="Plan before you spend" />
      <Segmented value={tab} onChange={setTab} options={[['cost', 'Cost and runway'], ['value', 'Value estimate'], ['steps', 'Formation steps']]} />
      {tab === 'cost' ? (
        <Card style={{ gap: sp.md }}>
          <Field label="One-time costs (₹)" hint="Registration, equipment, first stock" value={v.oneTime} onChangeText={set('oneTime')} keyboardType="decimal-pad" />
          <Field label="Monthly running costs (₹)" value={v.monthly} onChangeText={set('monthly')} keyboardType="decimal-pad" />
          <Field label="Months of buffer" value={v.buffer} onChangeText={set('buffer')} keyboardType="number-pad" />
          <Text style={{ color: c.ink, fontWeight: '800', fontSize: 16 }}>You need about {inrShort(startupNeed(n(v.oneTime), n(v.monthly), n(v.buffer)))} before launch</Text>
          <Field label="Cash you have (₹)" value={v.cash} onChangeText={set('cash')} keyboardType="decimal-pad" />
          <Field label="Monthly income (₹)" value={v.revenue} onChangeText={set('revenue')} keyboardType="decimal-pad" />
          <Text style={{ color: c.muted }}>{n(v.monthly) === 0 && n(v.cash) === 0 ? 'Fill the boxes to see your runway.' : run === null ? 'Income covers your costs, so there is no monthly burn.' : `Runway: about ${run} months of cash.`}</Text>
        </Card>) : null}
      {tab === 'value' ? (
        <Card style={{ gap: sp.md }}>
          <Field label="Yearly revenue (₹)" value={v.yearly} onChangeText={set('yearly')} keyboardType="decimal-pad" />
          <Text style={{ color: c.ink, fontWeight: '800', fontSize: 16 }}>{n(v.yearly) ? `Roughly ${inrShort(lo)} to ${inrShort(hi)}` : 'Enter your yearly revenue'}</Text>
          <Notice tone="caution" text="This multiplies revenue by 2 and by 6, a very rough range used only to start a conversation. Real valuations depend on growth, margins, market and the deal. It is not advice." />
        </Card>) : null}
      {tab === 'steps' ? (
        <Card style={{ gap: 4 }}>
          <Text style={{ color: c.muted, fontSize: 13, marginBottom: 6 }}>{done.length} of {FORMATION.length} done. A general checklist to discuss with a professional; rules vary by business.</Text>
          {FORMATION.map(([k, l]) => (
            <Pressable key={k} onPress={() => tick(k)} accessibilityRole="checkbox" aria-checked={done.includes(k)}
              style={{ flexDirection: 'row', gap: sp.md, alignItems: 'center', minHeight: 48, paddingVertical: 6 }}>
              <View style={{ width: 22, height: 22, borderRadius: r.sm, borderWidth: 0, borderColor: done.includes(k) ? c.amethyst : c.line, backgroundColor: done.includes(k) ? c.amethyst : 'transparent', alignItems: 'center', justifyContent: 'center' }}>
                {done.includes(k) ? <Text style={{ color: onAccent, fontWeight: '900' }}>✓</Text> : null}</View>
              <Text style={{ color: done.includes(k) ? c.faint : c.ink, flex: 1, lineHeight: 20 }}>{l}</Text>
            </Pressable>))}
        </Card>) : null}
    </Screen>
  );
}
