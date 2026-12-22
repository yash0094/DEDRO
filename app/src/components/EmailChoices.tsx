import { useState } from 'react';
import { Text, View } from 'react-native';
import { errorText, supabase } from '../lib/supabase';
import { useLoad } from '../lib/useLoad';
import { c, sp } from '../theme';
import { Pills } from './kit';
import { Card, ErrorText } from './ui';

const KINDS: [k: 'applications' | 'membership' | 'messages' | 'events', label: string][] = [['applications', 'Decisions on applications, companies and rounds'], ['membership', 'Your membership (start, end, renewal)'], ['messages', 'New messages (at most one a day per person)'], ['events', 'Tickets and event changes']];
type E = Record<(typeof KINDS)[number][0], boolean>;
/** Which e-mails you get (update 0016). Security e-mails and answers to your complaints always come. */
export function EmailChoices({ uid }: { uid: string }) {
  const [err, setErr] = useState<string | null>(null);
  const d = useLoad(async () => { const r = await supabase.from('email_settings').select('applications,membership,messages,events').eq('user_id', uid).maybeSingle(); if (r.error) return null; return (r.data ?? { applications: true, membership: true, messages: true, events: true }) as E; }, [uid]);
  if (!d.data) return null;
  const set = async (k: keyof E, v: boolean) => {
    const next = { ...d.data!, [k]: v }; d.setData(next);
    const { error } = await supabase.from('email_settings').upsert({ applications: next.applications, membership: next.membership, messages: next.messages, events: next.events }, { onConflict: 'user_id' });   // your own row: the database fills in who you are
    setErr(error ? errorText(error) : null); if (error) d.reload();
  };
  return (
    <Card style={{ gap: sp.sm }}>
      <Text style={{ color: c.ink, fontWeight: '800', fontSize: 16 }}>E-mails</Text>
      <Text style={{ color: c.faint, fontSize: 12.5 }}>Security e-mails and answers to your complaints always come.</Text>
      {KINDS.map(([k, label]) => (
        <View key={k} style={{ gap: 6 }}>
          <Text style={{ color: c.muted }}>{label}</Text>
          <Pills options={[[1, 'E-mail me'], [0, 'In the app only']]} value={d.data![k] ? 1 : 0} onChange={(v) => set(k, v === 1)} />
        </View>
      ))}
      <ErrorText text={err} />
    </Card>
  );
}
