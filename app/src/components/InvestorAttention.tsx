import { router } from 'expo-router';
import { Text, View } from 'react-native';
import { useAuth } from '../lib/auth';
import { isLive } from '../lib/dealstages';
import { useUpdate20 } from '../lib/ready';
import { supabase } from '../lib/supabase';
import { useLoad } from '../lib/useLoad';
import { c } from '../theme';
import { day } from './kit';
import { ListRow, Panel, Shimmer } from './ui';

/** What on the investor's own deals is waiting for them. Built only from their own records. */
export function InvestorAttention() {
  const { uid } = useAuth();
  const ready = useUpdate20();
  const d = useLoad(async () => {
    const [dl, ck, rec] = await Promise.all([
      supabase.from('deals').select('id,name,stage').eq('user_id', uid).limit(200),
      supabase.from('deal_checks').select('deal_id,done').eq('user_id', uid).eq('done', false).limit(1500),
      ready ? supabase.from('deal_records').select('id,kind,title,on_date,status').eq('user_id', uid).eq('status', 'open').limit(200) : Promise.resolve({ data: [] }),
    ]);
    return { deals: (dl.data ?? []) as { id: string; name: string; stage: string }[], checks: (ck.data ?? []) as { deal_id: string }[], recs: (rec.data ?? []) as { id: string; kind: string; title: string; on_date: string | null }[] };
  }, [uid, ready]);
  const today = new Date().toISOString().slice(0, 10);
  const soon = new Date(Date.now() + 14 * 86400000).toISOString().slice(0, 10);
  const items: { key: string; title: string; sub: string }[] = [];
  if (d.data) {
    const live = new Set(d.data.deals.filter((x) => isLive(x.stage)).map((x) => x.id));
    for (const x of d.data.deals.filter((q) => q.stage === 'decision')) items.push({ key: x.id, title: `Decide on ${x.name}`, sub: 'Waiting at the decision stage' });
    for (const r of d.data.recs.filter((q) => q.kind === 'meeting' && q.on_date && q.on_date >= today && q.on_date <= soon).sort((a, b) => a.on_date!.localeCompare(b.on_date!))) items.push({ key: r.id, title: `Meeting: ${r.title}`, sub: day(r.on_date!) });
    const qs = d.data.recs.filter((q) => q.kind === 'question').length;
    if (qs) items.push({ key: 'q', title: `${qs} question${qs === 1 ? '' : 's'} without an answer`, sub: 'In your deal rooms' });
    const open = d.data.checks.filter((x) => live.has(x.deal_id)).length;
    if (open) items.push({ key: 'c', title: `${open} due diligence check${open === 1 ? '' : 's'} open`, sub: 'On deals still in progress' });
  }
  return (
    <Panel id="intel-attention" title="Needs your attention" action="Pipeline" onAction={() => router.push('/deals')}>
      {!d.data ? <Shimmer width="100%" height={60} radius={12} /> : items.length === 0 ? <Text style={{ color: c.muted }}>Nothing is waiting for you.</Text> : (
        <View>{items.slice(0, 6).map((x, i) => <ListRow key={x.key} first={i === 0} title={x.title} subtitle={x.sub} onPress={() => router.push('/deals')} />)}</View>)}
    </Panel>
  );
}
