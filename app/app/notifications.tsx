import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { Header } from '../src/components/Header';
import { Card, Chip, Empty, Loading, Screen } from '../src/components/ui';
import { useUserId } from '../src/lib/auth';
import { supabase } from '../src/lib/supabase';
import { c } from '../src/theme';

type N = { id: string; title: string; body: string; created_at: string; read_at: string | null };
type Conn = { id: string; requester_id: string; addressee_id: string };
type Chat = { id: string; name: string; last: string | null; at: string | null };

const short = (iso: string) => new Date(iso).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });

/** One inbox behind the bell: Notifications | Messages. */
export default function Inbox() {
  const uid = useUserId();
  const params = useLocalSearchParams<{ tab?: string }>();
  const [tab, setTab] = useState<'notifications' | 'messages'>(params.tab === 'messages' ? 'messages' : 'notifications');
  const [items, setItems] = useState<N[] | null>(null);
  const [chats, setChats] = useState<Chat[] | null>(null);
  const [only, setOnly] = useState<'all' | 'unread'>('all');
  const unread = (items ?? []).filter((n) => !n.read_at).length;
  async function markAll() {
    const now = new Date().toISOString();
    setItems((cur) => (cur ?? []).map((n) => (n.read_at ? n : { ...n, read_at: now })));
    await supabase.from('notifications').update({ read_at: now }).eq('recipient_id', uid).is('read_at', null);
  }

  useEffect(() => {
    (async () => {
      const { data } = await supabase.from('notifications').select('id,title,body,created_at,read_at').eq('recipient_id', uid).order('created_at', { ascending: false }).limit(100);
      setItems(data ?? []);
    })();
  }, [uid]);

  const loadChats = useCallback(async () => {
    const { data: cs } = await supabase.from('connections').select('id,requester_id,addressee_id').eq('status', 'accepted').limit(100);
    const conns = (cs ?? []) as Conn[];
    if (!conns.length) return setChats([]);
    const otherIds = conns.map((x) => (x.requester_id === uid ? x.addressee_id : x.requester_id));
    const [ps, ms] = await Promise.all([
      supabase.from('profiles').select('id,full_name').in('id', otherIds),
      supabase.from('messages').select('connection_id,body,created_at').in('connection_id', conns.map((x) => x.id)).order('created_at', { ascending: false }).limit(300),
    ]);
    const names = Object.fromEntries((ps.data ?? []).map((p) => [p.id, p.full_name as string]));
    const lastBy: Record<string, { body: string; created_at: string }> = {};
    for (const m of ms.data ?? []) if (!lastBy[m.connection_id]) lastBy[m.connection_id] = m;
    const rows = conns.map((x) => {
      const other = x.requester_id === uid ? x.addressee_id : x.requester_id;
      const last = lastBy[x.id];
      return { id: x.id, name: names[other] || 'Member', last: last?.body ?? null, at: last?.created_at ?? null };
    });
    rows.sort((a, b) => (b.at ?? '').localeCompare(a.at ?? ''));
    setChats(rows);
  }, [uid]);
  useFocusEffect(useCallback(() => { loadChats(); }, [loadChats]));

  return (
    <Screen header={<Header variant="inner" title="Inbox" />} withNav={false}>
      <View style={{ flexDirection: 'row', gap: 8 }}>
        <Chip label="Notifications" active={tab === 'notifications'} onPress={() => setTab('notifications')} />
        <Chip label="Messages" active={tab === 'messages'} onPress={() => setTab('messages')} />
      </View>

      {tab === 'notifications' ? (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
          <Text style={{ color: c.ink, fontSize: 26, fontWeight: '800' }}>Notifications</Text>
          <Text style={{ color: c.faint, fontSize: 13 }}>{unread} unread</Text>
          <Chip label="Mark all as read" onPress={markAll} />
          <Chip label={`All ${(items ?? []).length}`} active={only === 'all'} onPress={() => setOnly('all')} />
          <Chip label={`Unread ${unread}`} active={only === 'unread'} onPress={() => setOnly('unread')} />
        </View>
      ) : null}

      {tab === 'notifications' ? (
        items === null ? <Loading /> : items.length === 0 ? <Empty title="You're all caught up" body="Follows, applications, bookings, investor interest and approvals show up here." /> :
          items.filter((n) => only === 'all' || !n.read_at).map((n) => (
            <Card key={n.id} style={!n.read_at ? { borderColor: c.amethyst } : undefined}>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 8 }}>
                <Text style={{ color: c.ink, fontWeight: '600', flex: 1 }}>{n.title}</Text>
                <Text style={{ color: c.muted, fontSize: 11 }}>{short(n.created_at)}</Text>
              </View>
              {n.body ? <Text style={{ color: c.muted }}>{n.body}</Text> : null}
            </Card>
          ))
      ) : chats === null ? <Loading /> : chats.length === 0 ? (
        <Empty title="No messages yet" body="Connect with people, then chat with them here." />
      ) : chats.map((ch) => (
        <Pressable key={ch.id} onPress={() => router.push(`/chat/${ch.id}`)}>
          <Card>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 8 }}>
              <Text style={{ color: c.ink, fontWeight: '600', flex: 1 }}>{ch.name}</Text>
              {ch.at ? <Text style={{ color: c.muted, fontSize: 11 }}>{short(ch.at)}</Text> : null}
            </View>
            <Text numberOfLines={1} style={{ color: c.muted }}>{ch.last ?? 'Say hello'}</Text>
          </Card>
        </Pressable>
      ))}
    </Screen>
  );
}
