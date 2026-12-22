import { router, type Href } from 'expo-router';
import { Text, View } from 'react-native';
import { inrShort } from '../lib/format';
import { useUpdate19 } from '../lib/ready';
import { supabase } from '../lib/supabase';
import { useLoad } from '../lib/useLoad';
import { c } from '../theme';
import { ListRow, Panel, Shimmer } from './ui';

type Sum = Record<string, number | string | null> & { company_id: string };

/** What is waiting in the open company. The database leaves out anything your role may not see. */
export function OpsAttention({ companyId }: { companyId: string }) {
  const ready = useUpdate19();
  const d = useLoad(async () => {
    if (!ready) return null;
    const { data, error } = await supabase.rpc('ops_summary');
    if (error) throw error;
    return (data ?? []) as Sum[];
  }, [ready, companyId]);
  if (!ready) return null;
  const s = d.data?.find((x) => x.company_id === companyId);
  const items: [number, string, Href][] = [];
  const add = (key: string, one: string, many: string, href: Href) => { const k = Number(s?.[key] ?? 0); if (k > 0) items.push([k, `${k} ${k === 1 ? one : many}`, href]); };
  add('approvals_pending', 'request waiting for approval', 'requests waiting for approval', '/ws/approvals');
  add('leave_pending', 'leave request to decide', 'leave requests to decide', '/ws/leave');
  add('bills_overdue', 'bill past its date', 'bills past their date', '/ws/bills');
  add('compliance_due', 'compliance date within 30 days', 'compliance dates within 30 days', '/ws/compliance');
  add('contracts_renewing', 'contract renewing within 30 days', 'contracts renewing within 30 days', '/legal');
  add('cases_open', 'customer case open', 'customer cases open', '/ws/support');
  add('low_stock', 'item low in stock', 'items low in stock', '/ws/inventory');
  add('objectives_off_track', 'objective at risk', 'objectives at risk', '/ws/objectives');
  add('meetings_upcoming', 'meeting this week', 'meetings this week', '/ws/meetings');
  return (
    <Panel id="pulse-ops" title="Waiting in this company">
      {d.err ? <Text style={{ color: c.muted }}>{d.err}</Text> : !d.data ? <Shimmer width="100%" height={60} radius={12} /> : (
        <View style={{ gap: 4 }}>
          {items.length === 0 ? <Text style={{ color: c.muted }}>Nothing is waiting.</Text> : items.map(([, label, href], i) => <ListRow key={label} first={i === 0} title={label} onPress={() => router.push(href)} />)}
          {s && s.payables != null && Number(s.payables) > 0 ? <Text style={{ color: c.faint, fontSize: 12 }}>Unpaid bills on record: {inrShort(Number(s.payables))}</Text> : null}
        </View>
      )}
    </Panel>
  );
}
