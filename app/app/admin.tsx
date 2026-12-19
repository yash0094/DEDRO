import { router } from 'expo-router';
import { useState } from 'react';
import { Text, View } from 'react-native';
import { Header } from '../src/components/Header';
import { ago } from '../src/components/kit';
import { Badge, Button, Card, Empty, ErrorText, Field, ListRow, PageTitle, Screen, Segmented, Shimmer, StatTile } from '../src/components/ui';
import { useAuth } from '../src/lib/auth';
import { errorText, supabase } from '../src/lib/supabase';
import { rows, useLoad } from '../src/lib/useLoad';
import { c, sp } from '../src/theme';

/** Admin console: approve companies, handle reports, answer support. The database only lets admins do these. */
export default function Admin() {
  const { profile } = useAuth();
  const [tab, setTab] = useState<'companies' | 'reports' | 'tickets'>('companies');
  const [reply, setReply] = useState<Record<string, string>>({});
  const [err, setErr] = useState<string | null>(null);
  const d = useLoad(async () => {
    const [cos, reps, tks, users] = await Promise.all([
      supabase.from('companies').select('id,name,industry,city,status,verified,created_at').neq('status', 'approved').order('created_at'),
      supabase.from('reports').select('*').eq('status', 'open').order('created_at'),
      supabase.from('support_tickets').select('*').neq('status', 'closed').order('created_at'),
      supabase.from('profiles').select('id', { count: 'exact', head: true }),
    ]);
    return { cos: rows(cos) as { id: string; name: string; industry: string; city: string; status: string; created_at: string }[],
      reps: rows(reps) as { id: string; target_type: string; target_id: string; reason: string; created_at: string }[],
      tks: rows(tks) as { id: string; kind: string; message: string; status: string; created_at: string }[], users: users.count ?? 0 };
  }, []);
  if (profile && profile.role !== 'admin') return <Screen header={<Header variant="inner" />} withNav={false}><Empty title="Admins only" body="This area is for DEDRO administrators." /></Screen>;
  const act = async (p: PromiseLike<{ error: unknown }>) => { const { error } = await p; if (error) setErr(errorText(error)); else { setErr(null); d.reload(); } };
  return (
    <Screen header={<Header variant="inner" />} withNav={false}>
      <PageTitle title="Admin" />
      <View style={{ flexDirection: 'row', gap: sp.md, flexWrap: 'wrap' }}>
        <StatTile label="Members" value={String(d.data?.users ?? '—')} /><StatTile label="Companies waiting" value={String(d.data?.cos.filter((x) => x.status === 'pending').length ?? '—')} />
        <StatTile label="Open reports" value={String(d.data?.reps.length ?? '—')} /><StatTile label="Open tickets" value={String(d.data?.tks.length ?? '—')} />
      </View>
      <Segmented value={tab} onChange={setTab} options={[['companies', 'Companies'], ['reports', 'Reports'], ['tickets', 'Support']]} />
      <ErrorText text={err || d.err} />
      {!d.data ? <Shimmer width="100%" height={160} radius={12} /> : tab === 'companies' ? (d.data.cos.length === 0 ? <Empty title="Nothing to review" body="New companies appear here." /> : d.data.cos.map((x) => (
        <Card key={x.id} style={{ gap: sp.sm }}>
          <View style={{ flexDirection: 'row', alignItems: 'center' }}><Text style={{ color: c.ink, fontWeight: '800', flex: 1 }} onPress={() => router.push(`/company/${x.id}`)}>{x.name}</Text><Badge label={x.status} tone={x.status === 'pending' ? 'caution' : 'loss'} /></View>
          <Text style={{ color: c.faint, fontSize: 12.5 }}>{x.industry} · {x.city} · {ago(x.created_at)}</Text>
          <View style={{ flexDirection: 'row', gap: sp.sm }}>
            <Button title="Approve" size="sm" onPress={() => act(supabase.from('companies').update({ status: 'approved' }).eq('id', x.id))} />
            <Button title="Approve and verify" size="sm" kind="secondary" onPress={() => act(supabase.from('companies').update({ status: 'approved', verified: true }).eq('id', x.id))} />
            <Button title="Reject" size="sm" kind="danger" onPress={() => act(supabase.from('companies').update({ status: 'rejected' }).eq('id', x.id))} />
          </View>
        </Card>
      ))) : tab === 'reports' ? (d.data.reps.length === 0 ? <Empty title="No open reports" body="Reports from members appear here." /> : d.data.reps.map((x) => (
        <Card key={x.id} style={{ gap: sp.sm }}>
          <Text style={{ color: c.ink, fontWeight: '700' }}>{x.target_type} · {ago(x.created_at)}</Text>
          <Text style={{ color: c.muted }}>{x.reason}</Text>
          <View style={{ flexDirection: 'row', gap: sp.sm }}>
            {x.target_type === 'post' ? <Button title="Open post" size="sm" kind="secondary" onPress={() => router.push(`/post/${x.target_id}`)} /> : null}
            {x.target_type === 'post' ? <Button title="Delete post" size="sm" kind="danger" onPress={() => act(supabase.from('posts').delete().eq('id', x.target_id))} /> : null}
            <Button title="Mark resolved" size="sm" onPress={() => act(supabase.from('reports').update({ status: 'resolved' }).eq('id', x.id))} />
          </View>
        </Card>
      ))) : d.data.tks.length === 0 ? <Empty title="No open tickets" body="Support messages appear here." /> : d.data.tks.map((x) => (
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
      <ListRow first title="Make someone an admin" subtitle="Run in Supabase SQL editor: update public.profiles set role = 'admin' where id = '…';" />
    </Screen>
  );
}
