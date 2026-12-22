import { router } from 'expo-router';
import { useState } from 'react';
import { Text, TextInput, View } from 'react-native';
import { purgeCleanup } from '../lib/cleanup';
import { rpcOk, errorText, supabase } from '../lib/supabase';
import { rows, useLoad } from '../lib/useLoad';
import { c, r, sp } from '../theme';
import { ago, Sheet } from './kit';
import { TextAction } from './TextAction';
import { Badge, Button, Card, Empty, ErrorText, Field, ListRow, Notice, SectionHeader, Segmented, Shimmer } from './ui';

// Admin tabs added with database update 0011. Every action here is checked again by the database: hiding a button is never the protection.
const NEEDS = 'This needs database update 0011 (step 11). Until it is run, nothing here can change.';
const missing = (e: unknown) => /PGRST20[25]|42P01|42883|schema cache/i.test(JSON.stringify(e ?? '')) || /schema cache|does not exist/i.test(String((e as { message?: string })?.message ?? ''));

type Person = { user_id: string; full_name: string; username: string | null; role: string; account_type: string | null; plan: string; kyc_verified: boolean; suspended_at: string | null; reason: string; created_at: string; is_demo: boolean; companies: number };
type Ask = { p: Person; what: 'admin' | 'pause' | 'plan' | 'helper' };

/** Find a person, make or remove an admin, pause or resume an account, give a complimentary plan. Each needs a reason and is logged. */
export function AdminPeople({ uid }: { uid: string }) {
  const [typed, setTyped] = useState('');
  const [q, setQ] = useState('');
  const [f, setF] = useState<'real' | 'admins' | 'paused' | 'all'>('real');
  const [ask, setAsk] = useState<Ask | null>(null);
  const [why, setWhy] = useState('');
  const [plan, setPlan] = useState<'pro' | 'business' | 'free'>('pro');
  const [err, setErr] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);
  const d = useLoad(async () => { const res = await supabase.rpc('admin_people', { p_search: q, p_filter: f }); if (res.error) { if (missing(res.error)) return null; throw res.error; } return (res.data ?? []) as Person[]; }, [q, f]);
  const [asked, setAsked] = useState(false);
  const open = (a: Ask) => { setAsk(a); setWhy(''); setErr(null); setDone(null); setAsked(false); };
  const title = !ask ? '' : ask.what === 'admin' ? (ask.p.role === 'admin' ? 'Remove as admin?' : 'Make an admin?') : ask.what === 'helper' ? (ask.p.role === 'moderator' ? 'Remove as moderator?' : 'Make a moderator?') : ask.what === 'pause' ? (ask.p.suspended_at ? 'Resume this account?' : 'Pause this account?') : 'Give a complimentary plan';
  const note = !ask ? '' : ask.what === 'admin' ? 'An admin can approve companies and KYC, remove posts, freeze wallets and make other admins. Give this only to someone you trust.'
    : ask.what === 'helper' ? 'A moderator can read reports about posts and comments and remove or release them. No people, no money, no approvals.' : ask.what === 'pause' ? 'A paused person can look around, download their data, write to Support and delete their account. They cannot post, message or use demo money.' : 'Free for 30 days. Nothing is charged. It ends by itself.';
  async function go() {
    if (!ask) return;
    if (ask.what === 'admin' && ask.p.role !== 'admin' && !asked) { setAsked(true); return; }
    const e = ask.what === 'admin' ? await rpcOk('admin_set_role', { p_user: ask.p.user_id, p_admin: ask.p.role !== 'admin', p_reason: why.trim() })
      : ask.what === 'helper' ? await rpcOk('admin_set_moderator', { p_user: ask.p.user_id, p_on: ask.p.role !== 'moderator', p_reason: why.trim() })
      : ask.what === 'pause' ? await rpcOk('admin_set_suspended', { p_user: ask.p.user_id, p_on: !ask.p.suspended_at, p_reason: why.trim() })
        : await rpcOk('admin_set_plan', { p_user: ask.p.user_id, p_plan: plan, p_days: 30, p_reason: why.trim() });
    if (e) return setErr(e);
    setDone(`Done: ${ask.p.full_name || 'this person'}. It is in the activity log and they were told.`); setAsk(null); d.reload();
  }
  return (
    <>
      <TextInput value={typed} onChangeText={setTyped} onSubmitEditing={() => setQ(typed.trim())} onBlur={() => setQ(typed.trim())} placeholder="Search by name or username" placeholderTextColor={c.faint} accessibilityLabel="Search people" returnKeyType="search"
        style={{ minHeight: 46, borderRadius: r.sm + 2, backgroundColor: c.input, color: c.ink, paddingHorizontal: 14, fontSize: 15 }} />
      <Segmented value={f} onChange={setF} options={[['real', 'Real members'], ['admins', 'Admins'], ['paused', 'Paused'], ['all', 'All, with test data']]} />
      {done ? <Text style={{ color: c.gain, fontWeight: '700' }}>{done}</Text> : null}
      <ErrorText text={d.err} />
      {d.data === null && !d.err ? <Notice text="Loading people. If this stays, database update 0011 (step 11) has not been run yet." /> : null}
      {d.data && d.data.length === 0 ? <Empty title="Nobody found" body="Try another name or filter." icon="user" /> : null}
      {(d.data ?? []).map((p) => (
        <Card key={p.user_id} style={{ gap: sp.sm }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: sp.sm }}>
            <View style={{ flex: 1 }}>
              <Text style={{ color: c.ink, fontWeight: '800' }} onPress={() => router.push(`/person/${p.user_id}`)}>{p.full_name || 'No name'}{p.username ? ` · @${p.username}` : ''}</Text>
              <Text style={{ color: c.faint, fontSize: 12.5 }}>{[p.account_type ?? 'no view chosen', p.plan === 'free' ? 'Member plan' : `${p.plan} plan`, p.kyc_verified ? 'KYC checked' : 'no KYC', Number(p.companies) ? `${p.companies} ${Number(p.companies) === 1 ? 'company' : 'companies'}` : '', `joined ${ago(p.created_at)}`].filter(Boolean).join(' · ')}</Text>
              {p.suspended_at ? <Text style={{ color: c.caution, fontSize: 12.5 }}>Paused {ago(p.suspended_at)}: {p.reason}</Text> : null}
            </View>
            {p.role === 'admin' ? <Badge label="Admin" tone="blue" /> : p.role === 'moderator' ? <Badge label="Moderator" tone="blue" /> : p.is_demo ? <Badge label="Test data" /> : p.suspended_at ? <Badge label="Paused" tone="caution" /> : null}
          </View>
          {p.user_id === uid ? <Text style={{ color: c.faint, fontSize: 12.5 }}>This is you.</Text> : p.is_demo ? null : (
            <View style={{ flexDirection: 'row', gap: sp.sm, flexWrap: 'wrap' }}>
              <Button title={p.role === 'admin' ? 'Remove as admin' : 'Make admin'} size="sm" kind="secondary" onPress={() => open({ p, what: 'admin' })} />
              {p.role === 'admin' ? null : <Button title={p.role === 'moderator' ? 'Remove as moderator' : 'Make moderator'} size="sm" kind="secondary" onPress={() => open({ p, what: 'helper' })} />}
              {p.role === 'admin' ? null : <Button title={p.suspended_at ? 'Resume account' : 'Pause account'} size="sm" kind={p.suspended_at ? 'primary' : 'danger'} onPress={() => open({ p, what: 'pause' })} />}
              <Button title="Give a plan" size="sm" kind="secondary" onPress={() => open({ p, what: 'plan' })} />
            </View>
          )}
        </Card>
      ))}
      {(d.data ?? []).length === 50 ? <Text style={{ color: c.faint, fontSize: 12.5 }}>Showing the first 50. Search to find others.</Text> : null}
      <Sheet open={!!ask} onClose={() => setAsk(null)} title={title} subtitle={ask ? `${ask.p.full_name || 'No name'}. ${note}` : ''}>
        {ask?.what === 'plan' ? <Segmented value={plan} onChange={setPlan} options={[['pro', 'Pro'], ['business', 'Business'], ['free', 'Back to Member']]} /> : null}
        <Field label="Reason (the person sees it)" value={why} onChangeText={(t) => { setWhy(t); setAsked(false); }} maxLength={200} />
        <ErrorText text={err} />
        <Button title={asked ? 'Tap again to make this person an admin' : 'Confirm'} kind={ask && ((ask.what === 'pause' && !ask.p.suspended_at) || ask.what === 'admin') ? 'danger' : 'primary'} disabled={why.trim().length < 3} onPress={go} />
      </Sheet>
    </>
  );
}

/** Live events, communities, ideas and funding rounds, newest first, with the admin's removal and closing tools. */
export function AdminContent() {
  const [k, setK] = useState<'approved' | 'events' | 'communities' | 'rounds'>('approved');
  const [err, setErr] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);
  const d = useLoad(async () => {
    const [co, ev, cm, ca] = await Promise.all([
      supabase.from('companies').select('id,name,industry,city,verified,created_at,is_demo').eq('status', 'approved').order('created_at', { ascending: false }).limit(40),
      supabase.from('events').select('id,title,starts_at,venue,price_rupees').order('starts_at', { ascending: false }).limit(40),
      supabase.from('communities').select('id,name,description,created_at').order('created_at', { ascending: false }).limit(40),
      supabase.from('campaigns').select('id,title,status,target_rupees,closes_on,company:companies(name)').order('created_at', { ascending: false }).limit(40),
    ]);
    return { co: rows(co) as { id: string; name: string; industry: string; city: string; verified: boolean; created_at: string; is_demo?: boolean }[], ev: rows(ev) as { id: string; title: string; starts_at: string; venue: string; price_rupees: number }[],
      cm: rows(cm) as { id: string; name: string; description: string; created_at: string }[], ca: rows(ca) as unknown as { id: string; title: string; status: string; target_rupees: number; closes_on: string; company: { name: string } | null }[] };
  }, []);
  const run = async (p: PromiseLike<{ data: unknown; error: unknown }>, ok: string) => { setErr(null); setDone(null); const res = await p; if (res.error) setErr(errorText(res.error)); else if (Array.isArray(res.data) && res.data.length === 0) setErr('Nothing changed. It may already be gone.'); else { setDone(ok); void purgeCleanup(supabase); } d.reload(); };
  const act = { color: c.loss, fontSize: 12.5, fontWeight: '600' as const };
  return (
    <>
      <Segmented value={k} onChange={setK} options={[['approved', 'Live companies'], ['events', 'Events'], ['communities', 'Communities'], ['rounds', 'Funding rounds']]} />
      <ErrorText text={err || d.err} />
      {done ? <Text style={{ color: c.gain, fontWeight: '700' }}>{done}</Text> : null}
      {!d.data ? <Shimmer width="100%" height={160} radius={12} /> : k === 'approved' ? (
        <Card style={{ gap: 0 }}>{d.data.co.length === 0 ? <Text style={{ color: c.faint }}>No live companies yet.</Text> : d.data.co.map((x, i) => (
          <ListRow key={x.id} first={i === 0} title={x.name} subtitle={[x.industry, x.city, x.verified ? 'verified' : 'not verified', x.is_demo ? 'test data' : ''].filter(Boolean).join(' · ')} onPress={() => router.push(`/company/${x.id}`)}
            right={<View style={{ gap: 6, alignItems: 'flex-end' }}><TextAction label={x.verified ? 'Remove verified' : 'Verify'} style={{ ...act, color: c.muted }} onPress={() => run(supabase.from('companies').update({ verified: !x.verified }).eq('id', x.id).select('id'), 'Saved.')} /><TextAction label="Take down" style={act} onPress={() => run(supabase.from('companies').update({ status: 'rejected' }).eq('id', x.id).select('id'), 'Taken down. It is now in Companies, where you can approve it again.')} /></View>} />))}</Card>
      ) : k === 'events' ? (
        <Card style={{ gap: 0 }}>{d.data.ev.length === 0 ? <Text style={{ color: c.faint }}>No events yet.</Text> : d.data.ev.map((x, i) => (
          <ListRow key={x.id} first={i === 0} title={x.title} subtitle={`${new Date(x.starts_at).toLocaleString('en-IN', { day: 'numeric', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit' })} · ${x.venue || 'No place'} · ${x.price_rupees ? `₹${x.price_rupees} (demo)` : 'Free'}`} onPress={() => router.push(`/event/${x.id}`)}
            right={<TextAction label="Cancel event" style={act} again="Tap again: buyers are refunded" onPress={() => run(supabase.from('events').delete().eq('id', x.id).select('id'), 'Cancelled. Anyone who paid demo money was refunded.')} />} />))}</Card>
      ) : k === 'communities' ? (
        <Card style={{ gap: 0 }}>{d.data.cm.length === 0 ? <Text style={{ color: c.faint }}>No communities yet.</Text> : d.data.cm.map((x, i) => (
          <ListRow key={x.id} first={i === 0} title={x.name} subtitle={x.description} onPress={() => router.push(`/community/${x.id}`)}
            right={<TextAction label="Delete" style={act} again="Tap again: all its posts go too" onPress={() => run(supabase.from('communities').delete().eq('id', x.id).select('id'), 'Deleted.')} />} />))}</Card>
      ) : (
        <Card style={{ gap: 0 }}>{d.data.ca.length === 0 ? <Text style={{ color: c.faint }}>No funding rounds yet.</Text> : d.data.ca.map((x, i) => (
          <ListRow key={x.id} first={i === 0} title={x.title} subtitle={`${x.company?.name ?? 'Company'} · target ₹${Number(x.target_rupees).toLocaleString('en-IN')} (demo) · closes ${x.closes_on} · ${x.status}`} onPress={() => router.push(`/campaign/${x.id}`)}
            right={x.status === 'open' ? <TextAction label="Close round" style={act} again="Tap again: below target, everyone is refunded" onPress={async () => { setErr(null); setDone(null); const res = await supabase.rpc('close_campaign', { p_campaign: x.id }); if (res.error || !String(res.data).startsWith('ok')) setErr(errorText(res.error ?? String(res.data))); else setDone(res.data === 'ok' ? 'Closed. The target was reached, so the demo money went to the company.' : 'Closed. The target was not reached, so everyone was refunded.'); d.reload(); }} /> : undefined} />))}</Card>
      )}
    </>
  );
}

/** What admins did, and what broke in the app. Nobody can edit or delete these lines. */
export function AdminLog() {
  const [k, setK] = useState<'actions' | 'errors'>('actions');
  const d = useLoad(async () => {
    const [a, e] = await Promise.all([
      supabase.from('admin_log').select('id,action,target,detail,created_at,admin:profiles(full_name)').order('id', { ascending: false }).limit(100),
      supabase.from('client_errors').select('id,kind,screen,message,device,created_at').order('id', { ascending: false }).limit(100),
    ]);
    return { a: rows(a) as unknown as { id: number; action: string; target: string; detail: string; created_at: string; admin: { full_name: string } | null }[], e: e.error ? null : (e.data ?? []) as { id: number; kind: string; screen: string; message: string; device: string; created_at: string }[] };
  }, []);
  return (
    <>
      <Segmented value={k} onChange={setK} options={[['actions', 'Admin actions'], ['errors', 'App errors']]} />
      <ErrorText text={d.err} />
      {!d.data ? <Shimmer width="100%" height={160} radius={12} /> : k === 'actions' ? (d.data.a.length === 0 ? <Empty title="Nothing yet" body="Freezes, approvals, removals and role changes appear here." icon="shield" /> : (
        <Card style={{ gap: 0 }}>{d.data.a.map((x, i) => <ListRow key={x.id} first={i === 0} title={`${x.action.replace(/_/g, ' ')} · ${x.admin?.full_name ?? 'Former admin'}`} subtitle={`${ago(x.created_at)}${x.detail ? ' · ' + x.detail : ''}`} />)}</Card>
      )) : d.data.e === null ? <Notice text={NEEDS} /> : d.data.e.length === 0 ? <Empty title="No errors recorded" body="If a screen breaks for somebody, a line appears here. It holds no names and no typed text." icon="shield" /> : (
        <Card style={{ gap: 0 }}>{d.data.e.map((x, i) => <ListRow key={x.id} first={i === 0} title={`${x.kind} · ${x.screen}`} subtitle={`${ago(x.created_at)} · ${x.device} · ${x.message}`} />)}</Card>
      )}
    </>
  );
}

/** The emergency switch: stops every demo-money action for everybody at once. Refunds still work. */
export function MoneySwitch() {
  const [ask, setAsk] = useState(false);
  const [why, setWhy] = useState('');
  const [err, setErr] = useState<string | null>(null);
  const d = useLoad(async () => { const res = await supabase.from('app_settings').select('demo_money_on,environment').maybeSingle(); return res.error ? null : (res.data as { demo_money_on: boolean; environment: string } | null); }, []);
  if (!d.data) return null;
  const on = d.data.demo_money_on;
  return (
    <Card style={{ gap: sp.sm }}>
      <SectionHeader title="Demo money" caption={on ? 'Working' : 'Paused for everybody'} />
      <Text style={{ color: c.faint, fontSize: 12.5 }}>{on ? 'In an emergency you can stop all demo-money actions at once. Nothing is lost and refunds still work.' : 'Nobody can add, send, withdraw, buy, pledge or pay until you switch it on again.'}</Text>
      <Button title={on ? 'Pause all demo money' : 'Switch demo money on'} size="sm" kind={on ? 'danger' : 'primary'} onPress={() => { setErr(null); setWhy(''); setAsk(true); }} />
      <Sheet open={ask} onClose={() => setAsk(false)} title={on ? 'Pause all demo money?' : 'Switch demo money on?'} subtitle="This is for everybody. It is written in the activity log.">
        <Field label="Reason" value={why} onChangeText={setWhy} maxLength={200} />
        <ErrorText text={err} />
        <Button title="Confirm" kind={on ? 'danger' : 'primary'} disabled={why.trim().length < 3} onPress={async () => { const e = await rpcOk('admin_set_demo_money', { p_on: !on, p_reason: why.trim() }); if (e) return setErr(e); setAsk(false); d.reload(); }} />
      </Sheet>
    </Card>
  );
}
