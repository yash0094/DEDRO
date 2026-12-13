import { useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { Text } from 'react-native';
import { Header } from '../src/components/Header';
import { Button, Card, Empty, ErrorText, Loading, Screen } from '../src/components/ui';
import { useUserId } from '../src/lib/auth';
import { moneyMessage } from '../src/lib/money';
import { errorText, supabase } from '../src/lib/supabase';
import { c, t } from '../src/theme';

type App = { id: string; status: string; job: { title: string; company: { name: string } | null } | null };
type Pay = { rupees?: number; state?: 'held' | 'released' | 'refunded'; since?: string };

/** Your applications, and the payment set aside for you when you are hired. */
export default function MyWork() {
  const uid = useUserId();
  const [apps, setApps] = useState<App[] | null>(null);
  const [pay, setPay] = useState<Record<string, Pay>>({});
  const [busy, setBusy] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [ok, setOk] = useState<string | null>(null);

  const load = useCallback(async () => {
    const { data, error } = await supabase.from('job_applications').select('id,status,job:jobs(title,company:companies(name))').eq('applicant_id', uid).order('created_at', { ascending: false }).limit(50);
    if (error) setErr(errorText(error));
    const rows = (data ?? []) as unknown as App[];
    setApps(rows);
    const entries = await Promise.all(rows.filter((r) => r.status === 'hired').map(async (r) => [r.id, ((await supabase.rpc('work_payment_status', { p_application: r.id })).data ?? {}) as Pay] as const));
    setPay(Object.fromEntries(entries));
  }, [uid]);
  useFocusEffect(useCallback(() => { load(); }, [load]));

  async function money(id: string, fn: string, done: string) {
    setBusy(id); setErr(null); setOk(null);
    const { data, error } = await supabase.rpc(fn, { p_application: id });
    setBusy(null);
    if (error) return setErr(errorText(error));
    if (data !== 'ok') return setErr(moneyMessage(String(data)));
    setOk(done); load();
  }

  return (
    <Screen header={<Header variant="inner" title="My applications" />} withNav={false}>
      <ErrorText text={err} />
      {ok ? <Text style={{ color: c.gain, fontWeight: '600' }}>{ok}</Text> : null}
      {apps === null ? <Loading /> : apps.length === 0 ? <Empty title="No applications yet" body="Apply to an opening in Work & Earn." /> : apps.map((a) => {
        const p = pay[a.id] ?? {};
        const days = p.since ? Math.floor((Date.now() - new Date(p.since).getTime()) / 86400000) : 0;
        return (
          <Card key={a.id}>
            <Text style={{ ...t.headline, color: c.ink }}>{a.job?.title}</Text>
            <Text style={{ ...t.footnote, color: c.muted }}>{a.job?.company?.name}</Text>
            <Text style={{ ...t.subhead, color: a.status === 'hired' ? c.gain : c.amethystBright, fontWeight: '600' }}>Status: {a.status}</Text>
            {p.state === 'held' ? (
              <>
                <Text style={{ ...t.subhead, color: c.ink }}>₹{p.rupees} is held safely for you. The company releases it when the work is done.</Text>
                {days >= 14 ? <Button title="Claim my money" busy={busy === a.id} onPress={() => money(a.id, 'work_release', 'Money added to your wallet.')} /> : <Text style={{ ...t.caption1, color: c.muted }}>If it is not released, you can claim it after 14 days (day {days}).</Text>}
                <Button title="Return the money" kind="ghost" busy={busy === a.id} onPress={() => money(a.id, 'work_return', 'Money returned to the company.')} />
              </>
            ) : p.state ? <Text style={{ ...t.subhead, color: c.muted }}>Payment {p.state === 'released' ? 'received' : 'returned'}: ₹{p.rupees}.</Text> : null}
          </Card>
        );
      })}
    </Screen>
  );
}
