import { Text, View } from 'react-native';
import { SUPPORT_EMAIL } from '../lib/legal';
import { supabase } from '../lib/supabase';
import { useLoad } from '../lib/useLoad';
import { c, sp } from '../theme';
import { Card } from './ui';

type G = { name: string; title: string; email: string; phone: string; address: string; ack_hours: number; resolve_days: number };
/** The grievance officer's published details (update 0016). Until an admin fills them in, it says so plainly: no invented names. */
export function GrievanceCard() {
  const d = useLoad(async () => { const { data, error } = await supabase.rpc('grievance_contact'); return error ? null : (data as G); }, []);
  if (d.data === undefined || d.data === null) return null;
  const g = d.data;
  return (
    <Card style={{ gap: sp.xs }}>
      <Text style={{ color: c.ink, fontWeight: '800', fontSize: 16 }}>Grievance officer</Text>
      {g.name ? (
        <View style={{ gap: 2 }}>
          <Text style={{ color: c.ink }}>{g.name}{g.title ? `, ${g.title}` : ''}</Text>
          {g.email ? <Text style={{ color: c.muted }} selectable>{g.email}</Text> : null}
          {g.phone ? <Text style={{ color: c.muted }} selectable>{g.phone}</Text> : null}
          {g.address ? <Text style={{ color: c.muted }} selectable>{g.address}</Text> : null}
        </View>
      ) : <Text style={{ color: c.muted, lineHeight: 20 }}>Being appointed. Until then, complaints go to DEDRO's team through the Complaints page, or by e-mail to {SUPPORT_EMAIL} with the word Complaint.</Text>}
      <Text style={{ color: c.faint, fontSize: 12.5 }}>We answer every complaint within {g.ack_hours} hours and aim to resolve it within {g.resolve_days} days.</Text>
    </Card>
  );
}

type PS = { incidents: { title: string; impact: string; status: string; body: string; started_at: string; resolved_at: string | null }[]; uptime: Record<string, { day: number | null; month: number | null }> };
/** Service status for everybody: incidents DEDRO published, and how often each part worked in the last 30 days (when there are checks). */
export function ServiceStatus() {
  const d = useLoad(async () => { const { data, error } = await supabase.rpc('public_status'); return error ? null : (data as PS); }, []);
  if (!d.data) return null;
  const open = d.data.incidents.filter((i) => !i.resolved_at), past = d.data.incidents.filter((i) => i.resolved_at);
  const up = Object.entries(d.data.uptime).filter(([k]) => k !== 'errors');
  return (
    <Card style={{ gap: sp.xs }}>
      <Text style={{ color: c.ink, fontWeight: '800', fontSize: 16 }}>Service status</Text>
      {open.length ? open.map((i) => <Text key={i.started_at} style={{ color: c.caution, lineHeight: 20 }}>{i.title} ({i.status}). {i.body}</Text>) : <Text style={{ color: c.muted }}>No problems reported.</Text>}
      {up.length ? <Text style={{ color: c.faint, fontSize: 12.5 }}>Working in the last 30 days: {up.map(([k, v]) => `${k === 'database' ? 'database' : k === 'storage' ? 'files' : k} ${v.month ?? '—'}%`).join(' · ')}</Text> : null}
      {past.length ? <Text style={{ color: c.faint, fontSize: 12.5 }}>Solved recently: {past.map((i) => i.title).join(' · ')}</Text> : null}
    </Card>
  );
}
