import { useEffect, useState } from 'react';
import { Text, View } from 'react-native';
import { router } from 'expo-router';
import { Header } from '../src/components/Header';
import { Pills, Sheet } from '../src/components/kit';
import { Badge, Button, Card, Chip, Empty, ErrorText, Field, ListRow, Notice, PageTitle, Screen, Shimmer } from '../src/components/ui';
import { useAuth } from '../src/lib/auth';
import { ASSETS, quote } from '../src/lib/market';
import { errorText, supabase } from '../src/lib/supabase';
import { rows, useLoad } from '../src/lib/useLoad';
import { c, sp } from '../src/theme';

type W = { id: string; list_name: string; symbol: string; alert_above: number | null; alert_below: number | null };
/** Several watchlists, add or remove assets, price alerts above or below a level (checked against simulated prices). */
export default function Watchlist() {
  const { uid } = useAuth();
  const [list, setList] = useState('My list');
  const [add, setAdd] = useState(false);
  const [newList, setNewList] = useState('');
  const [alert, setAlert] = useState<W | null>(null);
  const [above, setAbove] = useState('');
  const [below, setBelow] = useState('');
  const [err, setErr] = useState<string | null>(null);
  const [now, setNow] = useState(Date.now());
  useEffect(() => { const t = setInterval(() => setNow(Date.now()), 3000); return () => clearInterval(t); }, []);
  const d = useLoad(async () => rows(await supabase.from('watchlist').select('*').eq('user_id', uid).order('created_at')) as W[], [uid]);
  const lists = [...new Set(['My list', ...(d.data ?? []).map((x) => x.list_name)])];
  const items = (d.data ?? []).filter((x) => x.list_name === list);
  const act = async (p: PromiseLike<{ error: unknown }>) => { const { error } = await p; if (error) setErr(errorText(error)); else { setErr(null); d.reload(); } };
  return (
    <Screen header={<Header variant="inner" />} withNav={false}>
      <PageTitle title="Watchlist" badge="Simulated prices"><Button title="Add asset" size="sm" onPress={() => setAdd(true)} /></PageTitle>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: sp.sm, alignItems: 'center' }}>
        {lists.map((l) => <Chip key={l} label={l} active={list === l} onPress={() => setList(l)} />)}
      </View>
      <View style={{ flexDirection: 'row', gap: sp.sm, alignItems: 'flex-end' }}>
        <View style={{ flex: 1 }}><Field label="New list" value={newList} onChangeText={setNewList} maxLength={30} placeholder="e.g. Climate" /></View>
        <Button title="Create" size="sm" kind="secondary" disabled={!newList.trim()} onPress={() => { setList(newList.trim()); setNewList(''); setAdd(true); }} />
      </View>
      <ErrorText text={err || d.err} />
      {!d.data ? <Shimmer width="100%" height={160} radius={12} /> : items.length === 0 ? <Empty title="Nothing in this list" body="Add assets to follow their simulated prices and set alerts." /> : (
        <Card style={{ gap: 0, paddingVertical: sp.sm }}>
          {items.map((x, i) => {
            const q = quote(x.symbol, now);
            const hit = (x.alert_above && q.price >= x.alert_above) || (x.alert_below && q.price <= x.alert_below);
            return <ListRow key={x.id} first={i === 0} title={`${x.symbol} · ${ASSETS.find((a) => a.symbol === x.symbol)?.name ?? ''}`} onPress={() => router.push(`/markets?s=${x.symbol}`)}
              subtitle={`${q.price.toLocaleString('en-IN')} · ${q.pct >= 0 ? '+' : ''}${q.pct.toFixed(2)}%${x.alert_above ? ` · alert above ${x.alert_above}` : ''}${x.alert_below ? ` · alert below ${x.alert_below}` : ''}`}
              right={<View style={{ flexDirection: 'row', gap: 6, alignItems: 'center' }}>{hit ? <Badge label="Alert hit" tone="caution" /> : null}<Button title="Alert" size="sm" kind="secondary" onPress={() => { setAlert(x); setAbove(x.alert_above ? String(x.alert_above) : ''); setBelow(x.alert_below ? String(x.alert_below) : ''); }} /><Text onPress={() => act(supabase.from('watchlist').delete().eq('id', x.id))} style={{ color: c.faint, paddingLeft: 6 }} accessibilityLabel={`Remove ${x.symbol}`}>✕</Text></View>} />;
          })}
        </Card>
      )}
      <Notice text="Prices are simulated. Alerts show here when a simulated price crosses your level." />
      <Sheet open={add} onClose={() => setAdd(false)} title={`Add to ${list}`}>
        <Pills value={null} onChange={(s: string) => act(supabase.from('watchlist').insert({ symbol: s, list_name: list }))} options={ASSETS.filter((a) => !items.some((x) => x.symbol === a.symbol)).map((a) => [a.symbol, `${a.symbol} · ${a.name}`])} />
        <ErrorText text={err} />
        <Button title="Done" onPress={() => setAdd(false)} />
      </Sheet>
      <Sheet open={!!alert} onClose={() => setAlert(null)} title={`Price alert · ${alert?.symbol}`} subtitle={alert ? `Now ${quote(alert.symbol, now).price.toLocaleString('en-IN')}` : ''}>
        <Field label="Alert when above" value={above} onChangeText={setAbove} keyboardType="decimal-pad" />
        <Field label="Alert when below" value={below} onChangeText={setBelow} keyboardType="decimal-pad" />
        <Button title="Save alert" onPress={async () => { await act(supabase.from('watchlist').update({ alert_above: above ? Number(above) : null, alert_below: below ? Number(below) : null }).eq('id', alert!.id)); setAlert(null); }} />
      </Sheet>
    </Screen>
  );
}
