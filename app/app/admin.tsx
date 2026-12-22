import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Linking, Text, View } from 'react-native';
import { AdminContent, AdminLog, AdminPeople, MoneySwitch } from '../src/components/AdminTools';
import { AdminBusiness } from '../src/components/AdminBusiness';
import { AdminNumbers, AdminPlans } from '../src/components/AdminOps';
import { AdminRounds } from '../src/components/RoundTools';
import { AdminComplaints, AdminStatus } from '../src/components/AdminCare';
import { SecondStep } from '../src/components/SecondStep';
import { Header } from '../src/components/Header';
import { ago, Sheet } from '../src/components/kit';
import { Badge, Button, Card, Empty, ErrorText, Field, ListRow, Notice, PageTitle, Screen, Segmented, Shimmer, StatTile } from '../src/components/ui';
import { KIND_LABEL, type EntryKind } from '../src/lib/walletKinds';
import { useAuth } from '../src/lib/auth';
import { purgeCleanup } from '../src/lib/cleanup';
import { errorText, rpcOk, supabase } from '../src/lib/supabase';
import { openDoc } from '../src/lib/docs';
import { ID_LABELS } from '../src/components/KycForm';
import { rows, useLoad } from '../src/lib/useLoad';
import { fmtDuration } from '../src/lib/screenTime';
import { c, sp } from '../src/theme';

type WalletRow = { user_id: string; holder_name: string; username: string | null; balance_paise: number; frozen: boolean; created_at: string };
type Usage = { db_bytes: number; storage_bytes: number; db_limit: number; storage_limit: number; members: number; demo_members?: number; demo_companies?: number };
const mb = (b: number) => (b / 1048576).toFixed(b < 10485760 ? 1 : 0) + ' MB';

/** Warns when the free plan is nearly full (80% or more), before uploads or saves start failing. */
function StorageWarning({ u }: { u: Usage }) {
  const dbPct = u.db_bytes / u.db_limit, stPct = u.storage_bytes / u.storage_limit;
  const worst = Math.max(dbPct, stPct);
  const text = `Database ${mb(u.db_bytes)} of ${mb(u.db_limit)} (${Math.round(dbPct * 100)}%) · Files ${mb(u.storage_bytes)} of ${mb(u.storage_limit)} (${Math.round(stPct * 100)}%)`;
  const demo = (u.demo_members ?? 0) + (u.demo_companies ?? 0) > 0
    ? <Text style={{ color: c.faint, fontSize: 12.5 }}>Demo data: {u.demo_members} test members and {u.demo_companies} test companies are loaded (all marked is_demo; one script removes them). Real members: {u.members}.</Text> : null;
  if (worst < 0.8) return <><Text style={{ color: c.faint, fontSize: 12.5 }}>{text}</Text>{demo}</>;
  return <><Notice tone="caution" text={`${worst >= 0.95 ? 'Almost full' : 'Filling up'}: ${text}. Free up space or move to a bigger plan before it fills.`} />{demo}</>;
}

function WalletEntries({ userId }: { userId?: string }) {
  const e = useLoad(async () => {
    if (!userId) return [];
    const r = await supabase.rpc('admin_wallet_entries', { p_user: userId });
    if (r.error) throw r.error;
    return (r.data ?? []) as { id: number; kind: EntryKind; amount_paise: number; counterparty: string; note: string; created_at: string }[];
  }, [userId]);
  if (!e.data) return <><ErrorText text={e.err} /><Shimmer width="100%" height={80} radius={12} /></>;
  if (e.data.length === 0) return <Text style={{ color: c.faint }}>No entries.</Text>;
  return <>{e.data.map((x, i) => <ListRow key={x.id} first={i === 0} lead={x.amount_paise > 0 ? '↓' : '↑'} title={`${KIND_LABEL[x.kind] ?? x.kind}${x.counterparty ? ' · ' + x.counterparty : ''}`} subtitle={`${ago(x.created_at)}${x.note ? ' · ' + x.note : ''}`} value={`${x.amount_paise > 0 ? '+' : '−'}₹${(Math.abs(x.amount_paise) / 100).toLocaleString('en-IN')}`} />)}</>;
}

/** Admin console: approve companies, handle reports, answer support. The database only lets admins do these. */
export default function Admin() {
  const { profile, uid, adminLocked } = useAuth();
  const asked = useLocalSearchParams<{ tab?: string }>().tab;
  const [pickedTab, setTab] = useState<'companies' | 'kyc' | 'wallets' | 'reports' | 'tickets' | 'time' | 'people' | 'content' | 'log' | 'business' | 'rounds' | 'plans' | 'numbers' | 'complaints' | 'status'>(
    (['complaints', 'status'] as const).find((x) => x === asked) ?? 'companies');
  const [look, setLook] = useState<WalletRow | null>(null);
  const [fz, setFz] = useState<WalletRow | null>(null);
  const [freezeWhy, setFreezeWhy] = useState('');
  const [rs0, setRs0] = useState<WalletRow | null>(null);
  const [rsWhy, setRsWhy] = useState('');
  const [rsSure, setRsSure] = useState(false);
  const [note, setNote] = useState<Record<string, string>>({});
  const [reply, setReply] = useState<Record<string, string>>({});
  const [err, setErr] = useState<string | null>(null);
  const [clean, setClean] = useState<'idle' | 'sure' | string>('idle');
  const isAdmin = profile?.role === 'admin' && !adminLocked, helper = profile?.role === 'moderator';
  const d = useLoad(async () => {
    if (!isAdmin && !helper) return null;            // the database refuses anyway; this just does not ask
    const withText = async (reps: { id: string; target_type: string; target_id: string; reason: string; created_at: string }[]) => {
      const ids = reps.filter((x) => x.target_type === 'comment').map((x) => x.target_id);
      const said = ids.length ? rows(await supabase.from('comments').select('id,body,post_id').in('id', ids)) as { id: string; body: string; post_id: string }[] : [];
      return reps.map((x) => ({ ...x, comment: said.find((q) => q.id === x.target_id) }));
    };
    if (!isAdmin) return { time: [], wallets: [], usage: null, cos: [], tks: [], kyc: [], users: 0, rounds: 0, reps: await withText(rows(await supabase.from('reports').select('*').eq('status', 'open').order('created_at').limit(200)) as never) };
    const rq = await supabase.from('campaigns').select('id', { count: 'exact', head: true }).in('review_status', ['submitted', 'under_review']);
    const [cos, reps, tks, users, wal, use, kyc, tm] = await Promise.all([
      supabase.from('companies').select('id,name,industry,city,status,verified,created_at').neq('status', 'approved').order('created_at'),
      supabase.from('reports').select('*').eq('status', 'open').order('created_at'),
      supabase.from('support_tickets').select('*').neq('status', 'closed').order('created_at'),
      supabase.from('profiles').select('id', { count: 'exact', head: true }),
      supabase.rpc('admin_wallets'),
      supabase.rpc('admin_usage'),
      supabase.from('kyc_requests').select('user_id,legal_name,dob,id_type,doc_path,status,submitted_at,person:profiles!kyc_requests_user_id_fkey(full_name,username)').eq('status', 'pending').order('submitted_at'),
      supabase.rpc('admin_screen_time'),
    ]);
    return { time: (tm.data ?? []) as { person_id: string; full_name: string; username: string | null; today_s: number; week_s: number; month_s: number; shared_since: string }[], wallets: (wal.data ?? []) as WalletRow[], usage: (use.data ?? null) as Usage | null, cos: rows(cos) as { id: string; name: string; industry: string; city: string; status: string; created_at: string }[],
      reps: await withText(rows(reps) as { id: string; target_type: string; target_id: string; reason: string; created_at: string }[]), rounds: rq.error ? 0 : rq.count ?? 0,
      tks: rows(tks) as { id: string; kind: string; message: string; status: string; created_at: string }[], users: users.count ?? 0,
      kyc: rows(kyc) as unknown as { user_id: string; legal_name: string; dob: string; id_type: string; doc_path: string; submitted_at: string; person: { full_name: string; username: string | null } | null }[] };
  }, [isAdmin, helper]);
  const tab = helper ? 'reports' : pickedTab;
  // Update 0016: an admin who signed in with the password only gets the second step here, and nothing else.
  if (adminLocked) return <Screen header={<Header variant="inner" />} withNav={false}><PageTitle title="Admin" /><SecondStep gate /></Screen>;
  if (profile && !isAdmin && !helper) return <Screen header={<Header variant="inner" />} withNav={false}><Empty title="Admins only" body="This area is for DEDRO administrators." /></Screen>;
  const act = async (p: PromiseLike<{ error: unknown }>) => { const { error } = await p; if (error) setErr(errorText(error)); else { setErr(null); d.reload(); } };
  const reviewCo = async (id: string, status: 'approved' | 'rejected', verified: boolean) => {
    const { data, error } = await supabase.rpc('admin_review_company', { p_company: id, p_decision: status, p_note: (note[id] ?? '').trim(), p_verified: verified });
    if (error && /schema cache|PGRST202/i.test(`${error.code} ${error.message}`)) return act(supabase.from('companies').update(verified ? { status, verified } : { status }).eq('id', id));      // before database update 0015
    if (error || data !== 'ok') return setErr(errorText(error ?? String(data))); setErr(null); d.reload();
  };
  return (
    <Screen header={<Header variant="inner" />} withNav={false}>
      <PageTitle title={helper ? 'Moderation' : 'Admin'} subtitle={helper ? 'You can read reports about posts and comments, and remove or release them.' : undefined} />
      {helper ? null : <View style={{ flexDirection: 'row', gap: sp.md, flexWrap: 'wrap' }}>
        <StatTile label="Members" value={String(d.data?.users ?? '—')} /><StatTile label="Companies waiting" value={String(d.data?.cos.filter((x) => x.status === 'pending').length ?? '—')} />
        <StatTile label="KYC to review" value={String(d.data?.kyc.length ?? '—')} /><StatTile label="Open reports" value={String(d.data?.reps.length ?? '—')} /><StatTile label="Open tickets" value={String(d.data?.tks.length ?? '—')} /><StatTile label="Rounds to review" value={String(d.data?.rounds ?? '—')} />
      </View>}
      {d.data?.usage ? <StorageWarning u={d.data.usage} /> : null}
      {helper ? null : <Segmented value={tab} onChange={setTab} options={[['companies', 'Companies'], ['kyc', 'KYC'], ['rounds', 'Rounds'], ['wallets', 'Wallets'], ['reports', 'Reports'], ['tickets', 'Support'], ['people', 'People'], ['content', 'Live content'], ['business', 'Business data'], ['plans', 'Plans'], ['numbers', 'Numbers'], ['log', 'Activity log'], ['time', 'Screen time'], ['complaints', 'Complaints'], ['status', 'Status']]} />}
      <ErrorText text={err || d.err} />
      {tab === 'status' ? <AdminStatus /> : tab === 'complaints' ? <AdminComplaints /> : tab === 'people' ? <AdminPeople uid={uid} /> : tab === 'content' ? <AdminContent /> : tab === 'log' ? <AdminLog /> : tab === 'business' ? <AdminBusiness /> : tab === 'rounds' ? <AdminRounds uid={uid} /> : tab === 'plans' ? <AdminPlans /> : tab === 'numbers' ? <AdminNumbers /> : !d.data ? <Shimmer width="100%" height={160} radius={12} /> : tab === 'companies' ? (d.data.cos.length === 0 ? <Empty title="Nothing to review" body="New companies appear here." /> : d.data.cos.map((x) => (
        <Card key={x.id} style={{ gap: sp.sm }}>
          <View style={{ flexDirection: 'row', alignItems: 'center' }}><Text style={{ color: c.ink, fontWeight: '800', flex: 1 }} onPress={() => router.push(`/company/${x.id}`)}>{x.name}</Text><Badge label={x.status} tone={x.status === 'pending' ? 'caution' : 'loss'} /></View>
          <Text style={{ color: c.faint, fontSize: 12.5 }}>{x.industry} · {x.city} · {ago(x.created_at)}</Text>
          <Field label="Why not? (the founder reads it if you reject)" value={note[x.id] ?? ''} onChangeText={(v) => setNote({ ...note, [x.id]: v })} maxLength={300} />
          <View style={{ flexDirection: 'row', gap: sp.sm, flexWrap: 'wrap' }}>
            <Button title="Approve" size="sm" onPress={() => reviewCo(x.id, 'approved', false)} />
            <Button title="Approve and verify" size="sm" kind="secondary" onPress={() => reviewCo(x.id, 'approved', true)} />
            <Button title="Reject" size="sm" kind="danger" disabled={(note[x.id] ?? '').trim().length < 5 || x.status === 'rejected'} onPress={() => reviewCo(x.id, 'rejected', false)} />
          </View>
        </Card>
      ))) : tab === 'kyc' ? (d.data.kyc.length === 0 ? <Empty title="No KYC waiting" body="New identity checks appear here." icon="shield" /> : d.data.kyc.map((x) => (
        <Card key={x.user_id} style={{ gap: sp.sm }}>
          <Text style={{ color: c.ink, fontWeight: '800' }} onPress={() => router.push(`/person/${x.user_id}`)}>{x.legal_name}</Text>
          <Text style={{ color: c.faint, fontSize: 12.5 }}>Account: {x.person?.full_name || 'No name'}{x.person?.username ? ` (@${x.person.username})` : ''} · born {x.dob} · {ID_LABELS.find(([t]) => t === x.id_type)?.[1]} · {ago(x.submitted_at)}</Text>
          <Text style={{ color: c.muted, fontSize: 12.5 }}>Check: the name and date of birth match the ID, the photo is clear, and a full Aadhaar number is not visible.</Text>
          <Button title="Open ID file (link lasts 1 minute)" size="sm" kind="secondary" onPress={async () => { try { await Linking.openURL(await openDoc(x.doc_path)); } catch (e) { setErr(errorText(e)); } }} />
          <Field label="Note to the person (shown if rejected)" value={note[x.user_id] ?? ''} onChangeText={(v) => setNote({ ...note, [x.user_id]: v })} maxLength={300} />
          {x.user_id === uid ? <Text style={{ color: c.caution, fontSize: 12.5 }}>This is your own KYC. Another admin must review it.</Text> : (
            <View style={{ flexDirection: 'row', gap: sp.sm }}>
              <Button title="Approve" size="sm" onPress={() => act(supabase.from('kyc_requests').update({ status: 'approved', review_note: (note[x.user_id] ?? '').trim() }).eq('user_id', x.user_id))} />
              <Button title="Reject" size="sm" kind="danger" disabled={!(note[x.user_id] ?? '').trim()} onPress={() => act(supabase.from('kyc_requests').update({ status: 'rejected', review_note: (note[x.user_id] ?? '').trim() }).eq('user_id', x.user_id))} />
            </View>)}
        </Card>
      ))) : tab === 'wallets' ? (<><MoneySwitch />{d.data.wallets.length === 0 ? <Empty title="No wallets yet" body="Wallets appear when people open one." icon="wallet" /> : d.data.wallets.map((w) => (
        <Card key={w.user_id} style={{ gap: sp.sm }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: sp.sm }}>
            <View style={{ flex: 1 }}>
              <Text style={{ color: c.ink, fontWeight: '700' }}>{w.holder_name}{w.username ? ` · @${w.username}` : ''}</Text>
              <Text style={{ color: c.faint, fontSize: 12.5 }}>₹{(w.balance_paise / 100).toLocaleString('en-IN')} · opened {ago(w.created_at)}</Text>
            </View>
            {w.frozen ? <Badge label="Frozen" tone="loss" /> : null}
          </View>
          <View style={{ flexDirection: 'row', gap: sp.sm }}>
            <Button title="View entries" size="sm" kind="secondary" onPress={() => { setErr(null); setLook(w); }} />
            <Button title={w.frozen ? 'Unfreeze' : 'Freeze'} size="sm" kind={w.frozen ? 'primary' : 'danger'} onPress={() => { setErr(null); setFreezeWhy(''); setFz(w); }} />
            <Button title="Reset to ₹0" size="sm" kind="danger" onPress={() => { setErr(null); setRsWhy(''); setRsSure(false); setRs0(w); }} />
          </View>
        </Card>
      ))}</>) : tab === 'reports' ? (d.data.reps.length === 0 ? <Empty title="No open reports" body="Reports from members appear here." /> : d.data.reps.map((x) => (
        <Card key={x.id} style={{ gap: sp.sm }}>
          <Text style={{ color: c.ink, fontWeight: '700' }}>{x.target_type} · {ago(x.created_at)}</Text>
          <Text style={{ color: c.muted }}>{x.reason}</Text>
          {x.target_type === 'comment' ? <Text style={{ color: c.ink }}>{x.comment ? `“${x.comment.body}”` : 'The comment is already gone.'}</Text> : null}
          {x.target_type === 'message' ? <Text style={{ color: c.ink }}>{(x as { excerpt?: string }).excerpt ? `“${(x as { excerpt?: string }).excerpt}”` : 'No copy of the message.'} <Text style={{ color: c.faint, fontSize: 12 }}>(copied from a private chat when it was reported)</Text></Text> : null}
          <View style={{ flexDirection: 'row', gap: sp.sm }}>
            {x.target_type === 'post' ? <Button title="Open post" size="sm" kind="secondary" onPress={() => router.push(`/post/${x.target_id}`)} /> : null}
            {['company', 'profile', 'listing'].includes(x.target_type) ? <Button title={`Open ${x.target_type}`} size="sm" kind="secondary" onPress={() => router.push(`/${x.target_type === 'profile' ? 'person' : x.target_type}/${x.target_id}` as never)} /> : null}
            {x.target_type === 'post' ? <Button title="Release post" size="sm" kind="secondary" onPress={() => act(supabase.rpc('admin_release_post', { p_post: x.target_id }))} /> : null}
            {x.target_type === 'post' ? <Button title="Delete post" size="sm" kind="danger" onPress={async () => { await act(supabase.from('posts').delete().eq('id', x.target_id)); void purgeCleanup(supabase); }} /> : null}
            {x.comment ? <Button title="Open the post" size="sm" kind="secondary" onPress={() => router.push(`/post/${x.comment!.post_id}`)} /> : null}
            {x.comment ? <Button title="Delete comment" size="sm" kind="danger" onPress={() => act(supabase.from('comments').delete().eq('id', x.target_id))} /> : null}
            {x.target_type === 'message' ? <Button title="Remove message" size="sm" kind="danger" onPress={async () => { const e = await rpcOk('admin_remove_reported_message', { p_report: x.id }); setErr(e); if (!e) { d.reload(); void purgeCleanup(supabase); } }} /> : null}
            <Button title="Mark resolved" size="sm" onPress={() => act(supabase.from('reports').update({ status: 'resolved' }).eq('id', x.id))} />
          </View>
        </Card>
      ))) : tab === 'time' ? (
        <>
          <Notice text="Only people who switched on 'Share my screen time' (Security) appear here. The time is how long DEDRO was open, counted by the app itself. Days follow Indian time." />
          {d.data.time.length === 0 ? <Empty title="Nobody is sharing yet" body="People who switch on Parental control in Security appear here." icon="shield" /> : d.data.time.map((x) => (
            <Card key={x.person_id} style={{ gap: sp.sm }}>
              <Text style={{ color: c.ink, fontWeight: '800' }} onPress={() => router.push(`/person/${x.person_id}`)}>{x.full_name || 'No name'}{x.username ? ` · @${x.username}` : ''}</Text>
              <View style={{ flexDirection: 'row', gap: sp.md, flexWrap: 'wrap' }}>
                <StatTile label="Today" value={fmtDuration(Number(x.today_s))} /><StatTile label="Last 7 days" value={fmtDuration(Number(x.week_s))} /><StatTile label="Last 30 days" value={fmtDuration(Number(x.month_s))} />
              </View>
              <Text style={{ color: c.faint, fontSize: 12 }}>Sharing since {ago(x.shared_since)}.</Text>
            </Card>
          ))}
        </>
      ) : d.data.tks.length === 0 ? <Empty title="No open tickets" body="Support messages appear here." /> : d.data.tks.map((x) => (
        <Card key={x.id} style={{ gap: sp.sm }}>
          <Text style={{ color: c.ink, fontWeight: '700' }}>{x.kind} · {ago(x.created_at)}</Text>
          <Text style={{ color: c.muted }}>{x.message}</Text>
          <Field label="Reply" value={reply[x.id] ?? ''} onChangeText={(v) => setReply({ ...reply, [x.id]: v })} multiline maxLength={2000} />
          <View style={{ flexDirection: 'row', gap: sp.sm }}>
            <Button title="Send reply" size="sm" disabled={!(reply[x.id] ?? '').trim()} onPress={() => act(supabase.from('support_tickets').update({ reply: reply[x.id].trim(), status: 'answered' }).eq('id', x.id))} />
            <Button title="Close" size="sm" kind="secondary" onPress={() => act(supabase.from('support_tickets').update({ status: 'closed' }).eq('id', x.id))} />
          </View>
        </Card>
      ))}
      <Sheet open={!!look} onClose={() => setLook(null)} title={look ? look.holder_name : ''} subtitle="Last 100 wallet entries (demo money)">
        <WalletEntries userId={look?.user_id} />
      </Sheet>
      <Sheet open={!!fz} onClose={() => setFz(null)} title={fz?.frozen ? 'Unfreeze this wallet?' : 'Freeze this wallet?'} subtitle="A frozen wallet cannot add, send, withdraw, buy tickets or pledge. The person is told.">
        <Field label="Reason (shown to the person)" value={freezeWhy} onChangeText={setFreezeWhy} maxLength={300} />
        <ErrorText text={err} />
        <Button title={fz?.frozen ? 'Unfreeze' : 'Freeze wallet'} kind={fz?.frozen ? 'primary' : 'danger'} onPress={async () => {
          const { data, error } = await supabase.rpc('admin_set_frozen', { p_user: fz!.user_id, p_frozen: !fz!.frozen, p_reason: freezeWhy.trim() });
          if (error) return setErr(errorText(error));
          if (data !== 'ok') return setErr(errorText(String(data)));
          setErr(null); setFz(null); d.reload();
        }} />
      </Sheet>
      <Sheet open={!!rs0} onClose={() => setRs0(null)} title="Reset this demo wallet to ₹0?" subtitle={rs0 ? `${rs0.holder_name} has ₹${(rs0.balance_paise / 100).toLocaleString('en-IN')}. The money is removed and shown in their activity as a reversal. Money held in funding pledges is not touched. The person is told.` : ''}>
        <Field label="Reason (shown to the person)" value={rsWhy} onChangeText={(t) => { setRsWhy(t); setRsSure(false); }} maxLength={240} />
        <ErrorText text={err} />
        <Button title={rsSure ? 'Tap again to confirm the reset' : 'Reset wallet'} kind="danger" disabled={rsWhy.trim().length < 3} onPress={async () => {
          if (!rsSure) { setRsSure(true); return; }
          const { data, error } = await supabase.rpc('admin_reset_wallet', { p_user: rs0!.user_id, p_reason: rsWhy.trim() });
          if (error) return setErr(errorText(error));
          if (data !== 'ok') { setRsSure(false); return setErr(errorText(String(data))); }
          setErr(null); setRs0(null); d.reload();
        }} />
      </Sheet>
      {helper ? null : <Card style={{ gap: sp.sm }}>
        <Text style={{ color: c.ink, fontWeight: '700' }}>Data cleanup</Text>
        <Text style={{ color: c.faint, fontSize: 12.5 }}>Deletes guest accounts unused for 30 days, read notifications older than 180 days, closed tickets older than a year and screen time older than 60 days. Run it when you like (for example monthly).</Text>
        {clean !== 'idle' && clean !== 'sure' ? <Text style={{ color: c.gain, fontWeight: '700' }}>{clean}</Text> : null}
        <Button title={clean === 'sure' ? 'Tap again to run the cleanup' : 'Run data cleanup'} kind="secondary" onPress={async () => {
          if (clean !== 'sure') { setClean('sure'); return; }
          const { data, error } = await supabase.rpc('purge_old_data');
          if (error) { setClean('idle'); return setErr(errorText(error)); }
          const r = data as { old_guest_accounts: number; old_read_notifications: number; old_closed_tickets: number; old_screen_time_days: number; ended_plans?: number };
          setClean(`Removed: ${r.old_guest_accounts} guest accounts, ${r.old_read_notifications} notifications, ${r.old_closed_tickets} tickets, ${r.old_screen_time_days} screen time days.`); d.reload();
        }} />
      </Card>}
    </Screen>
  );
}
