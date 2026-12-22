import { useState } from 'react';
import { Text, View } from 'react-native';
import { errorText, supabase } from '../lib/supabase';
import { useLoad } from '../lib/useLoad';
import { c, sp } from '../theme';
import { Pills } from './kit';
import { Card, ErrorText } from './ui';

const KINDS: [k: 'network' | 'careers' | 'business' | 'finance' | 'community', label: string][] = [['network', 'Network: connections, messages, follows'], ['careers', 'Careers: jobs and applications'],
  ['business', 'Business: your company, rounds, listings'], ['finance', 'Finance: wallet and money (simulated)'], ['community', 'Community: communities and events']];
type E = Record<(typeof KINDS)[number][0], boolean>;
const ALL: E = { network: true, careers: true, business: true, finance: true, community: true };

/** Which notifications you get inside DEDRO (update 0018). Nothing shows until the database has it. */
export function NotificationChoices({ uid }: { uid: string }) {
  const [err, setErr] = useState<string | null>(null);
  const d = useLoad(async () => { const r = await supabase.from('notification_settings').select('network,careers,business,finance,community').eq('user_id', uid).maybeSingle(); return r.error ? null : ((r.data ?? ALL) as E); }, [uid]);
  if (!d.data) return null;
  const set = async (k: keyof E, v: boolean) => {
    const next = { ...d.data!, [k]: v }; d.setData(next);
    const { error } = await supabase.from('notification_settings').upsert({ ...next, updated_at: new Date().toISOString() }, { onConflict: 'user_id' });   // your own row
    setErr(error ? errorText(error) : null); if (error) d.reload();
  };
  return (
    <Card style={{ gap: sp.sm }}>
      <Text style={{ color: c.ink, fontWeight: '800', fontSize: 16 }}>Notifications</Text>
      <Text style={{ color: c.faint, fontSize: 12.5 }}>Notices about your account and safety always arrive. E-mails are chosen separately.</Text>
      {KINDS.map(([k, label]) => (
        <View key={k} style={{ gap: 6 }}>
          <Text style={{ color: c.muted }}>{label}</Text>
          <Pills options={[[1, 'On'], [0, 'Off']]} value={d.data![k] ? 1 : 0} onChange={(v) => set(k, v === 1)} />
        </View>
      ))}
      <ErrorText text={err} />
    </Card>
  );
}
