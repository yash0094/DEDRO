import { useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { Text, View } from 'react-native';
import { Header } from '../src/components/Header';
import { Button, Card, Empty, ErrorText, Field, Loading, Screen } from '../src/components/ui';
import { useUserId } from '../src/lib/auth';
import { moneyMessage } from '../src/lib/money';
import { errorText, supabase } from '../src/lib/supabase';
import { c, t } from '../src/theme';

type App = { id: string; full_name: string; email: string; phone: string; cover_note: string; status: 'submitted' | 'shortlisted' | 'rejected' | 'hired'; job: { title: string } | null };
type Pay = { rupees?: number; state?: 'held' | 'released' | 'refunded' };

/** Company owners: see who applied to your openings, shortlist or hire, and pay hired people (demo money, held safely until you release it). */
export default function Applicants() {
  const uid = useUserId();
  const [apps, setApps] = useState<App[] | null>(null);
  const [pay, setPay] = useState<Record<string, Pay>>({});
  const [amt, setAmt] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [ok, setOk] = useState<string | null>(null);

  const load = useCallback(async () => {
    const { data: cos } = await supabase.from('companies').select('id').eq('owner_id', uid);
    const ids = (cos ?? []).map((x) => x.id);
    if (!ids.length) { setApps([]); return; }
    const { data: jobs } = await supabase.from('jobs').select('id').in('company_id', ids);
    const jids = (jobs ?? []).map((j) => j.id);
    if (!jids.length) { setApps([]); return; }
    const { data, error } = await supabase.from('job_applications').select('id,full_name,email,phone,cover_note,status,job:jobs(title)').in('job_id', jids).order('created_at', { ascending: false }).limit(50);
    if (error) setErr(errorText(error));
    const rows = (data ?? []) as unknown as App[];
    setApps(rows);
    const entries = await Promise.all(rows.filter((r) => r.status === 'hired').map(async (r) => [r.id, ((await supabase.rpc('work_payment_status', { p_application: r.id })).data ?? {}) as Pay] as const));
    setPay(Object.fromEntries(entries));
  }, [uid]);
  useFocusEffect(useCallback(() => { load(); }, [load]));

  async function setStatus(id: string, status: App['status']) {
    setBusy(id); setErr(null); setOk(null);
    const { error } = await supabase.from('job_applications').update({ status }).eq('id', id);
    setBusy(null);
    if (error) return setErr(errorText(error));
    load();
  }
  async function money(id: string, fn: string, args: Record<string, unknown>, done: string) {
    setBusy(id); setErr(null); setOk(null);
    const { data, error } = await supabase.rpc(fn, args);
    setBusy(null);
    if (error) return setErr(errorText(error));
    if (data !== 'ok') return setErr(moneyMessage(String(data)));
    setOk(done); load();
  }

  return (
    <Screen header={<Header variant="inner" title="Applicants" />} withNav={false}>
      <ErrorText text={err} />
      {ok ? <Text style={{ color: c.gain, fontWeight: '600' }}>{ok}</Text> : null}
      {apps === null ? <Loading /> : apps.length === 0 ? <Empty title="No applicants yet" body="People who apply to your openings will appear here." /> : apps.map((a) => {
        const p = pay[a.id] ?? {};
        return (
          <Card key={a.id}>
            <Text style={{ ...t.headline, color: c.ink }}>{a.full_name}</Text>
            <Text style={{ ...t.footnote, color: c.muted }}>{a.job?.title} · {a.email}{a.phone ? ` · ${a.phone}` : ''}</Text>
            {a.cover_note ? <Text style={{ ...t.subhead, color: c.ink }}>{a.cover_note}</Text> : null}
            <Text style={{ ...t.subhead, color: a.status === 'hired' ? c.gain : c.amethystBright, fontWeight: '600' }}>Status: {a.status}</Text>
            {a.status !== 'hired' ? (
              <View style={{ flexDirection: 'row', gap: 8 }}>
                <Button title="Shortlist" kind="ghost" style={{ flex: 1 }} busy={busy === a.id} onPress={() => setStatus(a.id, 'shortlisted')} />
                <Button title="Hire" style={{ flex: 1 }} busy={busy === a.id} onPress={() => setStatus(a.id, 'hired')} />
                {a.status !== 'rejected' ? <Button title="Reject" kind="danger" style={{ flex: 1 }} busy={busy === a.id} onPress={() => setStatus(a.id, 'rejected')} /> : null}
              </View>
            ) : p.state === 'held' ? (
              <>
                <Text style={{ ...t.subhead, color: c.muted }}>₹{p.rupees} is held safely. Release it when the work is done.</Text>
                <Button title="Release payment" busy={busy === a.id} onPress={() => money(a.id, 'work_release', { p_application: a.id }, 'Payment released.')} />
              </>
            ) : p.state ? (
              <Text style={{ ...t.subhead, color: c.muted }}>Payment {p.state === 'released' ? 'released' : 'returned'}: ₹{p.rupees}.</Text>
            ) : (
              <View style={{ flexDirection: 'row', gap: 8, alignItems: 'flex-end' }}>
                <View style={{ flex: 1 }}><Field label="Pay (₹100 to ₹10,000)" value={amt[a.id] ?? ''} onChangeText={(v) => setAmt({ ...amt, [a.id]: v.replace(/[^0-9]/g, '') })} keyboardType="number-pad" /></View>
                <Button title="Fund" busy={busy === a.id} onPress={() => money(a.id, 'work_fund', { p_application: a.id, p_rupees: Number(amt[a.id] ?? 0) }, 'Payment set aside safely.')} />
              </View>
            )}
          </Card>
        );
      })}
    </Screen>
  );
}
