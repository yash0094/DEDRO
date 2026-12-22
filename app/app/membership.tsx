import { useState } from 'react';
import { Text, View } from 'react-native';
import { Header } from '../src/components/Header';
import { ReceiptButton } from '../src/components/kit';
import { TextAction } from '../src/components/TextAction';
import { Badge, Button, Card, Chip, ErrorText, ListRow, Notice, PageTitle, Screen, SectionHeader, Segmented } from '../src/components/ui';
import { useAuth } from '../src/lib/auth';
import { rpcOk, supabase } from '../src/lib/supabase';
import { rows, useLoad } from '../src/lib/useLoad';
import { c, sp } from '../src/theme';

const PLANS = [
  { id: 'free', name: 'Member', price: '₹0', perks: ['Feed, companies, careers', 'Demo wallet and portfolio', '20 AI questions a day'] },
  { id: 'pro', name: 'Pro', price: '₹499', perks: ['Everything in Member', 'Pro badge on your profile', 'Higher limits (see the table)'] },
  { id: 'business', name: 'Business', price: '₹1,999', perks: ['Everything in Pro', 'Business badge', 'Highest limits (see the table)'] },
] as const;
type Kind = 'user' | 'investor' | 'founder';
const KINDS: Record<Kind, string> = { user: 'Member', investor: 'Investor', founder: 'Founder' };
type Mine = { plan: string; expires_at: string | null; source: string; status?: string; audience?: Kind; cycle?: 'month' | 'year'; auto_renew?: boolean; next_plan?: string | null; grace_until?: string | null };
type Limit = { key: string; audience: string; label: string; my_limit: number | null; used: number; free_limit: number | null; pro_limit: number | null; business_limit: number | null };
type Paper = { id: number; number: string; audience: Kind; plan: string; cycle: string; amount_rupees: number; status: 'demo' | 'gift' | 'failed'; period_from: string; period_to: string | null; created_at: string };
const day = (s: string) => new Date(s).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
const nameOf = (p?: string | null) => PLANS.find((x) => x.id === p)?.name ?? 'Member';

/** Plans for the three kinds of member. Prices, limits and dates all come from the database, which also enforces them. Nothing is ever charged in the demo. */
export default function Membership() {
  const { uid, profile, refreshProfile } = useAuth();
  const [kind, setKind] = useState<Kind | null>(null);
  const [cycle, setCycle] = useState<'month' | 'year'>('month');
  const [err, setErr] = useState<string | null>(null);
  const [say, setSay] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  // Dates come with database update 0011; prices, limits and papers with 0015. Before those the answers are errors and the page shows what it can.
  const d = useLoad(async () => {
    const mem = await supabase.rpc('my_membership');          // first: it ends or renews a plan whose time is up, and the rest shows the result
    const [hist, price, lim, inv] = await Promise.all([
      supabase.from('membership_history').select('*').eq('user_id', uid).order('created_at', { ascending: false }).limit(50),
      supabase.from('membership_prices').select('audience,plan,month_rupees,year_rupees'), supabase.rpc('my_entitlements'),
      supabase.from('membership_invoices').select('*').eq('user_id', uid).order('id', { ascending: false }).limit(50)]);
    if (mem.data?.source === 'ended') refreshProfile();
    return { hist: rows(hist) as { id: number; plan: string; created_at: string; expires_at?: string | null; source?: string; note?: string }[], m: (mem.error ? null : mem.data) as Mine | null,
      prices: price.error ? null : (price.data as { audience: Kind; plan: string; month_rupees: number; year_rupees: number | null }[]), limits: lim.error ? null : (lim.data as Limit[]), papers: inv.error ? null : (inv.data as Paper[]) };
  }, [uid]);
  const m = d.data?.m ?? null, prices = d.data?.prices ?? null, now = prices !== null, plan = m?.plan ?? profile?.plan ?? 'free';
  const mine = [...new Set<Kind>(['user', ...((profile?.modes ?? []) as string[]).filter((x): x is Kind => x === 'investor' || x === 'founder'), ...(profile?.account_type && profile.account_type !== 'user' ? [profile.account_type] : [])])];
  const k: Kind = kind ?? (m?.audience && plan !== 'free' ? m.audience : mine.includes((profile?.account_type ?? 'user') as Kind) ? ((profile?.account_type ?? 'user') as Kind) : 'user');
  const priceOf = (p: string) => prices?.find((x) => x.audience === k && x.plan === p), hasYear = !!prices?.some((x) => x.audience === k && x.year_rupees != null), cyc = hasYear ? cycle : 'month';
  const ends = m?.expires_at ? new Date(m.expires_at) : null, soon = !!ends && ends.getTime() - Date.now() < 7 * 86400000;
  const rank = (p: string) => PLANS.findIndex((x) => x.id === p);
  async function act(fn: string, args: Record<string, unknown>, ok: string) { setBusy(true); const e = await rpcOk(fn, args); setBusy(false); if (e) { setErr(e); setSay(null); } else { setErr(null); setSay(ok); await refreshProfile(); d.reload(); } }
  const same = !now || plan === 'free' || m?.audience === k;      // looking at the kind of membership you have
  const pick = (p: string) => act('set_plan', now ? { p_plan: p, p_cycle: cyc, p_audience: k } : { p_plan: p }, !now || !same || rank(p) > rank(plan) ? `You are on ${nameOf(p)} now.` : `${nameOf(p)} starts when the time you have now ends.`);
  const keep = () => act('set_plan', now ? { p_plan: plan, p_cycle: m?.cycle ?? 'month', p_audience: m?.audience ?? 'user' } : { p_plan: plan }, m?.next_plan ? 'Your plan stays.' : 'Renewed.');
  const show = (n: number | null) => (n === null ? 'No limit' : n.toLocaleString('en-IN'));
  const limits = (d.data?.limits ?? []).filter((x) => x.audience === 'all' || x.audience === k);
  return (
    <Screen header={<Header variant="inner" />} withNav={false}>
      <PageTitle title="Membership" subtitle={`Current plan: ${nameOf(plan)}${plan !== 'free' && m?.audience ? ` for ${KINDS[m.audience]}s` : ''}`} />
      <Notice tone="caution" text="Practice plans. Switching is free and nothing is ever charged. Prices show what a plan could cost later." />
      <ErrorText text={err || d.err} />{say ? <Text style={{ color: c.gain, fontWeight: '700' }}>{say}</Text> : null}

      {plan !== 'free' && m ? (
        <Card style={{ gap: sp.sm }}>
          <SectionHeader title={`Your ${nameOf(plan)} plan`} caption={m.source === 'admin' ? 'Given by DEDRO' : m.cycle === 'year' ? 'Paid by the year (₹0 demo)' : 'Paid by the month (₹0 demo)'} />
          {m.status === 'past_due' ? <Notice tone="caution" text={`The last renewal did not work. Your plan keeps working${m.grace_until ? ` until ${day(m.grace_until)}` : ' for a few days'}, then it goes back to Member.`} /> : null}
          {ends ? <Text style={{ color: c.muted }}>{m.status === 'past_due' ? 'Ran out on' : m.next_plan === 'free' ? 'Ends on' : m.next_plan ? `Changes to ${nameOf(m.next_plan)} on` : m.auto_renew ? 'Renews by itself on' : 'Active until'} {day(m.expires_at!)}{!m.next_plan && !m.auto_renew && m.status !== 'past_due' ? '. It does not renew by itself.' : '.'}</Text> : <Text style={{ color: c.muted }}>No end date.</Text>}
          <View style={{ flexDirection: 'row', gap: sp.sm, flexWrap: 'wrap', alignItems: 'center' }}>
            {m.status === 'past_due' ? <Button title="Try again (₹0 demo)" size="sm" busy={busy} onPress={() => act('retry_membership', {}, 'It worked. Your plan is active again.')} /> : null}
            {m.next_plan ? <Button title={`Keep ${nameOf(plan)}`} size="sm" busy={busy} onPress={keep} /> : soon && m.status !== 'past_due' ? <Button title={m.cycle === 'year' ? 'Renew for a year (₹0 demo)' : 'Renew for 30 days (₹0 demo)'} size="sm" busy={busy} onPress={keep} /> : null}
            {now && ends && !m.next_plan ? <Button title={m.auto_renew ? 'Stop renewing by itself' : 'Renew by itself'} size="sm" kind="secondary" busy={busy} onPress={() => act('set_auto_renew', { p_on: !m.auto_renew }, m.auto_renew ? 'It will not renew by itself.' : 'It will renew by itself (₹0 demo).')} /> : null}
            {m.next_plan === 'free' ? null : <TextAction label="Cancel plan" again="Tap again to cancel the plan" style={{ color: c.loss, fontWeight: '600', paddingVertical: 8 }} onPress={() => act('set_plan', { p_plan: 'free' }, now && ends ? 'Cancelled. You keep the plan until its last day.' : 'You are on Member now.')} />}
          </View>
        </Card>
      ) : null}

      {now && mine.length > 1 ? <Segmented value={k} onChange={setKind} options={mine.map((x) => [x, KINDS[x]] as [Kind, string])} /> : null}
      {same ? null : <Text style={{ color: c.caution, fontSize: 13 }}>You have {nameOf(plan)} for {KINDS[m!.audience!]}s. One membership at a time: switching here starts today and replaces it.</Text>}
      {hasYear ? <View style={{ flexDirection: 'row', gap: sp.sm }}><Chip label="By the month" active={cyc === 'month'} onPress={() => setCycle('month')} /><Chip label="By the year" active={cyc === 'year'} onPress={() => setCycle('year')} /></View> : null}
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: sp.md }}>
        {PLANS.map((p) => {
          const on = plan === p.id && same, pr = priceOf(p.id), rs = p.id === 'free' ? p.price : pr ? `₹${Number(cyc === 'year' ? pr.year_rupees ?? pr.month_rupees : pr.month_rupees).toLocaleString('en-IN')}` : p.price;
          return (
            <Card key={p.id} style={{ flexBasis: 240, flexGrow: 1, gap: sp.sm, borderColor: on ? c.amethyst : c.lineSubtle }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}><Text style={{ color: c.ink, fontWeight: '800', fontSize: 18, flex: 1 }}>{p.name}</Text>{on ? <Badge label="Current" tone="gain" /> : null}</View>
              <Text style={{ color: c.muted }}>{rs}{p.id === 'free' ? '' : ` / ${cyc} (demo)`}</Text>
              {p.perks.map((x) => <Text key={x} style={{ color: c.faint }}>✓  {x}</Text>)}
              {p.id === 'free' ? (on ? <Button title="Your plan" size="sm" kind="secondary" disabled onPress={() => {}} /> : null)
                : <Button title={on ? 'Your plan' : m?.next_plan === p.id && same ? `Starts ${ends ? day(m!.expires_at!) : 'soon'}` : `Switch to ${p.name}`} size="sm" kind={on ? 'secondary' : 'primary'} busy={busy && !on} disabled={on || (m?.next_plan === p.id && same)} onPress={() => pick(p.id)} />}
            </Card>
          );
        })}
      </View>

      {limits.length ? (
        <Card style={{ gap: 0 }}>
          <SectionHeader title={`Limits for ${KINDS[k]}s`} caption="What you use now, and what each plan allows. DEDRO checks these on its server." />
          <View style={{ height: sp.sm }} />
          {limits.map((x, i) => <ListRow key={x.key} first={i === 0} title={x.label} subtitle={`Member ${show(x.free_limit)} · Pro ${show(x.pro_limit)} · Business ${show(x.business_limit)}`} value={x.my_limit === null ? String(x.used) : `${Number(x.used).toLocaleString('en-IN')} of ${show(x.my_limit)}`} />)}
        </Card>
      ) : null}

      {d.data?.papers?.length ? (
        <Card style={{ gap: 0 }}>
          <SectionHeader title="Receipts" caption="Practice papers, not tax invoices. Every amount is ₹0." />
          <View style={{ height: sp.sm }} />
          {d.data.papers.map((x, i) => <ListRow key={x.id} first={i === 0} title={`${nameOf(x.plan)} for ${KINDS[x.audience]}s${x.status === 'failed' ? ' · did not work' : x.status === 'gift' ? ' · gift' : ''}`} subtitle={`${x.number} · ${day(x.period_from)}${x.period_to ? ` to ${day(x.period_to)}` : ''}`} value={`₹${Number(x.amount_rupees)}`}
            right={x.status === 'failed' ? undefined : <ReceiptButton title="Membership" lines={[['Number', x.number], ['Plan', `${nameOf(x.plan)} (${KINDS[x.audience]}, by the ${x.cycle})`], ['From', day(x.period_from)], ['Until', x.period_to ? day(x.period_to) : 'no end date'], ['Amount', `₹${Number(x.amount_rupees)}`]]} />} />)}
        </Card>
      ) : null}
      <Card style={{ gap: 0 }}>
        <SectionHeader title="History" caption="Every change to your plan" />
        <View style={{ height: sp.sm }} />
        {(d.data?.hist ?? []).length === 0 ? <Text style={{ color: c.faint }}>No changes yet.</Text> : d.data!.hist.map((x, i) => <ListRow key={x.id} first={i === 0} title={`${x.source === 'ended' ? 'Plan ended, back to' : x.source === 'admin' ? 'Given by DEDRO:' : x.note === 'Renewed' ? 'Renewed' : 'Switched to'} ${nameOf(x.plan)}`} subtitle={`${new Date(x.created_at).toLocaleString('en-IN')}${x.expires_at ? ` · until ${new Date(x.expires_at).toLocaleDateString('en-IN')}` : ''}`} value="₹0" />)}
      </Card>
    </Screen>
  );
}
