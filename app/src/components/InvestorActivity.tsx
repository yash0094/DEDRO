import { useAuth } from '../lib/auth';
import { csv } from '../lib/calc';
import { stageLabel } from '../lib/dealstages';
import { download } from '../lib/download';
import { FLOW_LABEL, type FlowKind } from '../lib/invest';
import { supabase } from '../lib/supabase';
import { useLoad } from '../lib/useLoad';
import { c } from '../theme';
import { View, Text } from 'react-native';
import { dayTime } from './kit';
import { Button, ListRow, Panel, Shimmer } from './ui';

type Line = { key: string; at: string; title: string };
/** The investor's own recent activity: deals added and moved, investments recorded, money in or out. */
export function InvestorActivity() {
  const { uid } = useAuth();
  const d = useLoad(async () => {
    const [ev, dl, inv, fl] = await Promise.all([
      supabase.from('deal_events').select('id,deal_id,kind,from_stage,to_stage,created_at').eq('user_id', uid).order('created_at', { ascending: false }).limit(100),
      supabase.from('deals').select('id,name').eq('user_id', uid).limit(300),
      supabase.from('investments').select('id,name,created_at').eq('user_id', uid).order('created_at', { ascending: false }).limit(100),
      supabase.from('investment_flows').select('id,investment_id,kind,created_at').eq('user_id', uid).order('created_at', { ascending: false }).limit(100),
    ]);
    const deal = new Map((dl.data ?? []).map((x) => [x.id as string, x.name as string]));
    const holding = new Map((inv.data ?? []).map((x) => [x.id as string, x.name as string]));
    const lines: Line[] = [
      ...(ev.data ?? []).map((e) => ({ key: `e${e.id}`, at: e.created_at as string, title: e.kind === 'created' ? `Added ${deal.get(e.deal_id) ?? 'a deal'} to the pipeline` : `${deal.get(e.deal_id) ?? 'A deal'} moved to ${stageLabel(e.to_stage ?? '')}` })),
      ...(inv.data ?? []).map((x) => ({ key: `i${x.id}`, at: x.created_at as string, title: `Recorded an investment in ${x.name}` })),
      ...(fl.data ?? []).map((x) => ({ key: `f${x.id}`, at: x.created_at as string, title: `${FLOW_LABEL[x.kind as FlowKind] ?? 'Money'} recorded for ${holding.get(x.investment_id) ?? 'a holding'}` })),
    ];
    return lines.sort((a, b) => b.at.localeCompare(a.at));
  }, [uid]);
  return (
    <Panel id="credo-investing" title="Investment activity" caption="Only you can see this" startFolded>
      {!d.data ? <Shimmer width="100%" height={60} radius={12} /> : d.data.length === 0 ? <Text style={{ color: c.muted }}>No investment activity yet.</Text> : (
        <View style={{ gap: 8 }}>
          <View>{d.data.slice(0, 10).map((x, i) => <ListRow key={x.key} first={i === 0} title={x.title} subtitle={dayTime(x.at)} />)}</View>
          <Button title="Download activity" size="sm" kind="secondary" onPress={() => download('investment-activity.csv', csv([['When', 'What'], ...d.data!.map((x) => [x.at, x.title])]), 'text/csv')} />
        </View>)}
    </Panel>
  );
}
