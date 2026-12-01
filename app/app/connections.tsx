import { router, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { Header } from '../src/components/Header';
import { Button, Card, Empty, ErrorText, Field, Screen, st } from '../src/components/ui';
import { useUserId } from '../src/lib/auth';
import { errorText, supabase } from '../src/lib/supabase';
import { c } from '../src/theme';

type Conn = { id: string; requester_id: string; addressee_id: string; status: string };
type Person = { id: string; full_name: string; headline: string };

export default function Connections() {
  const uid = useUserId();
  const [conns, setConns] = useState<Conn[]>([]);
  const [people, setPeople] = useState<Record<string, Person>>({});
  const [q, setQ] = useState('');
  const [found, setFound] = useState<Person[]>([]);
  const [err, setErr] = useState<string | null>(null);

  const load = useCallback(async () => {
    const { data } = await supabase.from('connections').select('*').limit(200);
    const list = data ?? [];
    setConns(list);
    const ids = [...new Set(list.flatMap((x) => [x.requester_id, x.addressee_id]))].filter((i) => i !== uid);
    if (ids.length) {
      const { data: ps } = await supabase.from('profiles').select('id,full_name,headline').in('id', ids);
      setPeople(Object.fromEntries((ps ?? []).map((p) => [p.id, p])));
    }
  }, [uid]);
  useFocusEffect(useCallback(() => { load(); }, [load]));

  async function search() {
    const term = q.trim().replace(/[%,()]/g, '');
    if (term.length < 2) return;
    const { data } = await supabase.from('profiles').select('id,full_name,headline').or(`full_name.ilike.%${term}%,username.ilike.%${term}%`).neq('id', uid).limit(20);
    setFound(data ?? []);
  }

  async function request(id: string) {
    const { error } = await supabase.from('connections').insert({ requester_id: uid, addressee_id: id });
    if (error) setErr(errorText(error)); else { setFound([]); load(); }
  }
  async function respond(id: string, status: 'accepted' | 'declined') {
    const { error } = await supabase.from('connections').update({ status }).eq('id', id);
    if (error) setErr(errorText(error)); else load();
  }

  const other = (x: Conn) => people[x.requester_id === uid ? x.addressee_id : x.requester_id];
  const incoming = conns.filter((x) => x.status === 'pending' && x.addressee_id === uid);
  const accepted = conns.filter((x) => x.status === 'accepted');

  return (
    <Screen header={<Header variant="inner" title="Connections" />} withNav={false}>
      <Field label="Find people" value={q} onChangeText={setQ} onSubmitEditing={search} returnKeyType="search" placeholder="Name or username" />
      {found.map((p) => (
        <Card key={p.id}><View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
          <View style={{ flex: 1 }}><Text style={{ color: c.ink, fontWeight: '700' }}>{p.full_name}</Text><Text style={{ color: c.muted }}>{p.headline}</Text></View>
          <Button title="Connect" onPress={() => request(p.id)} />
        </View></Card>
      ))}
      <ErrorText text={err} />
      {incoming.length ? <Text style={st.h2}>Requests</Text> : null}
      {incoming.map((x) => (
        <Card key={x.id}>
          <Text style={{ color: c.ink, fontWeight: '700' }}>{other(x)?.full_name ?? 'Someone'}</Text>
          <View style={{ flexDirection: 'row', gap: 8 }}>
            <Button title="Accept" onPress={() => respond(x.id, 'accepted')} style={{ flex: 1 }} />
            <Button title="Decline" kind="ghost" onPress={() => respond(x.id, 'declined')} style={{ flex: 1 }} />
          </View>
        </Card>
      ))}
      <Text style={st.h2}>Your connections</Text>
      {accepted.length === 0 ? <Empty title="No connections yet" body="Search for people above and send a request." /> : accepted.map((x) => (
        <Card key={x.id}><Pressable onPress={() => router.push(`/chat/${x.id}`)}>
          <Text style={{ color: c.ink, fontWeight: '700' }}>{other(x)?.full_name ?? 'Member'}</Text>
          <Text style={{ color: c.amethystBright, fontSize: 12 }}>Open chat</Text>
        </Pressable></Card>
      ))}
    </Screen>
  );
}
