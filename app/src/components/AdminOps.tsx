import { useState } from 'react';
import { Text, View } from 'react-native';
import { rpcOk, supabase } from '../lib/supabase';
import { rows, useLoad } from '../lib/useLoad';
import { c, sp } from '../theme';
import { Sheet } from './kit';
import { Badge, Button, Card, Chip, ErrorText, Field, ListRow, Notice, SectionHeader, Shimmer, StatTile } from './ui';

// Admin tabs added with database update 0015: numbers, membership plans and the maintenance switch. The database checks every action again.
const NEEDS = 'This needs database update 0015. Until it is run, nothing here can change.';
const gone = (m: string) => /schema cache|does not exist|PGRST20[25]/i.test(m);
type A = { people: number; active_1: number; active_7: number; active_30: number; modes: Record<string, number>; plans: Record<string, number>; renewals: Record<string, number>; steps: Record<string, number>; weeks: { week: string; joined: number; posts: number }[]; waiting: Record<string, number>; health: { errors_24h: number; db_bytes: number; connections: number; max_connections: number; environment: string; version: string } };
const nf = (n: number) => Number(n ?? 0).toLocaleString('en-IN');

function Bars({ title, list }: { title: string; list: { week: string; n: number }[] }) {
  const max = Math.max(1, ...list.map((x) => x.n));
  return (
    <View style={{ gap: 6 }}>
      <Text style={{ color: c.muted, fontWeight: '600' }}>{title}</Text>
      <View accessible accessibilityLabel={`${title}: ${list.map((x) => x.n).join(', ')}`} style={{ flexDirection: 'row', alignItems: 'flex-end', gap: 4, height: 92 }}>
        {list.map((x) => <View key={x.week} style={{ flex: 1, alignItems: 'center', justifyContent: 'flex-end', gap: 3 }}><Text style={{ color: c.faint, fontSize: 10 }}>{x.n || ''}</Text><View style={{ width: '100%', maxWidth: 34, height: Math.max(2, (x.n / max) * 64), borderRadius: 4, backgroundColor: x.n ? c.amethyst : c.active }} /></View>)}
      </View>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}><Text style={{ color: c.faint, fontSize: 11 }}>{new Date(list[0]?.week).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })}</Text><Text style={{ color: c.faint, fontSize: 11 }}>this week</Text></View>
    </View>
  );
}

/** Admin > Numbers: who is here, what they do, what waits, is the site healthy. Counted live from the database; totals only, no names. */
export function AdminNumbers() {
  const [test, setTest] = useState(false);
  const d = useLoad(async () => { const res = await supabase.rpc('admin_analytics', { p_with_test: test }); if (res.error) { if (gone(res.error.message)) return 'later' as const; throw res.error; } return res.data as A; }, [test]);
  if (d.data === 'later') return <Notice text={NEEDS} />;
  if (!d.data) return <><ErrorText text={d.err} /><Shimmer width="100%" height={200} radius={12} /></>;
  const a = d.data, s = a.steps, pct = (n: number) => (s.registered ? `${Math.round((n / s.registered) * 100)}%` : '0%');
  return (
    <>
      <View style={{ flexDirection: 'row', gap: sp.sm }}><Chip label="Real people" active={!test} onPress={() => setTest(false)} /><Chip label="With test data" active={test} onPress={() => setTest(true)} /></View>
      <ErrorText text={d.err} />
      <View style={{ flexDirection: 'row', gap: sp.md, flexWrap: 'wrap' }}><StatTile label="People" value={nf(a.people)} /><StatTile label="Active today" value={nf(a.active_1)} /><StatTile label="Active in 7 days" value={nf(a.active_7)} /><StatTile label="Active in 30 days" value={nf(a.active_30)} /></View>
      <Card style={{ gap: sp.md }}><SectionHeader title="Last 12 weeks" caption="Active means posting, liking, writing, booking, applying, paying or reading posts." /><Bars title="New people" list={a.weeks.map((x) => ({ week: x.week, n: x.joined }))} /><Bars title="New posts" list={a.weeks.map((x) => ({ week: x.week, n: x.posts }))} /></Card>
      <Card style={{ gap: 0 }}><SectionHeader title="How far people get" />
        {([['Made an account', s.registered], ['Chose a username', s.username], ['Filled in a profile and photo', s.profile_filled], ['Did something in 30 days', s.did_something], ['Identity checked', s.identity_checked]] as const).map(([l, n], i) => <ListRow key={l} first={i === 0} title={l} subtitle={pct(n)} value={nf(n)} />)}</Card>
      <Card style={{ gap: 0 }}><SectionHeader title="Modes and plans" />
        {([['Investor mode on', a.modes.investor], ['Founder mode on', a.modes.founder], ['On Pro', a.plans.pro], ['On Business', a.plans.business], ['Plans ending within 7 days', a.renewals.ending_7], ['Renew by themselves', a.renewals.renew_themselves], ['Renewal did not work', a.renewals.past_due]] as const).map(([l, n], i) => <ListRow key={l} first={i === 0} title={l} value={nf(n)} />)}</Card>
      <Card style={{ gap: 0 }}><SectionHeader title="Waiting for you" caption={a.waiting.oldest_days ? `The oldest has waited ${a.waiting.oldest_days} ${Number(a.waiting.oldest_days) === 1 ? 'day' : 'days'}.` : 'Nothing is older than a day.'} />
        {([['Companies', a.waiting.companies], ['Identity checks', a.waiting.identity], ['Funding rounds', a.waiting.rounds], ['Reports', a.waiting.reports], ['Support tickets', a.waiting.tickets]] as const).map(([l, n], i) => <ListRow key={l} first={i === 0} title={l} value={nf(n)} />)}</Card>
      <Card style={{ gap: 0 }}><SectionHeader title="Health" />
        <ListRow first title="App errors in 24 hours" value={nf(a.health.errors_24h)} /><ListRow title="Database size" value={`${(a.health.db_bytes / 1048576).toFixed(0)} MB`} /><ListRow title="Database connections" value={`${a.health.connections} of ${a.health.max_connections}`} /><ListRow title="Database version" value={a.health.version} /><ListRow title="Setting" value={a.health.environment} /></Card>
      <MaintenanceSwitch />
    </>
  );
}

/** Stops everybody except admins from saving anything, while they can still look around. Use it before a database update. */
function MaintenanceSwitch() {
  const [ask, setAsk] = useState(false); const [note, setNote] = useState(''); const [err, setErr] = useState<string | null>(null);
  const d = useLoad(async () => { const res = await supabase.rpc('site_status'); return res.error ? null : (res.data as { maintenance: boolean; note: string }); }, []);
  if (!d.data) return null;
  const on = d.data.maintenance;
  return (
    <Card style={{ gap: sp.sm }}>
      <SectionHeader title="Maintenance" caption={on ? 'ON: only admins can save anything' : 'Off: everything works'} />
      <Text style={{ color: c.faint, fontSize: 12.5 }}>{on ? `People see: ${d.data.note || 'DEDRO is being worked on.'}` : 'Switch it on before a database update. People can look around, but nobody except admins can save, post or pay. They see your note within 5 minutes.'}</Text>
      <Button title={on ? 'Switch maintenance off' : 'Switch maintenance on'} size="sm" kind={on ? 'primary' : 'danger'} onPress={() => { setErr(null); setNote(''); setAsk(true); }} />
      <Sheet open={ask} onClose={() => setAsk(false)} title={on ? 'Switch maintenance off?' : 'Switch maintenance on?'} subtitle="This is for everybody. It is written in the activity log.">
        {on ? null : <Field label="Note people see" value={note} onChangeText={setNote} maxLength={200} placeholder="Back at 10 pm" />}
        <ErrorText text={err} />
        <Button title="Confirm" kind={on ? 'primary' : 'danger'} onPress={async () => { const e = await rpcOk('admin_set_maintenance', { p_on: !on, p_note: note.trim() }); if (e) return setErr(e); setAsk(false); d.reload(); }} />
      </Sheet>
    </Card>
  );
}

type Price = { audience: string; plan: string; month_rupees: number; year_rupees: number | null };
type Limit = { key: string; audience: string; label: string; free_limit: number | null; pro_limit: number | null; business_limit: number | null };
const WHO: Record<string, string> = { user: 'Member', investor: 'Investor', founder: 'Founder', all: 'Everyone' };
const num = (s: string) => (s.trim() === '' ? null : Number(s.replace(/[^0-9]/g, '')));
/** Admin > Plans: prices and limits of the memberships. The app and the database both read them from here. */
export function AdminPlans() {
  const [pr, setPr] = useState<Price | null>(null); const [li, setLi] = useState<Limit | null>(null);
  const [v, setV] = useState({ a: '', b: '', c: '', why: '' }); const [err, setErr] = useState<string | null>(null); const [say, setSay] = useState<string | null>(null);
  const [who, setWho] = useState(''); const [found, setFound] = useState<{ user_id: string; full_name: string; username: string | null; plan: string }[] | null>(null);
  const d = useLoad(async () => {
    const [p, l] = await Promise.all([supabase.from('membership_prices').select('*').order('audience').order('month_rupees'), supabase.from('entitlements').select('*').order('sort')]);
    if (p.error) { if (gone(p.error.message)) return 'later' as const; throw p.error; }
    return { p: rows(p) as Price[], l: rows(l) as Limit[] };
  }, []);
  if (d.data === 'later') return <Notice text={NEEDS} />;
  if (!d.data) return <><ErrorText text={d.err} /><Shimmer width="100%" height={200} radius={12} /></>;
  const show = (n: number | null) => (n === null ? 'no limit' : nf(n)), done = (t: string) => { setErr(null); setSay(t); setPr(null); setLi(null); d.reload(); };
  return (
    <>
      <Notice text="These are practice prices: nobody is charged. When you change a limit, it works for everybody at once. Nothing people already have is removed." />
      {say ? <Text style={{ color: c.gain, fontWeight: '700' }}>{say}</Text> : null}{!pr && !li ? <ErrorText text={err} /> : null}
      <Card style={{ gap: 0 }}><SectionHeader title="Prices" caption="Tap one to change it. No yearly price = no yearly plan." />
        {d.data.p.map((x, i) => <ListRow key={x.audience + x.plan} first={i === 0} title={`${WHO[x.audience]} · ${x.plan === 'pro' ? 'Pro' : 'Business'}`} subtitle={x.year_rupees === null ? 'No yearly plan' : `₹${nf(x.year_rupees)} a year`} value={`₹${nf(x.month_rupees)} a month`} onPress={() => { setErr(null); setSay(null); setPr(x); setV({ a: String(x.month_rupees), b: x.year_rupees === null ? '' : String(x.year_rupees), c: '', why: '' }); }} />)}</Card>
      <Card style={{ gap: 0 }}><SectionHeader title="Limits" caption="What each plan allows. Tap one to change it." />
        {d.data.l.map((x, i) => <ListRow key={x.key} first={i === 0} title={x.label} subtitle={`${WHO[x.audience]} · Member ${show(x.free_limit)} · Pro ${show(x.pro_limit)} · Business ${show(x.business_limit)}`} onPress={() => { setErr(null); setSay(null); setLi(x); setV({ a: x.free_limit === null ? '' : String(x.free_limit), b: x.pro_limit === null ? '' : String(x.pro_limit), c: x.business_limit === null ? '' : String(x.business_limit), why: '' }); }} />)}</Card>
      <Card style={{ gap: sp.sm }}><SectionHeader title="Practise a failed renewal" caption="Makes the next renewal of one person fail once, so you can see the 7 extra days and the try-again button. Not possible on the real site." />
        <Field label="Username or name" value={who} onChangeText={setWho} maxLength={60} />
        <Button title="Find" size="sm" kind="secondary" disabled={who.trim().length < 2} onPress={async () => { const res = await supabase.rpc('admin_people', { p_search: who.trim(), p_filter: 'all' }); setErr(res.error ? res.error.message : null); setFound(((res.data ?? []) as { user_id: string; full_name: string; username: string | null; plan: string }[]).filter((x) => x.plan !== 'free').slice(0, 5)); }} />
        {found?.length === 0 ? <Text style={{ color: c.faint }}>Nobody with a paid plan by that name.</Text> : null}
        {(found ?? []).map((x) => <View key={x.user_id} style={{ flexDirection: 'row', alignItems: 'center', gap: sp.sm }}><Text style={{ color: c.ink, flex: 1 }}>{x.full_name}{x.username ? ` · @${x.username}` : ''}</Text><Badge label={x.plan} /><Button title="Make it fail" size="sm" kind="secondary" onPress={async () => { const e = await rpcOk('admin_test_failed_renewal', { p_user: x.user_id }); if (e) { setSay(null); setErr(e === 'That is already the case.' ? 'This plan does not renew by itself, so there is nothing to fail.' : e); } else { setErr(null); setSay('The next renewal will fail once.'); } }} /></View>)}
      </Card>
      <Sheet open={!!pr} onClose={() => setPr(null)} title={pr ? `${WHO[pr.audience]} · ${pr.plan === 'pro' ? 'Pro' : 'Business'}` : ''} subtitle="New prices count for new periods only.">
        <Field label="A month (₹)" value={v.a} onChangeText={(t) => setV({ ...v, a: t })} keyboardType="number-pad" /><Field label="A year (₹, empty = not offered)" value={v.b} onChangeText={(t) => setV({ ...v, b: t })} keyboardType="number-pad" />
        <Field label="Reason (for the log)" value={v.why} onChangeText={(t) => setV({ ...v, why: t })} maxLength={200} /><ErrorText text={err} />
        <Button title="Save price" disabled={v.why.trim().length < 3 || v.a.trim() === ''} onPress={async () => { const e = await rpcOk('admin_set_price', { p_audience: pr!.audience, p_plan: pr!.plan, p_month: num(v.a), p_year: num(v.b), p_reason: v.why.trim() }); if (e) setErr(e); else done('Price saved.'); }} />
      </Sheet>
      <Sheet open={!!li} onClose={() => setLi(null)} title={li?.label ?? ''} subtitle="Empty = no limit.">
        <Field label="Member" value={v.a} onChangeText={(t) => setV({ ...v, a: t })} keyboardType="number-pad" /><Field label="Pro" value={v.b} onChangeText={(t) => setV({ ...v, b: t })} keyboardType="number-pad" /><Field label="Business" value={v.c} onChangeText={(t) => setV({ ...v, c: t })} keyboardType="number-pad" />
        <Field label="Reason (for the log)" value={v.why} onChangeText={(t) => setV({ ...v, why: t })} maxLength={200} /><ErrorText text={err} />
        <Button title="Save limit" disabled={v.why.trim().length < 3} onPress={async () => { const e = await rpcOk('admin_set_limit', { p_key: li!.key, p_free: num(v.a), p_pro: num(v.b), p_business: num(v.c), p_reason: v.why.trim() }); if (e) setErr(e); else done('Limit saved.'); }} />
      </Sheet>
    </>
  );
}
