import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { Text, TextInput, View } from 'react-native';
import { Header } from '../../src/components/Header';
import { ago } from '../../src/components/kit';
import { Button, Card, Empty, ErrorText, ListRow, PageTitle, Screen, Shimmer } from '../../src/components/ui';
import { useAuth } from '../../src/lib/auth';
import { supabase } from '../../src/lib/supabase';
import { rows, useLoad } from '../../src/lib/useLoad';
import { c, r, sp } from '../../src/theme';

type M = { id: string; sender_id: string; recipient_id: string; body: string; read_at: string | null; created_at: string };
type G = { id: string; title: string; role: string; members: number; last_body: string | null; last_sender: string | null; last_at: string; unread: number; muted: boolean };
type Hit = { kind: 'person' | 'group'; chat_id: string; chat_title: string; message_id: string; body: string; sender: string; created_at: string };
const Count = ({ n, quiet }: { n: number; quiet?: boolean }) => <View style={{ minWidth: 20, height: 20, borderRadius: 10, backgroundColor: quiet ? c.active : c.amethyst, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 5 }}><Text style={{ color: '#fff', fontSize: 11, fontWeight: '800' }}>{n > 99 ? '99+' : n}</Text></View>;

/** Conversations with your connections, newest first, with unread counts. */
export default function Messages() {
  const { uid, isGuest } = useAuth();
  const [q, setQ] = useState('');
  const [hits, setHits] = useState<Hit[] | null>(null);
  // Group chats (update 0016). Before that update the list is simply empty.
  const g = useLoad(async () => { const res = await supabase.rpc('my_groups'); return res.error ? [] : ((res.data ?? []) as G[]); }, [uid]);
  useEffect(() => {
    const t = q.trim(); if (t.length < 2) { setHits(null); return; }
    const h = setTimeout(async () => { const res = await supabase.rpc('search_my_messages', { p_q: t, p_limit: 30 }); setHits(res.error ? [] : ((res.data ?? []) as Hit[])); }, 300);
    return () => clearTimeout(h);
  }, [q]);
  const d = useLoad(async () => {
    const chats = await supabase.rpc('my_chats');          // one line per person, counted by the database (update 0015)
    if (!chats.error) {
      const cs = (chats.data ?? []) as { peer: string; body: string; mine: boolean; created_at: string; unread: number }[];
      const cn = rows(await supabase.from('connections').select('requester_id,addressee_id').eq('status', 'accepted').limit(500)) as { requester_id: string; addressee_id: string }[];
      const ids = [...new Set([...cs.map((x) => x.peer), ...cn.flatMap((x) => [x.requester_id, x.addressee_id])])].filter((x) => x !== uid).slice(0, 300);
      const who = ids.length ? rows(await supabase.from('profiles').select('id,full_name,avatar_path').in('id', ids)) as { id: string; full_name: string }[] : [];
      return who.map((p) => { const x = cs.find((q) => q.peer === p.id); return { p, last: x ? { mine: x.mine, body: x.body, created_at: x.created_at } : null, unread: Number(x?.unread ?? 0) }; }).sort((a, b) => (b.last?.created_at ?? '').localeCompare(a.last?.created_at ?? '') || a.p.full_name.localeCompare(b.p.full_name));
    }
    const msgs = rows(await supabase.from('messages').select('*').order('created_at', { ascending: false }).limit(400)) as M[];
    const cons = rows(await supabase.from('connections').select('requester_id,addressee_id').eq('status', 'accepted')) as { requester_id: string; addressee_id: string }[];
    const people = [...new Set([...cons.flatMap((x) => [x.requester_id, x.addressee_id]), ...msgs.flatMap((m) => [m.sender_id, m.recipient_id])].filter((x) => x !== uid))];
    const ps = people.length ? rows(await supabase.from('profiles').select('id,full_name,avatar_path').in('id', people)) as { id: string; full_name: string }[] : [];
    return ps.map((p) => {
      const th = msgs.filter((m) => m.sender_id === p.id || m.recipient_id === p.id);
      return { p, last: th[0] ? { mine: th[0].sender_id === uid, body: th[0].body, created_at: th[0].created_at } : null, unread: th.filter((m) => m.recipient_id === uid && !m.read_at).length };
    }).sort((a, b) => (b.last?.created_at ?? '').localeCompare(a.last?.created_at ?? ''));
  }, [uid]);
  return (
    <Screen header={<Header variant="inner" />} withNav={false}>
      <PageTitle title="Messages" subtitle="Direct chats with your connections.">{!isGuest ? <Button title="New group" size="sm" onPress={() => router.push('/messages/new-group')} /> : null}</PageTitle>
      <TextInput value={q} onChangeText={setQ} placeholder="Search messages" placeholderTextColor={c.faint} accessibilityLabel="Search messages"
        style={{ minHeight: 46, borderRadius: r.sm + 2, backgroundColor: c.input, color: c.ink, paddingHorizontal: 14, fontSize: 15 }} />
      {hits ? (
        <Card style={{ gap: 0, paddingVertical: sp.sm }}>
          {hits.length === 0 ? <Text style={{ color: c.faint, padding: sp.sm }}>No messages match.</Text> : hits.map((h, i) => (
            <ListRow key={h.message_id} first={i === 0} lead={h.chat_title} title={`${h.chat_title}${h.kind === 'group' ? ' · group' : ''}`} subtitle={`${h.sender}: ${h.body.slice(0, 90)} · ${ago(h.created_at)}`}
              onPress={() => router.push(h.kind === 'group' ? `/messages/group/${h.chat_id}?m=${h.message_id}` : `/messages/${h.chat_id}?m=${h.message_id}`)} />
          ))}
        </Card>
      ) : null}
      <ErrorText text={d.err} />
      {!d.data ? <Shimmer width="100%" height={180} radius={12} /> : d.data.length === 0 ? <Empty title="No conversations" body="Connect with people, then message them here." /> : (
        <Card style={{ gap: 0, paddingVertical: sp.sm }}>
          {d.data.map(({ p, last, unread }, i) => (
            <ListRow key={p.id} first={i === 0} lead={p.full_name} title={p.full_name || 'Member'} subtitle={last ? `${last.mine ? 'You: ' : ''}${last.body.slice(0, 60)} · ${ago(last.created_at)}` : 'Say hello'}
              onPress={() => router.push(`/messages/${p.id}`)} right={unread ? <View style={{ minWidth: 20, height: 20, borderRadius: 10, backgroundColor: c.amethyst, alignItems: 'center', justifyContent: 'center' }}><Text style={{ color: '#fff', fontSize: 11, fontWeight: '800' }}>{unread}</Text></View> : undefined} />
          ))}
        </Card>
      )}
      {g.data?.length ? (
        <>
          <Text style={{ color: c.ink, fontWeight: '800', fontSize: 16, marginTop: sp.sm }}>Groups</Text>
          <Card style={{ gap: 0, paddingVertical: sp.sm }}>
            {g.data.map((x, i) => (
              <ListRow key={x.id} first={i === 0} lead={x.title} title={x.title} subtitle={`${x.last_body ? `${x.last_sender ? `${x.last_sender}: ` : ''}${x.last_body.slice(0, 60)}` : `${x.members} people`} · ${ago(x.last_at)}${x.muted ? ' · muted' : ''}`}
                onPress={() => router.push(`/messages/group/${x.id}`)} right={Number(x.unread) ? <Count n={Number(x.unread)} quiet={x.muted} /> : undefined} />
            ))}
          </Card>
        </>
      ) : null}
    </Screen>
  );
}
