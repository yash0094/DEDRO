import { useState } from 'react';
import { Linking, Platform, Text, View } from 'react-native';
import { ago, dayTime, Pills, Sheet } from './kit';
import { Badge, Button, Card, Empty, ErrorText, Field, ListRow, Notice, Shimmer, StatTile } from './ui';
import { errorText, rpcOk, supabase } from '../lib/supabase';
import { rows, useLoad } from '../lib/useLoad';
import { c, sp } from '../theme';

// Admin tabs from update 0016: Status (checks, history, incidents, e-mails) and Complaints (with the grievance officer's details).

type Last = { ok: boolean; ms: number | null; source: string; detail: string; at: string };
type St = {
  last: Record<string, Last>; latency: Record<string, { p50: number; p95: number; n: number }>; history: { day: string; component: string; ok: number; all: number }[];
  errors: { hour: number; day: number; crashes_day: number }; signins_day: number; email: { queued: number; failed: number; sent_day: number; oldest_queued: string | null };
  complaints: { open: number; overdue: number; escalated: number }; scheduler: boolean; outside_checker: boolean;
  incidents: { id: string; title: string; impact: string; status: string; body: string; published: boolean; started_at: string; resolved_at: string | null }[];
};
const NAMES: Record<string, string> = { website: 'Website', api: 'Server (API)', database: 'Database', auth: 'Sign-in', storage: 'Files', errors: 'App errors' };

/** Measures each part from this browser now, saves the results, and returns them. */
async function liveChecks(): Promise<Record<string, { ok: boolean; ms: number }>> {
  const time = async (f: () => Promise<boolean>) => { const t0 = Date.now(); let ok = false; try { ok = await f(); } catch { ok = false; } return { ok, ms: Date.now() - t0 }; };
  const base = process.env.EXPO_PUBLIC_SUPABASE_URL ?? '', key = process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY ?? '';
  const out = {
    website: await time(async () => (await fetch(Platform.OS === 'web' ? `/?check=${Date.now()}` : 'https://dedro.onrender.com/', { cache: 'no-store' })).ok),
    api: await time(async () => !(await supabase.rpc('status_ping')).error),
    auth: await time(async () => (await fetch(`${base}/auth/v1/health`, { headers: { apikey: key } })).ok),
    storage: await time(async () => !(await supabase.storage.from('public-media').list('', { limit: 1 })).error),
  };
  for (const [k, v] of Object.entries(out)) await supabase.rpc('record_status_check', { p_component: k, p_ok: v.ok, p_ms: v.ms });
  return out;
}

export function AdminStatus() {
  const [live, setLive] = useState<Record<string, { ok: boolean; ms: number }> | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [inc, setInc] = useState<{ id: string | null; title: string; impact: string; status: string; body: string; published: boolean } | null>(null);
  const d = useLoad(async () => { const { data, error } = await supabase.rpc('admin_status'); if (error) throw error; return data as St; }, []);
  const s = d.data;
  const queuedFor = s?.email.oldest_queued ? (Date.now() - new Date(s.email.oldest_queued).getTime()) / 3600_000 : 0;
  return (
    <View style={{ gap: sp.md }}>
      <ErrorText text={err || d.err} />
      <Card style={{ gap: sp.sm }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: sp.sm, flexWrap: 'wrap' }}>
          <Text style={{ color: c.ink, fontWeight: '800', fontSize: 16, flex: 1 }}>Check now from this device</Text>
          <Button title="Check now" size="sm" onPress={async () => { setErr(null); setLive(await liveChecks()); d.reload(); }} />
          <Button title="Run the inside checks" size="sm" kind="secondary" onPress={async () => { const { error } = await supabase.rpc('run_status_checks'); setErr(error ? errorText(error) : null); d.reload(); }} />
        </View>
        {live ? Object.entries(live).map(([k, v], i) => <ListRow key={k} first={i === 0} title={NAMES[k] ?? k} value={`${v.ms} ms`} tone={v.ok ? 'gain' : 'loss'} right={<Badge label={v.ok ? 'Working' : 'Not answering'} tone={v.ok ? 'gain' : 'loss'} />} />)
          : <Text style={{ color: c.faint }}>Measures the website, the server, sign-in and files from here, and saves the times.</Text>}
      </Card>
      {!s ? <Shimmer width="100%" height={200} radius={12} /> : (
        <>
          <View style={{ flexDirection: 'row', gap: sp.md, flexWrap: 'wrap' }}>
            <StatTile label="App errors, last hour" value={String(s.errors.hour)} sub={`${s.errors.day} today · ${s.errors.crashes_day} crashes`} tone={s.errors.crashes_day ? 'loss' : undefined} />
            <StatTile label="Signed in today" value={String(s.signins_day)} />
            <StatTile label="E-mails waiting" value={String(s.email.queued)} sub={`${s.email.sent_day} sent today · ${s.email.failed} failed`} tone={s.email.failed ? 'loss' : undefined} />
            <StatTile label="Complaints open" value={String(s.complaints.open)} sub={`${s.complaints.overdue} late · ${s.complaints.escalated} escalated`} tone={s.complaints.overdue ? 'loss' : undefined} />
          </View>
          {queuedFor > 1 ? <Notice tone="caution" text={`E-mails have been waiting ${Math.round(queuedFor)} hours: the sender is not running yet. See "E-mail" in docs/OPERATIONS.md.`} /> : null}
          {!s.scheduler ? <Notice text="The inside checks run only when you press the button: switch on pg_cron in Supabase (Database > Extensions) to run them every 10 minutes. See docs/OPERATIONS.md." /> : null}
          {!s.outside_checker ? <Notice text="The outside checker (GitHub, every 30 minutes) is not recording yet: it needs its secret word. See docs/OPERATIONS.md." /> : null}
          <Card style={{ gap: 0, paddingVertical: sp.sm }}>
            <Text style={{ color: c.ink, fontWeight: '800', paddingVertical: sp.sm }}>Last result of each part</Text>
            {Object.keys(NAMES).map((k, i) => { const x = s.last[k]; const l = s.latency[k]; return (
              <ListRow key={k} first={i === 0} title={NAMES[k]} subtitle={x ? `${x.detail ? x.detail + ' · ' : ''}${x.source} · ${ago(x.at)}${l ? ` · typical ${l.p50} ms, slow ${l.p95} ms (${l.n})` : ''}` : 'No result yet'}
                right={x ? <Badge label={x.ok ? 'Working' : 'Problem'} tone={x.ok ? 'gain' : 'loss'} /> : <Badge label="Not checked" />} />
            ); })}
          </Card>
          <Card style={{ gap: sp.xs }}>
            <Text style={{ color: c.ink, fontWeight: '800' }}>Last 14 days (checks that worked)</Text>
            {s.history.length === 0 ? <Text style={{ color: c.faint }}>No history yet.</Text> : [...new Set(s.history.map((h) => h.day))].reverse().map((day) => (
              <Text key={day} style={{ color: c.muted, fontSize: 12.5 }}>{new Date(day).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })}: {s.history.filter((h) => h.day === day).map((h) => `${NAMES[h.component] ?? h.component} ${h.ok}/${h.all}`).join(' · ')}</Text>
            ))}
          </Card>
          <Card style={{ gap: sp.sm }}>
            <View style={{ flexDirection: 'row', alignItems: 'center' }}><Text style={{ color: c.ink, fontWeight: '800', flex: 1 }}>Incidents</Text><Button title="Report an incident" size="sm" kind="secondary" onPress={() => setInc({ id: null, title: '', impact: 'minor', status: 'investigating', body: '', published: true })} /></View>
            {s.incidents.length === 0 ? <Text style={{ color: c.faint }}>None so far.</Text> : s.incidents.map((x, i) => (
              <ListRow key={x.id} first={i === 0} title={x.title} subtitle={`${x.impact} · ${x.status} · ${dayTime(x.started_at)}${x.resolved_at ? ' to ' + dayTime(x.resolved_at) : ''}${x.published ? '' : ' · not public'}`} onPress={() => setInc({ ...x })} />
            ))}
          </Card>
        </>
      )}
      <Sheet open={!!inc} onClose={() => setInc(null)} title={inc?.id ? 'Update the incident' : 'Report an incident'} subtitle="Public incidents show on the Contact page while they are open, and for 14 days after.">
        {inc ? (
          <>
            <Field label="What is wrong" value={inc.title} onChangeText={(v) => setInc({ ...inc, title: v })} maxLength={120} />
            <Pills options={[['none', 'No effect'], ['minor', 'Minor'], ['major', 'Major'], ['critical', 'Critical']]} value={inc.impact} onChange={(v) => setInc({ ...inc, impact: v })} />
            <Pills options={[['investigating', 'Looking into it'], ['identified', 'Cause found'], ['monitoring', 'Fixed, watching'], ['resolved', 'Resolved']]} value={inc.status} onChange={(v) => setInc({ ...inc, status: v })} />
            <Field label="What people should know" value={inc.body} onChangeText={(v) => setInc({ ...inc, body: v })} maxLength={2000} multiline />
            <Pills options={[[1, 'Public'], [0, 'Team only']]} value={inc.published ? 1 : 0} onChange={(v) => setInc({ ...inc, published: v === 1 })} />
            <Button title="Save" disabled={inc.title.trim().length < 3} onPress={async () => {
              const { error } = await supabase.rpc('admin_save_incident', { p_id: inc.id, p_title: inc.title, p_impact: inc.impact, p_status: inc.status, p_body: inc.body, p_published: inc.published });
              if (error) setErr(errorText(error)); else { setInc(null); d.reload(); }
            }} />
          </>
        ) : null}
      </Sheet>
    </View>
  );
}

type Cp = { id: string; ref: string; category: string; subject: string; status: string; created_at: string; ack_due: string; resolve_due: string; acknowledged_at: string | null; resolved_at: string | null; escalated_at: string | null; overdue: boolean; who: string };
type Up = { id: number; from_staff: boolean; status: string | null; body: string; visible: boolean; created_at: string };
const STATUS: Record<string, string> = { received: 'Received', in_review: 'In review', resolved: 'Resolved', rejected: 'Answered (not upheld)', escalated: 'Escalated', closed: 'Closed' };

export function AdminComplaints() {
  const [open, setOpen] = useState<Cp | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const d = useLoad(async () => {
    const [list, g] = await Promise.all([supabase.rpc('admin_complaints'), supabase.rpc('grievance_contact')]);
    if (list.error) throw list.error;
    return { list: (list.data ?? []) as Cp[], g: (g.data ?? {}) as Record<string, string | number> };
  }, []);
  return (
    <View style={{ gap: sp.md }}>
      <ErrorText text={err || d.err} />
      {!d.data ? <Shimmer width="100%" height={160} radius={12} /> : (
        <>
          {d.data.list.length === 0 ? <Empty title="No complaints" body="Complaints people make on the Complaints page appear here, with their reference numbers." /> : (
            <Card style={{ gap: 0, paddingVertical: sp.sm }}>
              {d.data.list.map((x, i) => (
                <ListRow key={x.id} first={i === 0} title={`${x.ref} · ${x.subject}`} subtitle={`${x.who} · ${x.category} · ${ago(x.created_at)} · resolve by ${dayTime(x.resolve_due)}`} onPress={() => setOpen(x)}
                  right={<Badge label={x.overdue ? `${STATUS[x.status] ?? x.status} · late` : STATUS[x.status] ?? x.status} tone={x.overdue || x.status === 'escalated' ? 'loss' : x.status === 'resolved' ? 'gain' : 'caution'} />} />
              ))}
            </Card>
          )}
          <Officer g={d.data.g} onSaved={d.reload} />
        </>
      )}
      <ComplaintSheet c={open} onClose={() => setOpen(null)} onChanged={d.reload} />
    </View>
  );
}

function ComplaintSheet({ c: cp, onClose, onChanged }: { c: Cp | null; onClose: () => void; onChanged: () => void }) {
  const [status, setStatus] = useState<string>('');
  const [body, setBody] = useState('');
  const [visible, setVisible] = useState(1);
  const [err, setErr] = useState<string | null>(null);
  const d = useLoad(async () => {
    if (!cp) return null;
    const [one, ups] = await Promise.all([supabase.from('complaints').select('*').eq('id', cp.id).maybeSingle(), supabase.from('complaint_updates').select('*').eq('complaint_id', cp.id).order('created_at')]);
    return { full: one.data as Record<string, string> | null, ups: rows(ups) as Up[] };
  }, [cp?.id]);
  return (
    <Sheet open={!!cp} onClose={onClose} title={cp ? `${cp.ref} · ${STATUS[cp.status] ?? cp.status}` : ''} subtitle={cp ? `${cp.who} · ${cp.category} · received ${dayTime(cp.created_at)}` : undefined}>
      {cp && d.data?.full ? (
        <>
          <Text style={{ color: c.ink, fontWeight: '800' }}>{d.data.full.subject}</Text>
          <Text style={{ color: c.muted, lineHeight: 20 }} selectable>{d.data.full.details}</Text>
          {d.data.full.link ? <Text style={{ color: c.amethystBright }} onPress={() => Linking.openURL(String(d.data!.full!.link).startsWith('/') ? `https://dedro.onrender.com${d.data!.full!.link}` : String(d.data!.full!.link)).catch(() => {})}>{d.data.full.link}</Text> : null}
          {d.data.full.escalation_note ? <Notice tone="caution" text={`Escalated: ${d.data.full.escalation_note}`} /> : null}
          <Text style={{ color: c.ink, fontWeight: '800', marginTop: sp.sm }}>History</Text>
          {d.data.ups.map((u) => <Text key={u.id} style={{ color: u.visible ? c.muted : c.faint, fontSize: 13 }}>{dayTime(u.created_at)} · {u.from_staff ? 'DEDRO' : 'Person'}{u.status ? ` · ${STATUS[u.status] ?? u.status}` : ''}{u.visible ? '' : ' · team note'}: {u.body}</Text>)}
          <Text style={{ color: c.ink, fontWeight: '800', marginTop: sp.sm }}>Answer</Text>
          <Pills options={[['', 'Keep status'], ['in_review', 'In review'], ['resolved', 'Resolved'], ['rejected', 'Not upheld'], ['closed', 'Closed']]} value={status} onChange={setStatus} />
          <Field label={status === 'resolved' || status === 'rejected' ? 'Resolution (the person reads it)' : 'Message or note'} value={body} onChangeText={setBody} multiline maxLength={2000} />
          <Pills options={[[1, 'Send to the person'], [0, 'Team note only']]} value={visible} onChange={setVisible} />
          <ErrorText text={err} />
          <Button title="Save" disabled={body.trim().length < 3} onPress={async () => {
            const e = await rpcOk('admin_update_complaint', { p_id: cp.id, p_status: status || null, p_body: body.trim(), p_visible: visible === 1 });
            setErr(e); if (!e) { setBody(''); setStatus(''); d.reload(); onChanged(); }
          }} />
        </>
      ) : <Shimmer width="100%" height={120} radius={12} />}
    </Sheet>
  );
}

/** The grievance officer's details are shown on the Contact and Complaints pages once they are filled in. Nothing is made up. */
function Officer({ g, onSaved }: { g: Record<string, string | number>; onSaved: () => void }) {
  const [f, setF] = useState({ name: String(g.name ?? ''), title: String(g.title ?? ''), email: String(g.email ?? ''), phone: String(g.phone ?? ''), address: String(g.address ?? ''), ack: String(g.ack_hours ?? 24), days: String(g.resolve_days ?? 15) });
  const [msg, setMsg] = useState<string | null>(null);
  return (
    <Card style={{ gap: sp.sm }}>
      <Text style={{ color: c.ink, fontWeight: '800', fontSize: 16 }}>Grievance officer</Text>
      {!g.name ? <Notice tone="caution" text="Not named yet. A lawyer should confirm who it must be and what must be published; until then the pages say the officer is being appointed." /> : null}
      <Field label="Name" value={f.name} onChangeText={(v) => setF({ ...f, name: v })} maxLength={100} />
      <Field label="Title" value={f.title} onChangeText={(v) => setF({ ...f, title: v })} maxLength={100} placeholder="Grievance Officer" />
      <Field label="E-mail" value={f.email} onChangeText={(v) => setF({ ...f, email: v })} maxLength={120} autoCapitalize="none" keyboardType="email-address" />
      <Field label="Phone (optional)" value={f.phone} onChangeText={(v) => setF({ ...f, phone: v })} maxLength={30} />
      <Field label="Postal address" value={f.address} onChangeText={(v) => setF({ ...f, address: v })} maxLength={300} multiline />
      <View style={{ flexDirection: 'row', gap: sp.sm }}>
        <View style={{ flex: 1 }}><Field label="Answer within (hours)" value={f.ack} onChangeText={(v) => setF({ ...f, ack: v.replace(/\D/g, '') })} keyboardType="number-pad" maxLength={3} /></View>
        <View style={{ flex: 1 }}><Field label="Resolve within (days)" value={f.days} onChangeText={(v) => setF({ ...f, days: v.replace(/\D/g, '') })} keyboardType="number-pad" maxLength={2} /></View>
      </View>
      <ErrorText text={msg && msg !== 'Saved.' ? msg : null} />
      {msg === 'Saved.' ? <Text style={{ color: c.gain }}>Saved.</Text> : null}
      <Button title="Save officer details" size="sm" onPress={async () => {
        const e = await rpcOk('admin_set_grievance', { p_name: f.name, p_title: f.title, p_email: f.email, p_phone: f.phone, p_address: f.address, p_ack_hours: Number(f.ack) || 24, p_resolve_days: Number(f.days) || 15 });
        setMsg(e ?? 'Saved.'); if (!e) onSaved();
      }} />
    </Card>
  );
}
