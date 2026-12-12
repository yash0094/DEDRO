import { router, type Href } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { Text, View } from 'react-native';
import { Header } from '../src/components/Header';
import { ago } from '../src/components/IdeaCard';
import { Button, Card, Chip, Empty, ErrorText, Field, Loading, Screen } from '../src/components/ui';
import { useUserId } from '../src/lib/auth';
import { errorText, supabase } from '../src/lib/supabase';
import type { Company } from '../src/lib/types';
import { c } from '../src/theme';

type Report = { id: string; target_type: string; target_id: string; reason: string; status: string; created_at: string };
type Ticket = { id: string; kind: string; subject: string; message: string; status: string; created_at: string };
type CStatus = 'pending' | 'approved' | 'rejected';

/** Admin area. Hidden unless profiles.role = 'admin'. The real protection is the database:
 *  every action below is checked by row-level security, so a non-admin who opens this URL can do nothing. */
export default function Admin() {
  const uid = useUserId();
  const [allowed, setAllowed] = useState<boolean | null>(null);
  const [tab, setTab] = useState<'companies' | 'requests' | 'reports' | 'support'>('companies');

  useEffect(() => {
    supabase.from('profiles').select('role').eq('id', uid).single().then(({ data }) => setAllowed(data?.role === 'admin'));
  }, [uid]);

  if (allowed === null) return <Screen header={<Header variant="inner" title="Admin" />} withNav={false}><Loading /></Screen>;
  if (!allowed) {
    return (
      <Screen header={<Header variant="inner" title="Admin" />} withNav={false}>
        <Empty title="Admins only" body="This area is for DEDRO administrators." action={<Button title="Go back" kind="ghost" onPress={() => router.back()} />} />
      </Screen>
    );
  }
  return (
    <Screen header={<Header variant="inner" title="Admin" />} withNav={false}>
      <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap' }}>
        <Chip label="Companies" active={tab === 'companies'} onPress={() => setTab('companies')} />
        <Chip label="Special requests" active={tab === 'requests'} onPress={() => setTab('requests')} />
        <Chip label="Reports" active={tab === 'reports'} onPress={() => setTab('reports')} />
        <Chip label="Support" active={tab === 'support'} onPress={() => setTab('support')} />
      </View>
      {tab === 'companies' ? <Companies /> : tab === 'requests' ? <Requests /> : tab === 'reports' ? <Reports /> : <Tickets />}
    </Screen>
  );
}

function Companies() {
  const [filter, setFilter] = useState<CStatus>('pending');
  const [rows, setRows] = useState<Company[] | null>(null);
  const [err, setErr] = useState<string | null>(null);

  const load = useCallback(async () => {
    setRows(null);
    const { data, error } = await supabase.from('companies').select('*').eq('status', filter).order('created_at', { ascending: true }).limit(50);
    if (error) setErr(errorText(error));
    setRows((data ?? []) as Company[]);
  }, [filter]);
  useEffect(() => { load(); }, [load]);

  return (
    <>
      <View style={{ flexDirection: 'row', gap: 8 }}>
        {(['pending', 'approved', 'rejected'] as CStatus[]).map((s) => (
          <Chip key={s} label={s[0].toUpperCase() + s.slice(1)} active={filter === s} onPress={() => setFilter(s)} />
        ))}
      </View>
      <ErrorText text={err} />
      {rows === null ? <Loading /> : rows.length === 0
        ? <Empty title={`No ${filter} companies`} body={filter === 'pending' ? 'Nothing is waiting for review.' : 'Nothing here yet.'} />
        : rows.map((co) => <CompanyReview key={co.id} co={co} onDone={load} />)}
    </>
  );
}

function CompanyReview({ co, onDone }: { co: Company; onDone: () => void }) {
  const uid = useUserId();
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  async function decide(status: 'approved' | 'rejected') {
    setBusy(true); setErr(null);
    const { error } = await supabase.from('companies').update({ status, verified: status === 'approved' }).eq('id', co.id);
    if (error) { setBusy(false); setErr(errorText(error)); return; }
    // Tell the owner. Admins are allowed to send this one notification type (see migration 20261205).
    const reason = note.trim().slice(0, 300);
    const { error: nErr } = await supabase.from('notifications').insert({
      recipient_id: co.owner_id, actor_id: uid, type: 'company_review', entity_table: 'companies', entity_id: co.id,
      title: status === 'approved' ? 'Your company is approved' : 'Your company was not approved',
      body: status === 'approved'
        ? `${co.name} is now visible to everyone on DEDRO.`
        : `${co.name}: ${reason || 'please review your details and register again.'}`,
    });
    setBusy(false);
    if (nErr) setErr(`Saved, but the owner could not be notified: ${errorText(nErr)}`); else onDone();
  }

  const line = (k: string, v: string | number | null | undefined) => (v ? <Text style={{ color: c.muted }}>{k}: <Text style={{ color: c.ink }}>{String(v)}</Text></Text> : null);
  return (
    <Card style={{ gap: 8 }}>
      <Text style={{ color: c.ink, fontSize: 18, fontWeight: '700' }}>{co.name}</Text>
      {co.tagline ? <Text style={{ color: c.muted }}>{co.tagline}</Text> : null}
      {co.description || co.short_description ? <Text style={{ color: c.ink, lineHeight: 20 }}>{co.description || co.short_description}</Text> : null}
      {line('Location', co.location)}
      {line('Founded', co.established_year)}
      {line('Revenue', co.total_revenue)}
      {line('Website', co.website)}
      {line('Email', co.contact_email)}
      {line('Phone', co.contact_phone)}
      <ErrorText text={err} />
      {co.status !== 'approved' ? <Button title="Approve" onPress={() => decide('approved')} busy={busy} /> : null}
      {co.status === 'pending' ? (
        <>
          <Field label="Reason if rejecting (the owner will see this)" value={note} onChangeText={setNote} maxLength={300} />
          <Button title="Reject" kind="danger" onPress={() => decide('rejected')} busy={busy} />
        </>
      ) : null}
      {co.status === 'approved' ? <Button title="Revoke approval" kind="danger" onPress={() => decide('rejected')} busy={busy} /> : null}
    </Card>
  );
}

function Reports() {
  const [rows, setRows] = useState<Report[] | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const load = useCallback(async () => {
    const { data, error } = await supabase.from('reports').select('*').eq('status', 'open').order('created_at', { ascending: true }).limit(50);
    if (error) setErr(errorText(error));
    setRows((data ?? []) as Report[]);
  }, []);
  useEffect(() => { load(); }, [load]);

  async function setStatus(id: string, status: 'reviewed' | 'actioned' | 'dismissed') {
    const { error } = await supabase.from('reports').update({ status }).eq('id', id);
    if (error) setErr(errorText(error)); else load();
  }
  async function removeContent(r: Report) {
    const table = r.target_type === 'idea' ? 'ideas' : r.target_type === 'reply' ? 'idea_replies' : null;
    if (!table) return;
    const { error } = await supabase.from(table).delete().eq('id', r.target_id);
    if (error) setErr(errorText(error)); else setStatus(r.id, 'actioned');
  }
  function open(r: Report) {
    if (r.target_type === 'company') router.push(`/company/${r.target_id}` as Href);
    else if (r.target_type === 'idea') router.push(`/idea/${r.target_id}` as Href);
  }

  if (rows === null) return <Loading />;
  return (
    <>
      <ErrorText text={err} />
      {rows.length === 0 ? <Empty title="No open reports" body="Nothing has been reported." /> : rows.map((r) => (
        <Card key={r.id} style={{ gap: 8 }}>
          <Text style={{ color: c.ink, fontWeight: '700' }}>{r.target_type.toUpperCase()} · {ago(r.created_at)}</Text>
          <Text style={{ color: c.ink, lineHeight: 20 }}>{r.reason}</Text>
          {r.target_type === 'company' || r.target_type === 'idea' ? <Button title="Open" kind="ghost" onPress={() => open(r)} /> : null}
          {r.target_type === 'idea' || r.target_type === 'reply' ? <Button title="Delete the content" kind="danger" onPress={() => removeContent(r)} /> : null}
          <View style={{ flexDirection: 'row', gap: 8 }}>
            <Button title="Reviewed" kind="ghost" style={{ flex: 1 }} onPress={() => setStatus(r.id, 'reviewed')} />
            <Button title="Dismiss" kind="ghost" style={{ flex: 1 }} onPress={() => setStatus(r.id, 'dismissed')} />
          </View>
        </Card>
      ))}
    </>
  );
}

function Tickets() {
  const [rows, setRows] = useState<Ticket[] | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const load = useCallback(async () => {
    const { data, error } = await supabase.from('support_tickets').select('*').eq('status', 'open').order('created_at', { ascending: true }).limit(50);
    if (error) setErr(errorText(error));
    setRows((data ?? []) as Ticket[]);
  }, []);
  useEffect(() => { load(); }, [load]);

  async function setStatus(id: string, status: 'answered' | 'closed') {
    const { error } = await supabase.from('support_tickets').update({ status }).eq('id', id);
    if (error) setErr(errorText(error)); else load();
  }

  if (rows === null) return <Loading />;
  return (
    <>
      <ErrorText text={err} />
      {rows.length === 0 ? <Empty title="No open tickets" body="Support is all caught up." /> : rows.map((t) => (
        <Card key={t.id} style={{ gap: 8 }}>
          <Text style={{ color: c.muted }}>{t.kind} · {ago(t.created_at)}</Text>
          <Text style={{ color: c.ink, fontWeight: '700' }}>{t.subject}</Text>
          <Text selectable style={{ color: c.ink, lineHeight: 20 }}>{t.message}</Text>
          <View style={{ flexDirection: 'row', gap: 8 }}>
            <Button title="Answered" kind="ghost" style={{ flex: 1 }} onPress={() => setStatus(t.id, 'answered')} />
            <Button title="Close" kind="ghost" style={{ flex: 1 }} onPress={() => setStatus(t.id, 'closed')} />
          </View>
        </Card>
      ))}
    </>
  );
}

type Pitch = {
  id: string; startup_name: string; problem: string; solution: string; plan: string; stage: string;
  contact_email: string; contact_phone: string; status: 'submitted' | 'reviewing' | 'accepted' | 'declined'; created_at: string;
};

/** DEDRO Special appointment requests (stored as pitches). */
function Requests() {
  const [rows, setRows] = useState<Pitch[] | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const load = useCallback(async () => {
    const { data, error } = await supabase.from('pitches').select('*').in('status', ['submitted', 'reviewing']).order('created_at', { ascending: true }).limit(50);
    if (error) setErr(errorText(error));
    setRows((data ?? []) as Pitch[]);
  }, []);
  useEffect(() => { load(); }, [load]);

  async function setStatus(id: string, status: Pitch['status']) {
    const { error } = await supabase.from('pitches').update({ status }).eq('id', id);
    if (error) setErr(errorText(error)); else load();
  }

  if (rows === null) return <Loading />;
  return (
    <>
      <ErrorText text={err} />
      {rows.length === 0 ? <Empty title="No open requests" body="DEDRO Special appointment requests appear here." /> : rows.map((p) => (
        <Card key={p.id} style={{ gap: 8 }}>
          <Text style={{ color: c.muted }}>{p.status} · {ago(p.created_at)}</Text>
          <Text style={{ color: c.ink, fontSize: 18, fontWeight: '700' }}>{p.startup_name}</Text>
          <Text style={{ color: c.muted }}>Problem: <Text style={{ color: c.ink }}>{p.problem}</Text></Text>
          <Text style={{ color: c.muted }}>Support needed: <Text style={{ color: c.ink }}>{p.solution}</Text></Text>
          <Text style={{ color: c.muted }}>{p.plan}</Text>
          <Text selectable style={{ color: c.muted }}>{p.contact_email}{p.contact_phone ? ` · ${p.contact_phone}` : ''}</Text>
          <View style={{ flexDirection: 'row', gap: 8 }}>
            <Button title="Reviewing" kind="ghost" style={{ flex: 1 }} onPress={() => setStatus(p.id, 'reviewing')} />
            <Button title="Accept" style={{ flex: 1 }} onPress={() => setStatus(p.id, 'accepted')} />
            <Button title="Decline" kind="danger" style={{ flex: 1 }} onPress={() => setStatus(p.id, 'declined')} />
          </View>
        </Card>
      ))}
    </>
  );
}
