import { router } from 'expo-router';
import { useState } from 'react';
import { Text, TextInput, View } from 'react-native';
import { Header } from '../src/components/Header';
import { Avatar } from '../src/components/kit';
import { Button, Card, Empty, ErrorText, ListRow, PageTitle, Screen, Segmented, Shimmer } from '../src/components/ui';
import { useAuth } from '../src/lib/auth';
import { errorText, supabase } from '../src/lib/supabase';
import { rows, useLoad } from '../src/lib/useLoad';
import { c, r, sp } from '../src/theme';

type P = { id: string; full_name: string; headline: string; avatar_path: string | null };
type Con = { id: string; requester_id: string; addressee_id: string; status: string; created_at: string };

/** People: your connections, requests in and out, suggestions, and search. */
export default function Network() {
  const { uid } = useAuth();
  const [tab, setTab] = useState<'connections' | 'requests' | 'suggestions'>('connections');
  const [q, setQ] = useState('');
  const [found, setFound] = useState<P[] | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const d = useLoad(async () => {
    const cons = rows(await supabase.from('connections').select('*')) as Con[];
    const ids = [...new Set(cons.flatMap((x) => [x.requester_id, x.addressee_id]).filter((x) => x !== uid))];
    const [ps, sug] = await Promise.all([
      ids.length ? supabase.from('profiles').select('id,full_name,headline,avatar_path').in('id', ids) : Promise.resolve({ data: [], error: null }),
      supabase.from('profiles').select('id,full_name,headline,avatar_path').neq('id', uid).neq('full_name', '').order('created_at', { ascending: false }).limit(30),
    ]);
    const by = Object.fromEntries((rows(ps) as P[]).map((p) => [p.id, p]));
    const other = (x: Con) => by[x.requester_id === uid ? x.addressee_id : x.requester_id];
    return {
      accepted: cons.filter((x) => x.status === 'accepted').map((x) => ({ con: x, p: other(x) })).filter((x) => x.p),
      incoming: cons.filter((x) => x.status === 'pending' && x.addressee_id === uid).map((x) => ({ con: x, p: other(x) })).filter((x) => x.p),
      outgoing: cons.filter((x) => x.status === 'pending' && x.requester_id === uid).map((x) => ({ con: x, p: other(x) })).filter((x) => x.p),
      suggestions: (rows(sug) as P[]).filter((p) => !ids.includes(p.id)).slice(0, 12),
    };
  }, [uid]);

  async function search(t: string) {
    setQ(t);
    const term = t.trim().replace(/[%,()*]/g, '');
    if (term.length < 2) return setFound(null);
    const { data } = await supabase.from('profiles').select('id,full_name,headline,avatar_path').or(`full_name.ilike.%${term}%,username.ilike.%${term}%`).neq('id', uid).limit(20);
    setFound((data as P[]) ?? []);
  }
  const act = async (fn: () => PromiseLike<{ error: unknown }>) => { const { error } = await fn(); if (error) setErr(errorText(error)); else d.reload(); };
  const connect = (id: string) => act(() => supabase.from('connections').insert({ addressee_id: id }));
  const row = (p: P, i: number, right: React.ReactNode) => <ListRow key={p.id} first={i === 0} lead={p.full_name} title={p.full_name || 'Member'} subtitle={p.headline || undefined} onPress={() => router.push(`/person/${p.id}`)} right={right} />;

  return (
    <Screen header={<Header variant="inner" />} withNav={false}>
      <PageTitle title="People" subtitle="Connections, requests and people you may know." />
      <TextInput value={q} onChangeText={search} placeholder="Find people by name or username" placeholderTextColor={c.faint} accessibilityLabel="Find people"
        style={{ minHeight: 46, borderRadius: r.sm + 2, borderWidth: 1, borderColor: c.line, backgroundColor: c.input, color: c.ink, paddingHorizontal: 14, fontSize: 15 }} />
      <ErrorText text={err || d.err} />
      {found ? (
        <Card style={{ gap: 0, paddingVertical: sp.sm }}>
          {found.length === 0 ? <Text style={{ color: c.faint, padding: sp.md }}>No one found.</Text> : found.map((p, i) => row(p, i, null))}
        </Card>
      ) : !d.data ? <Shimmer width="100%" height={160} radius={12} /> : (
        <>
          <Segmented value={tab} onChange={setTab} options={[['connections', `Connections ${d.data.accepted.length}`], ['requests', `Requests ${d.data.incoming.length}`], ['suggestions', 'Suggestions']]} />
          {tab === 'connections' ? (d.data.accepted.length === 0 ? <Empty title="No connections yet" body="Connect with people from Suggestions or search." /> : (
            <Card style={{ gap: 0, paddingVertical: sp.sm }}>
              {d.data.accepted.map(({ con, p }, i) => row(p, i, (
                <View style={{ flexDirection: 'row', gap: 6 }}>
                  <Button title="Message" size="sm" onPress={() => router.push(`/messages/${p.id}`)} />
                  <Button title="Remove" size="sm" kind="secondary" onPress={() => act(() => supabase.from('connections').delete().eq('id', con.id))} />
                </View>
              )))}
            </Card>
          )) : null}
          {tab === 'requests' ? (
            <>
              <Card style={{ gap: 0, paddingVertical: sp.sm }}>
                <Text style={{ color: c.faint, fontSize: 12, fontWeight: '800', letterSpacing: 1, paddingVertical: sp.sm }}>RECEIVED</Text>
                {d.data.incoming.length === 0 ? <Text style={{ color: c.faint, paddingBottom: sp.md }}>No requests.</Text> : d.data.incoming.map(({ con, p }, i) => row(p, i, (
                  <View style={{ flexDirection: 'row', gap: 6 }}>
                    <Button title="Accept" size="sm" onPress={() => act(() => supabase.from('connections').update({ status: 'accepted' }).eq('id', con.id))} />
                    <Button title="Decline" size="sm" kind="secondary" onPress={() => act(() => supabase.from('connections').update({ status: 'declined' }).eq('id', con.id))} />
                  </View>
                )))}
              </Card>
              <Card style={{ gap: 0, paddingVertical: sp.sm }}>
                <Text style={{ color: c.faint, fontSize: 12, fontWeight: '800', letterSpacing: 1, paddingVertical: sp.sm }}>SENT</Text>
                {d.data.outgoing.length === 0 ? <Text style={{ color: c.faint, paddingBottom: sp.md }}>Nothing pending.</Text> : d.data.outgoing.map(({ con, p }, i) => row(p, i, <Button title="Withdraw" size="sm" kind="secondary" onPress={() => act(() => supabase.from('connections').delete().eq('id', con.id))} />))}
              </Card>
            </>
          ) : null}
          {tab === 'suggestions' ? (
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: sp.md }}>
              {d.data.suggestions.length === 0 ? <Empty title="No suggestions" body="As more people join, suggestions appear here." /> : d.data.suggestions.map((p) => (
                <Card key={p.id} style={{ flexBasis: 160, flexGrow: 1, alignItems: 'center', gap: sp.sm }}>
                  <Avatar name={p.full_name} path={p.avatar_path} size={56} />
                  <Text style={{ color: c.ink, fontWeight: '700', textAlign: 'center' }} numberOfLines={1} onPress={() => router.push(`/person/${p.id}`)}>{p.full_name}</Text>
                  <Text style={{ color: c.faint, fontSize: 12, textAlign: 'center' }} numberOfLines={2}>{p.headline || 'DEDRO member'}</Text>
                  <Button title="Connect" size="sm" onPress={() => connect(p.id)} style={{ alignSelf: 'stretch' }} />
                </Card>
              ))}
            </View>
          ) : null}
        </>
      )}
    </Screen>
  );
}
