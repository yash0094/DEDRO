import { useState } from 'react';
import { Text, View } from 'react-native';
import { Header } from '../src/components/Header';
import { Badge, Button, Card, ErrorText, ListRow, Notice, PageTitle, Screen, SectionHeader } from '../src/components/ui';
import { useAuth } from '../src/lib/auth';
import { rpcOk, supabase } from '../src/lib/supabase';
import { rows, useLoad } from '../src/lib/useLoad';
import { c, sp } from '../src/theme';

const PLANS = [
  { id: 'free', name: 'Member', price: '₹0', perks: ['Feed, companies, careers', 'Demo wallet and portfolio', '20 AI questions a day'] },
  { id: 'pro', name: 'Pro', price: '₹499 / month (demo)', perks: ['Everything in Member', 'Pro badge on your profile', 'Priority in people suggestions (planned)'] },
  { id: 'business', name: 'Business', price: '₹1,999 / month (demo)', perks: ['Everything in Pro', 'Business badge', 'Company analytics (planned)'] },
] as const;

/** Three plans, switch any time, billing history. Nothing is ever charged in the demo. */
export default function Membership() {
  const { uid, profile, refreshProfile } = useAuth();
  const [err, setErr] = useState<string | null>(null);
  const h = useLoad(async () => rows(await supabase.from('membership_history').select('*').eq('user_id', uid).order('created_at', { ascending: false })) as { id: number; plan: string; created_at: string; expires_at?: string | null; source?: string }[], [uid]);
  // Dates come with database update 0011. Before that the answer is an error and the page looks as it did.
  const m = useLoad(async () => { const r = await supabase.rpc('my_membership'); if (r.data?.source === 'ended') refreshProfile(); return (r.error ? null : r.data) as { plan: string; expires_at: string | null; source: string } | null; }, [uid]);
  const ends = m.data?.expires_at ? new Date(m.data.expires_at) : null;
  const canRenew = !!ends && ends.getTime() - Date.now() < 7 * 86400000;
  async function pick(p: string) { const e = await rpcOk('set_plan', { p_plan: p }); if (e) setErr(e); else { setErr(null); refreshProfile(); h.reload(); m.reload(); } }
  return (
    <Screen header={<Header variant="inner" />} withNav={false}>
      <ErrorText text={h.err} />
      <PageTitle title="Membership" subtitle={`Current plan: ${PLANS.find((p) => p.id === profile?.plan)?.name ?? 'Member'}`} />
      <Notice tone="caution" text="Demo plans. Switching is free and nothing is ever charged." />
      <ErrorText text={err} />
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: sp.md }}>
        {PLANS.map((p) => {
          const on = profile?.plan === p.id;
          return (
            <Card key={p.id} style={{ flexBasis: 240, flexGrow: 1, gap: sp.sm, borderColor: on ? c.amethyst : c.lineSubtle }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}><Text style={{ color: c.ink, fontWeight: '800', fontSize: 18, flex: 1 }}>{p.name}</Text>{on ? <Badge label="Current" tone="gain" /> : null}</View>
              <Text style={{ color: c.muted }}>{p.price}</Text>
              {p.perks.map((x) => <Text key={x} style={{ color: c.faint }}>✓  {x}</Text>)}
              {on && ends ? <Text style={{ color: c.faint, fontSize: 12.5 }}>{m.data?.source === 'admin' ? 'Given by DEDRO. ' : ''}Active until {ends.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })}. It does not renew by itself.</Text> : null}
              <Button title={on ? (canRenew ? 'Renew for 30 days (₹0 demo)' : 'Your plan') : `Switch to ${p.name}`} size="sm" kind={on && !canRenew ? 'secondary' : 'primary'} disabled={on && !canRenew} onPress={() => pick(p.id)} />
            </Card>
          );
        })}
      </View>
      <Card style={{ gap: 0 }}>
        <SectionHeader title="Billing history" caption="Every line is ₹0 in the demo" />
        <View style={{ height: sp.sm }} />
        {(h.data ?? []).length === 0 ? <Text style={{ color: c.faint }}>No changes yet.</Text> : h.data!.map((x, i) => <ListRow key={x.id} first={i === 0} title={`${x.source === 'ended' ? 'Plan ended, back to' : x.source === 'admin' ? 'Given by DEDRO:' : 'Switched to'} ${PLANS.find((p) => p.id === x.plan)?.name}`} subtitle={`${new Date(x.created_at).toLocaleString('en-IN')}${x.expires_at ? ` · until ${new Date(x.expires_at).toLocaleDateString('en-IN')}` : ''}`} value="₹0" />)}
      </Card>
    </Screen>
  );
}
