import { router } from 'expo-router';
import { Text, View } from 'react-native';
import { Header } from '../../src/components/Header';
import { ago } from '../../src/components/kit';
import { Card, Empty, ErrorText, ListRow, PageTitle, Screen, Shimmer } from '../../src/components/ui';
import { useAuth } from '../../src/lib/auth';
import { supabase } from '../../src/lib/supabase';
import { rows, useLoad } from '../../src/lib/useLoad';
import { c, sp } from '../../src/theme';

type M = { id: string; sender_id: string; recipient_id: string; body: string; read_at: string | null; created_at: string };

/** Conversations with your connections, newest first, with unread counts. */
export default function Messages() {
  const { uid } = useAuth();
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
      <PageTitle title="Messages" subtitle="Direct chats with your connections." />
      <ErrorText text={d.err} />
      {!d.data ? <Shimmer width="100%" height={180} radius={12} /> : d.data.length === 0 ? <Empty title="No conversations" body="Connect with people, then message them here." /> : (
        <Card style={{ gap: 0, paddingVertical: sp.sm }}>
          {d.data.map(({ p, last, unread }, i) => (
            <ListRow key={p.id} first={i === 0} lead={p.full_name} title={p.full_name || 'Member'} subtitle={last ? `${last.mine ? 'You: ' : ''}${last.body.slice(0, 60)} · ${ago(last.created_at)}` : 'Say hello'}
              onPress={() => router.push(`/messages/${p.id}`)} right={unread ? <View style={{ minWidth: 20, height: 20, borderRadius: 10, backgroundColor: c.amethyst, alignItems: 'center', justifyContent: 'center' }}><Text style={{ color: '#fff', fontSize: 11, fontWeight: '800' }}>{unread}</Text></View> : undefined} />
          ))}
        </Card>
      )}
    </Screen>
  );
}
